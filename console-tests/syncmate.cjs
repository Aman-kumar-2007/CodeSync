const assert=require("node:assert/strict"),express=require("express"),request=require("supertest");
const provider=require("../backend/src/mentor/provider"),{createRouter}=require("../backend/src/mentor/routes");
const id=n=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0"),uid=id(1),turn=id(2),conversation=id(3);
process.env.GEMINI_API_KEY="test";process.env.GEMINI_MODEL="gemini-3.5-flash-lite";process.env.GEMINI_FALLBACK_MODELS="gemini-fallback";
const oldFetch=global.fetch;
const packet=(text,finishReason)=>({candidates:[{content:{parts:[{text}]},...(finishReason?{finishReason}:{})}]});
const response=packets=>({ok:true,body:(async function*(){for(const p of packets)yield Buffer.from("data: "+JSON.stringify(p)+"\n\n")})()});
(async()=>{
 let out=[],calls=0,closed=false;
 const args={message:"Explain recursion",signal:new AbortController().signal,permit:async()=>assert.fail("must not replay partial response"),onDelta:d=>out.push(d)};
 global.fetch=async()=>{calls++;return response([packet("first "),packet("last","MAX_TOKENS")])};
 await assert.rejects(()=>provider.streamChat(args),e=>e.code==="AI_TRUNCATED"||e.aiCode==="AI_TRUNCATED");assert.deepEqual(out,["first ","last"]);assert.equal(calls,1);
 global.fetch=async()=>({ok:true,body:(async function*(){try{yield Buffer.from("data: "+JSON.stringify(packet("done","STOP"))+"\n\n");assert.fail("must stop reading")}finally{closed=true}})()});
 assert.equal(await provider.streamChat(args),"done");assert(closed);
 out=[];global.fetch=async()=>response([packet("not shown","SAFETY")]);await assert.rejects(()=>provider.streamChat(args),e=>e.code==="AI_BLOCKED"||e.aiCode==="AI_BLOCKED");assert.deepEqual(out,[]);
 assert.equal(provider.generationConfig("gemini-3.5-flash-lite").thinkingConfig.thinkingLevel,"MINIMAL");assert(!provider.generationConfig("gemini-fallback").thinkingConfig);
 let ops=[],contexts=[],reads=0,deny=false,blocked=false;
 const app=express();app.use("/api/mentor",express.json(),createRouter({
  db:{rpc:async(name,p)=>{assert.equal(p.p_uid,uid);ops.push(p);return {data:p.p_op==="start"?(deny?{denied:"messages"}:{turn,conversation,prompt:p.p_args.action?"Continue server prompt":p.p_args.message,user_text:"Explain recursion",history:[]}):{saved:true,partial:!!p.p_args.partial}}}},
  auth:(req,res,next)=>{req.userId=uid;next()},readContext:async()=>{reads++;return {weak:["arrays"]}},
  engine:{configured:()=>true,streamChat:async a=>{contexts.push(a.context);a.onDelta("Saved text");throw Object.assign(Error("Interrupted"),{status:502,code:blocked?"AI_BLOCKED":"AI_TRUNCATED"})}}
 }));
 const base={request_id:id(4),conversation_id:conversation,message:"Explain recursion",personalize:false};
 const post=b=>request(app).post("/api/mentor/chat").send(b);
 const frames=r=>r.text.trim().split("\n").map(JSON.parse);
 let r=await post({...base,page:"Dashboard"}).expect(200);assert.equal(reads,0);assert.equal(contexts.at(-1),null);assert.equal(ops.at(-1).p_args.partial,"Saved text");assert.equal(frames(r).at(-1).partialSaved,true);
 await post({...base,page:"arbitrary private page text"}).expect(400);
 r=await post({...base,personalize:true,page:"Dashboard"}).expect(200);assert.equal(reads,1);assert.deepEqual(contexts.at(-1),{weak:["arrays"],currentPage:"Dashboard"});
 const recovery={request_id:id(5),conversation_id:conversation,personalize:false,action:"continue",source_turn:turn};
 await post({...recovery,message:"injected message"}).expect(400);
 await post(recovery).expect(200);assert.equal(ops.at(-2).p_args.action,"continue");assert(!("message" in ops.at(-2).p_args));
 blocked=true;r=await post(base).expect(200);assert(!ops.at(-1).p_args.partial);assert.equal(frames(r).at(-1).partialSaved,false);
 deny=true;await post(recovery).expect(429);
 console.log("PASS SyncMate final-frame preservation, STOP, blocked output, consent, recovery and quota-safe route");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{global.fetch=oldFetch});
