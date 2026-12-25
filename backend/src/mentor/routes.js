const express=require("express"),{rateLimit}=require("express-rate-limit");
const provider=require("./provider");
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const object=x=>x&&typeof x==="object"&&!Array.isArray(x);
const only=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
const fail=(status,message,code)=>Object.assign(Error(message),{status,code});
const denials={
 paused:[503,"SyncMate is paused by the CodeSync team. Your history is still available."],
 busy:[409,"A generation is already running. Refresh after it finishes."],
 duplicate:[409,"This message was already submitted. Refresh your conversation."],
 messages:[429,"Daily SyncMate message limit reached. Try again tomorrow (IST)."],
 calls:[429,"Daily SyncMate provider-call limit reached. Try again tomorrow (IST)."],
 shared:[429,"Shared SyncMate daily budget reached. Try again tomorrow (IST)."],
 history_limit:[409,"Conversation storage limit reached. Start a new chat or delete an old one."],
 stale:[409,"The conversation changed. Refresh before continuing or regenerating."],
 expired:[503,"The SyncMate generation window expired. Refresh before trying again."]
};
function check(result){if(result?.denied){const [status,message]=denials[result.denied]||[503,"SyncMate unavailable."];throw fail(status,message,"MENTOR_"+result.denied.toUpperCase())}return result}
function publicError(e){
 if(e.code==="42501")return {status:403,message:"SyncMate access denied."};
 if(["22023","22P02","23514"].includes(e.code))return {status:400,message:"Check the conversation and message."};
 if([400,403,409,429,499,502,503].includes(e.status))return {status:e.status,message:e.message,code:e.aiCode||e.code};
 return {status:503,message:"SyncMate temporarily unavailable. Please retry later."};
}
const pages=new Set(["Dashboard","Analytics","Smart Revision","Smart Learning Roadmap","Smart Sheets","Contests","Leaderboard","Student Profile","Settings","Notifications","SyncMate","Other"]);
const partialEligible=(e,aborted)=>!["AI_BLOCKED","AI_CONFIGURATION","AI_ACCESS"].includes(e?.code||e?.aiCode)&&(aborted||["AI_TRUNCATED","AI_INCOMPLETE","AI_CANCELLED","AI_PROVIDER_TIMEOUT","AI_PROVIDER_NETWORK"].includes(e?.code||e?.aiCode));
function createRouter({db,auth,engine=provider,readContext=async()=>null}){
 const router=express.Router();router.use((req,res,next)=>{res.set("Cache-Control","private, no-store");next()},auth);
 const limiter=max=>rateLimit({windowMs:60000,limit:max,keyGenerator:req=>req.userId,standardHeaders:"draft-7",legacyHeaders:false,message:{message:"Too many SyncMate requests. Try again shortly."}});
 router.use(limiter(60));
 async function rpc(uid,op,args={}){const {data,error}=await db.rpc("cs_mentor_student",{p_uid:uid,p_op:op,p_args:args});if(error)throw error;return check(data)}
 const safe=fn=>async(req,res)=>{try{await fn(req,res)}catch(e){const out=publicError(e);if(!res.headersSent)res.status(out.status).json({message:out.message,code:out.code});else res.end()}};
 router.get("/",safe(async(req,res)=>res.json(await rpc(req.userId,"list"))));
 router.get("/history/:id",safe(async(req,res)=>{if(!uuid(req.params.id))throw fail(400,"Invalid conversation.");res.json(await rpc(req.userId,"history",{id:req.params.id}))}));
 router.delete("/history/:id",safe(async(req,res)=>{if(!uuid(req.params.id))throw fail(400,"Invalid conversation.");res.json(await rpc(req.userId,"delete",{id:req.params.id}))}));
 router.post("/chat",limiter(10),safe(async(req,res)=>{
  const b=req.body,action=b?.action??"message";
  if(!only(b,["request_id","conversation_id","message","personalize","page","action","source_turn"])||!uuid(b.request_id)||(b.conversation_id!==null&&!uuid(b.conversation_id))||typeof b.personalize!=="boolean"||
   (b.page!==undefined&&!pages.has(b.page))||!["message","continue","regenerate"].includes(action)||
   (action==="message"?(typeof b.message!=="string"||!b.message.trim()||b.message.length>6000||b.message.includes("\0")||b.source_turn!==undefined):(b.message!==undefined||!uuid(b.conversation_id)||!uuid(b.source_turn))))
   throw fail(400,"Check the message or recovery action.");
  if(!engine.configured())throw fail(503,"SyncMate is not configured. Contact CodeSync support.","AI_CONFIGURATION");
  if(req.aborted||res.destroyed)return;
  const abort=new AbortController();const close=()=>abort.abort();res.on("close",close);
  let admitted,settled=false,partial="",failure=null,partialSaved=false;
  const frame=data=>{if(!abort.signal.aborted&&!res.destroyed)res.write(JSON.stringify(data)+"\n")};
  try{
   const args={request_id:b.request_id,conversation_id:b.conversation_id,...(action==="message"?{message:b.message.trim()}:{action,source_turn:b.source_turn})};
   admitted=await rpc(req.userId,"start",args);
   if(!admitted?.turn||!admitted.conversation)throw fail(503,"SyncMate reservation unavailable.");
   if(abort.signal.aborted)return;
   res.status(200).set({"Content-Type":"application/x-ndjson; charset=utf-8","X-Accel-Buffering":"no","Cache-Control":"private, no-store, no-transform"});res.flushHeaders();
   frame({type:"start",conversation:admitted.conversation,turn:admitted.turn,used:admitted.used,limit:admitted.limit,user_text:admitted.user_text,action:admitted.action});
   let context=null,timer;
   if(b.personalize){try{context=await Promise.race([readContext(req.userId,req.maintenancePreviewScopes?.has("global")===true),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),5000)})])}catch{}finally{clearTimeout(timer)}if(b.page)context={...(context||{}),currentPage:b.page}}
   if(abort.signal.aborted)return;
   const reply=await engine.streamChat({message:admitted.prompt||(action==="message"?b.message.trim():""),history:admitted.history||[],context,signal:abort.signal,
    permit:async()=>{const result=await rpc(req.userId,"retry",{turn:admitted.turn});if(result?.turn!==admitted.turn)throw fail(503,"AI retry reservation failed.");},
    onDelta:delta=>{partial+=delta;frame({type:"delta",delta})},notify:message=>frame({type:"status",message})});
   if(abort.signal.aborted)return;
   const result=await rpc(req.userId,"finish",{turn:admitted.turn,success:true,reply});
   if(!result?.saved)throw fail(503,"Reply could not be saved. Refresh before retrying.");
   settled=true;frame({type:"done"});
  }catch(e){if(!res.headersSent&&!abort.signal.aborted)throw e;failure=e}
  finally{
   if(admitted?.turn&&!settled){
    try{const keep=partial.trim()&&partialEligible(failure,abort.signal.aborted);
     const result=await rpc(req.userId,"finish",{turn:admitted.turn,success:false,...(keep?{partial}:{})});
     partialSaved=result?.partial===true;
    }catch{console.warn("[syncmate] settlement unavailable; lease expires")}
   }
   if(failure&&!abort.signal.aborted){const out=publicError(failure);frame({type:"error",message:out.message,code:out.code,status:out.status,partialSaved})}
   res.off("close",close);
   if(res.headersSent&&!res.destroyed)res.end();
  }
 }));
 return router;
}
function liveRouter(){
 const core=require("../revision/core");
 return createRouter({db:core.db,auth:require("../middleware/auth.middleware"),readContext:(uid,globalPreview)=>require("./context").readContext(uid,core.db,core,globalPreview)});
}
module.exports={createRouter,liveRouter};
