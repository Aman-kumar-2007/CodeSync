const express=require("express");
const {rateLimit}=require("express-rate-limit");
const {tracks,levels}=require("./catalog");
const ai=require("./ai");
const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x);
const validText=(x,max)=>typeof x==="string"&&x.trim().length>0&&x.length<=max&&!/[\u0000-\u001f\u007f]/.test(x);
const fail=(status,message,aiCode)=>Object.assign(new Error(message),{status,aiCode});
const object=x=>x&&typeof x==="object"&&!Array.isArray(x);
const only=(x,keys)=>object(x)&&Object.keys(x).every(k=>keys.includes(k));
const version=x=>Number.isSafeInteger(x)&&x>=0&&x<2147483647;
const date=x=>x===null||(typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x);
const settingsKeys=["title","target_date","daily_goal","weekly_goal","reminders"];
function settings(body){
 if(!validText(body.title,80)||!date(body.target_date)||!Number.isInteger(body.daily_goal)||body.daily_goal<1||body.daily_goal>5||
 !Number.isInteger(body.weekly_goal)||body.weekly_goal<1||body.weekly_goal>25||typeof body.reminders!=="boolean")throw fail(400,"Check the plan name, date and learning goals.");
 return {...Object.fromEntries(settingsKeys.map(k=>[k,body[k]])),title:body.title.trim()};
}
function validate(op,b){
 if(op==="create"){
   if(!only(b,[...settingsKeys,"track","level","topics"])||!levels.includes(b.level)||typeof b.track!=="string"||!Object.hasOwn({...tracks,custom:true},b.track))throw fail(400,"Choose a valid learning track and level.");
   const p=settings(b);
   if(b.track==="custom"){
     if(!Array.isArray(b.topics)||b.topics.length<1||b.topics.length>40||!b.topics.every(t=>validText(t,120)))throw fail(400,"Enter 1–40 topics, each under 120 characters.");
     if(new Set(b.topics.map(t=>t.trim().toLowerCase())).size!==b.topics.length)throw fail(400,"Remove duplicate topics.");
   }else if("topics" in b)throw fail(400,"Custom topics only belong to a custom roadmap.");
   return {...p,track:b.track,level:b.level,...(b.track==="custom"?{topics:b.topics.map(t=>t.trim())}:{})};
 }
 if(!object(b)||!uuid(b.id)||!version(b.version))throw fail(400,"Invalid roadmap or version.");
 if(op==="settings"&&only(b,["id","version",...settingsKeys]))return {id:b.id,version:b.version,...settings(b)};
 if(op==="progress"&&only(b,["id","version","step","status"])&&typeof b.step==="string"&&/^[a-z0-9-]{1,40}$/.test(b.step)&&["todo","doing","done"].includes(b.status))return b;
 if(op==="delete"&&only(b,["id","version"]))return b;
 if(["revision","material"].includes(op)&&only(b,["id","version","step"])&&typeof b.step==="string"&&/^[a-z0-9-]{1,40}$/.test(b.step))return b;
 throw fail(400,"Invalid roadmap action.");
}
const normalize=s=>String(s).trim().toLowerCase();
function revisionEvidence(data,analyze){
 const stats=analyze(data);
 // Only exact problem links already present in the student's revision library count as matches.
 // Tags are an advisory signal, not a claim that a student has mastered a topic.
 const weak=stats.topics.filter(t=>t.weak||t.weekWeak).slice(0,30).map(t=>normalize(t.name??t.tag));
 const matched=new Set(stats.rows.map(q=>String(q.url||"").replace(/\/$/,"")).filter(url=>/^https:\/\/(?:leetcode\.com\/problems\/[a-z0-9-]+|codeforces\.com\/problemset\/problem\/\d+\/[A-Z][0-9]?)$/.test(url)));
 return {available:true,weak,matched:[...matched]};
}
function recommend(plan,evidence){
 const open=plan.steps.filter(s=>s.status!=="done");
 if(!open.length)return null;
 const active=open.find(s=>s.status==="doing");
 if(active)return {step:active.id,reason:"Continue your topic in progress."};
 // Keep phase prerequisites in order; weak topics only prioritize within the current phase.
 const phase=open[0].phase;
 const weak=open.find(s=>s.phase===phase&&s.tags.some(t=>evidence?.weak?.includes(normalize(t))));
 return weak?{step:weak.id,reason:"Your Smart Revision history suggests practicing this topic again."}:{step:open[0].id,reason:"Next unfinished topic in your learning path."};
}
function createRouter({db,auth,readEvidence,addRevision,generator=ai}){
 const router=express.Router();
 router.use((req,res,next)=>{res.set("Cache-Control","private, no-store");next()});
 router.use(auth);
 const limiter=max=>rateLimit({windowMs:60000,limit:max,keyGenerator:req=>req.userId,standardHeaders:"draft-7",legacyHeaders:false,message:{message:"Too many roadmap requests. Try again shortly."}});
 router.use(limiter(90));
 const write=limiter(30);
 async function apply(uid,op,payload={}){
   const {data,error}=await db.rpc("cs_roadmap_apply",{p_uid:uid,p_op:op,p_payload:payload});
   if(error)throw error;
   return data;
 }
 async function aiRpc(uid,op,args={}){
   const {data,error}=await db.rpc("cs_roadmap_ai",{p_uid:uid,p_op:op,p_args:args});
   if(error)throw error;
   return data;
 }
 async function paid(uid,kind,work){
   if(!generator.configured())throw fail(503,"AI roadmap model configuration is unavailable. Contact CodeSync support.","AI_CONFIGURATION");
   const reservation=await aiRpc(uid,"reserve",{kind});
   function assertLease(result) {
     if(result?.lease)return;
     switch(result?.denied){
       case "busy": throw fail(429,"A roadmap request is already running. Wait for it to finish.","AI_REQUEST_BUSY");
       case "quota": throw fail(429,kind==="outline"?"You have generated 2 roadmaps today. Try again tomorrow (IST).":"You have generated 20 new lessons today. Try again tomorrow (IST).","AI_DAILY_QUOTA");
       case "attempt_quota": throw fail(429,"Daily AI attempt limit reached. Try again tomorrow (IST).","AI_ATTEMPT_QUOTA");
       case "global_quota": throw fail(429,"CodeSync's shared daily AI budget is exhausted. Try again tomorrow (IST).","AI_SHARED_QUOTA");
       case "repair_used": case "retry_used": case "lease_expired": throw fail(503,"AI could not finish within its retry window. Please try again later.","AI_RETRY_WINDOW");
       default: throw fail(503,"AI reservation unavailable. Please try again later.");
     }
   }
   assertLease(reservation);
   let supplemental=0,repaired=false;
   async function permitRepair(op="repair"){
     if(!["repair","retry"].includes(op)||supplemental>=2||(op==="repair"&&repaired))
       throw fail(503,"AI retry window exhausted. Please try again later.","AI_RETRY_WINDOW");
     // Service-owned operation only; DB atomically charges each extra provider call.
     supplemental++;
     if(op==="repair")repaired=true;
     const result=await aiRpc(uid,op,{kind,lease:reservation.lease});
     assertLease(result);
     if(result.lease!==reservation.lease)throw fail(503,"AI retry reservation unavailable.","AI_RETRY_WINDOW");
   }
   let success=false,charge=true;
   try{
     const result=await work(reservation.lease,()=>{charge=false},permitRepair);
     success=charge;
     return result;
   }finally{
     try{await aiRpc(uid,"release",{lease:reservation.lease,success})}
     catch{console.warn("[roadmap AI] lease settlement failed; lease will expire")}
   }
 }
 const safe=fn=>async(req,res)=>{
   try{await fn(req,res)}catch(e){
     if([429,502,503].includes(e.status))return res.status(e.status).json({message:e.message,...(typeof e.aiCode==="string"&&/^AI_[A-Z_]+$/.test(e.aiCode)?{code:e.aiCode}:{})});
     if(e.status===400||["22023","22P02","23514","22007","22008","23502"].includes(e.code))return res.status(400).json({message:e.status===400?e.message:"Check roadmap details, limits and target date."});
     if(e.status===403||e.code==="42501")return res.status(403).json({message:"Roadmap unavailable or access denied."});
     if(e.status===409||e.code==="40001")return res.status(409).json({message:"Your roadmap changed. Refresh before trying again."});
     console.warn("[roadmap]",e.code||e.name);
     res.status(503).json({message:"Roadmap temporarily unavailable. Please try again."});
   }
 };
 router.get("/",safe(async(req,res)=>{
   const state=await apply(req.userId,"list");
   let evidence={available:false,weak:[],matched:[],platforms:[]};
   try{evidence=await readEvidence(req.userId)}catch(e){console.warn("[roadmap evidence]",e.code||e.name)}
   res.json({...state,evidence,tracks:Object.entries(tracks).map(([id,t])=>({id,title:t.title,description:t.description,topics:null})),recommendations:Object.fromEntries(state.plans.map(p=>[p.id,recommend(p,evidence)]))});
 }));
 router.post("/:op",write,safe(async(req,res)=>{
   const op=req.params.op;
   const input=validate(op,req.body);
   if(op==="create"){
     const state=await apply(req.userId,"list");
     if(state.plans.length>=5)throw fail(400,"Roadmap limit reached.");
     if(input.target_date&&(input.target_date<state.today||Date.parse(input.target_date)-Date.parse(state.today)>730*86400000))throw fail(400,"Choose a target date within the next two years.");
     const result=await paid(req.userId,"outline",async(_lease,_skipCharge,permitRepair)=>{
       let evidence={};let timer;try{evidence=await Promise.race([readEvidence(req.userId),new Promise(resolve=>{timer=setTimeout(()=>resolve({}),6000)})])}catch{}finally{clearTimeout(timer)}
       const steps=await generator.outline({...input,today:state.today},evidence,undefined,permitRepair);
       const {topics,...settings}=input;
       return apply(req.userId,"create",{...settings,steps});
     });
     return res.json(result);
   }
   if(op==="material"||op==="revision"){
     const state=await apply(req.userId,"list");
     const plan=state.plans.find(p=>p.id===input.id);
     if(!plan)throw fail(403,"Roadmap unavailable.");
     if(plan.version!==input.version)throw fail(409,"Roadmap changed.");
     const step=plan.steps.find(s=>s.id===input.step);
     if(!step)throw fail(400,"Unknown topic.");
     const cached=await aiRpc(req.userId,"get",{id:plan.id,step:step.id});
     if(op==="material"){
       if(cached?.content)return res.json(cached);
       if(!step.ai)return res.json({content:null});
       const content=await paid(req.userId,"lesson",async(lease,skipCharge,permitRepair)=>{
         // Recheck cache after acquiring lease; another request may have finished.
         const current=await aiRpc(req.userId,"get",{id:plan.id,step:step.id});
         if(current?.content){skipCharge();return current;}
         const material=await generator.detail(plan,step,undefined,undefined,permitRepair);
         return aiRpc(req.userId,"save",{id:plan.id,step:step.id,lease,content:material});
       });
       return res.json(content);
     }
     const problems=cached?.content?.problems||step.problems;
     if(!problems?.length)throw fail(400,"No linked practice problems for this topic.");
     const result=await addRevision(req.userId,problems.map(p=>({...p,tags:step.tags})));
     return res.json({added:result.added??0,total:problems.length});
   }
   const state=await apply(req.userId,op,input);
   res.json(state);
 }));
 return router;
}
function liveRouter(){
 const core=require("../revision/core");
 return createRouter({db:core.db,auth:require("../middleware/auth.middleware"),
 readEvidence:async uid=>{
   const [revision,platforms]=await Promise.allSettled([
     core.snapshot(uid,false).then(async data=>revisionEvidence(data,(await core.model).analyze)),
     (async()=>{
       const accounts=await core.get(core.db.from("platform_accounts").select("id,platform").eq("user_id",uid).eq("verification_status","VERIFIED").limit(12));
       if(!accounts.length)return [];
       const stats=await core.get(core.db.from("platform_stats").select("platform_account_id,problems_solved,current_rating,contributions").in("platform_account_id",accounts.map(a=>a.id)).limit(12));
       return accounts.map(a=>{const stat=stats.find(s=>s.platform_account_id===a.id);return {platform:a.platform,problems:stat?.problems_solved??null,rating:stat?.current_rating??null,contributions:stat?.contributions??null}});
     })()
   ]);
   return {...(revision.status==="fulfilled"?revision.value:{available:false,weak:[],matched:[]}),platforms:platforms.status==="fulfilled"?platforms.value:[]};
 },
 addRevision:(uid,problems)=>core.apply(uid,"import",problems.map(core.question))});
}
module.exports={liveRouter,createRouter,validate,recommend,revisionEvidence};
