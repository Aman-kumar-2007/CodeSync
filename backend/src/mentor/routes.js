const express=require("express"),{rateLimit}=require("express-rate-limit");
const provider=require("./provider");
const uuid=x=>typeof x==="string"&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const object=x=>x&&typeof x==="object"&&!Array.isArray(x);
const only=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
const fail=(status,message,code)=>Object.assign(Error(message),{status,code});
const denials={
 paused:[503,"AI Mentor is paused by the CodeSync team. Your history is still available."],
 busy:[409,"A generation is already running. Refresh after it finishes."],
 duplicate:[409,"This message was already submitted. Refresh your conversation."],
 messages:[429,"Daily AI Mentor message limit reached. Try again tomorrow (IST)."],
 calls:[429,"Daily AI Mentor provider-call limit reached. Try again tomorrow (IST)."],
 shared:[429,"Shared AI Mentor daily budget reached. Try again tomorrow (IST)."],
 history_limit:[409,"Conversation storage limit reached. Start a new chat or delete an old one."],
 expired:[503,"The AI Mentor generation window expired. Refresh before trying again."]
};
function check(result){if(result?.denied){const [status,message]=denials[result.denied]||[503,"AI Mentor unavailable."];throw fail(status,message,"MENTOR_"+result.denied.toUpperCase())}return result}
function publicError(e){
 if(e.code==="42501")return {status:403,message:"AI Mentor access denied."};
 if(["22023","22P02","23514"].includes(e.code))return {status:400,message:"Check the conversation and message."};
 if([400,403,409,429,499,502,503].includes(e.status))return {status:e.status,message:e.message,code:e.aiCode||e.code};
 return {status:503,message:"AI Mentor temporarily unavailable. Please retry later."};
}
function createRouter({db,auth,engine=provider,readContext=async()=>null}){
 const router=express.Router();router.use((req,res,next)=>{res.set("Cache-Control","private, no-store");next()},auth);
 const limiter=max=>rateLimit({windowMs:60000,limit:max,keyGenerator:req=>req.userId,standardHeaders:"draft-7",legacyHeaders:false,message:{message:"Too many AI Mentor requests. Try again shortly."}});
 router.use(limiter(60));
 async function rpc(uid,op,args={}){const {data,error}=await db.rpc("cs_mentor_student",{p_uid:uid,p_op:op,p_args:args});if(error)throw error;return check(data)}
 const safe=fn=>async(req,res)=>{try{await fn(req,res)}catch(e){const out=publicError(e);if(!res.headersSent)res.status(out.status).json({message:out.message,code:out.code});else res.end()}};
 router.get("/",safe(async(req,res)=>res.json(await rpc(req.userId,"list"))));
 router.get("/history/:id",safe(async(req,res)=>{if(!uuid(req.params.id))throw fail(400,"Invalid conversation.");res.json(await rpc(req.userId,"history",{id:req.params.id}))}));
 router.delete("/history/:id",safe(async(req,res)=>{if(!uuid(req.params.id))throw fail(400,"Invalid conversation.");res.json(await rpc(req.userId,"delete",{id:req.params.id}))}));
 router.post("/chat",limiter(10),safe(async(req,res)=>{
  const b=req.body;
  if(!only(b,["request_id","conversation_id","message","personalize"])||!uuid(b.request_id)||(b.conversation_id!==null&&!uuid(b.conversation_id))||typeof b.message!=="string"||!b.message.trim()||b.message.length>6000||b.message.includes("\0")||typeof b.personalize!=="boolean")throw fail(400,"Enter a message of 1–6000 characters.");
  if(!engine.configured())throw fail(503,"AI Mentor is not configured. Contact CodeSync support.","AI_CONFIGURATION");
  if(req.aborted||res.destroyed)return;
  const abort=new AbortController();const close=()=>abort.abort();res.on("close",close);
  let admitted,settled=false;
  const frame=data=>{if(!abort.signal.aborted&&!res.destroyed)res.write(JSON.stringify(data)+"\n")};
  try{
   admitted=await rpc(req.userId,"start",{request_id:b.request_id,conversation_id:b.conversation_id,message:b.message.trim()});
   if(!admitted?.turn||!admitted.conversation)throw fail(503,"AI Mentor reservation unavailable.");
   if(abort.signal.aborted)return;
   res.status(200).set({"Content-Type":"application/x-ndjson; charset=utf-8","X-Accel-Buffering":"no","Cache-Control":"private, no-store, no-transform"});res.flushHeaders();
   frame({type:"start",conversation:admitted.conversation,turn:admitted.turn,used:admitted.used,limit:admitted.limit});
   let context=null,timer;
   if(b.personalize){try{context=await Promise.race([readContext(req.userId),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),5000)})])}catch{}finally{clearTimeout(timer)}}
   if(abort.signal.aborted)return;
   const reply=await engine.streamChat({message:b.message.trim(),history:admitted.history||[],context,signal:abort.signal,
    permit:async()=>{const result=await rpc(req.userId,"retry",{turn:admitted.turn});if(result?.turn!==admitted.turn)throw fail(503,"AI retry reservation failed.");},
    onDelta:delta=>frame({type:"delta",delta}),notify:message=>frame({type:"status",message})});
   if(abort.signal.aborted)return;
   const result=await rpc(req.userId,"finish",{turn:admitted.turn,success:true,reply});
   if(!result?.saved)throw fail(503,"Reply could not be saved. Refresh before retrying.");
   settled=true;frame({type:"done"});
  }catch(e){if(!res.headersSent&&!abort.signal.aborted)throw e;
   if(!abort.signal.aborted){const out=publicError(e);frame({type:"error",message:out.message,code:out.code,status:out.status})}
  }finally{
   if(admitted?.turn&&!settled){try{await rpc(req.userId,"finish",{turn:admitted.turn,success:false})}catch{console.warn("[mentor] settlement unavailable; lease expires")}}
   res.off("close",close);
   if(res.headersSent&&!res.destroyed)res.end();
  }
 }));
 return router;
}
function liveRouter(){
 const core=require("../revision/core");
 return createRouter({db:core.db,auth:require("../middleware/auth.middleware"),readContext:uid=>require("./context").readContext(uid,core.db,core)});
}
module.exports={createRouter,liveRouter};
