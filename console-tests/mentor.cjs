const assert=require("node:assert/strict"),express=require("express"),request=require("supertest");
const {createRouter}=require("../backend/src/mentor/routes");
const provider=require("../backend/src/mentor/provider");
const {summarizeRoadmaps,summarizeRevision,readContext}=require("../backend/src/mentor/context");
const id=n=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0"),uid=id(1),turn=id(2),conversation=id(3);
const message="Explain recursion",base={request_id:id(4),conversation_id:null,message,personalize:false};
const originalFetch=global.fetch,oldEnv={...process.env};
const packet=(text,finishReason)=>({candidates:[{content:{parts:[{text,thought:false},{text:"hidden chain",thought:true}]},...(finishReason?{finishReason}:{})}]});
function response(packets){
 const bytes=Buffer.from(packets.map(p=>"data: "+JSON.stringify(p)+"\r\n\r\n").join(""));
 return {ok:true,body:(async function*(){for(let i=0;i<bytes.length;i+=7)yield bytes.subarray(i,i+7)})()};
}
function http(status,body={}){return {ok:false,status,json:async()=>body,headers:{get:()=>null}}}
const collect=res=>res.text.trim().split("\n").map(JSON.parse);
(async()=>{
 process.env.GEMINI_API_KEY="private-test-key";process.env.GEMINI_MODEL="gemini-test";process.env.GEMINI_FALLBACK_MODELS="gemini-fallback";
 const history=[{user_text:"prior question",reply:"prior answer"}];
 assert.deepEqual(provider.contents(history,message).map(x=>x.role),["user","model","user"]);
 assert.equal(provider.contents([{user_text:"x".repeat(23999),reply:"y"}],message).length,1);
 let events=[],out=[],calls=0;
 global.fetch=async(url,opts)=>{
  calls++;events.push(url.includes("gemini-fallback")?"fallback":"primary");const body=JSON.parse(opts.body);
  assert.match(url,/streamGenerateContent\?alt=sse$/);assert(!url.includes("private-test-key"));assert.equal(opts.headers["x-goog-api-key"],"private-test-key");assert.equal(opts.redirect,"error");
  assert.deepEqual(body.contents.map(c=>c.role),["user","model","user"]);
  assert.match(body.systemInstruction.parts[0].text,/recursion/);
  return calls===1?http(503):response([packet("**Recursion** "),packet("समझो","STOP")]);
 };
 const answer=await provider.streamChat({message,history,context:{weak:["recursion"]},signal:new AbortController().signal,permit:async()=>events.push("reserved"),onDelta:d=>out.push(d)});
 assert.equal(answer,"**Recursion** समझो");assert.deepEqual(out,["**Recursion** ","समझो"]);assert.deepEqual(events,["primary","reserved","fallback"]);
 calls=0;out=[];global.fetch=async()=>{calls++;return response([packet("partial")])};
 await assert.rejects(()=>provider.streamChat({message,signal:new AbortController().signal,permit:async()=>{throw Error("must not retry")},onDelta:d=>out.push(d)}),/incomplete/);assert.equal(calls,1);assert.deepEqual(out,["partial"]);
 calls=0;global.fetch=async()=>{calls++;return http(503)};
 await assert.rejects(()=>provider.streamChat({message,signal:new AbortController().signal,permit:async()=>{throw Error("denied quota")},onDelta:()=>{}}),/denied quota/);assert.equal(calls,1);
 calls=0;global.fetch=async()=>{calls++;return http(429)};
 await assert.rejects(()=>provider.streamChat({message,signal:new AbortController().signal,permit:async()=>{throw Error("must not retry")},onDelta:()=>{}}),e=>e.status===429);assert.equal(calls,1);
 calls=0;global.fetch=async()=>{calls++;return calls===1?http(429,{error:{details:[{"@type":"type.googleapis.com/google.rpc.RetryInfo",retryDelay:"0.1s"}]}}):response([packet("done","STOP")])};
 assert.equal(await provider.streamChat({message,signal:new AbortController().signal,permit:async()=>{},onDelta:()=>{}}),"done");assert.equal(calls,2);
 calls=0;global.fetch=async()=>{calls++;if(calls===1)throw new TypeError("private transport data");return response([packet("done","STOP")])};
 assert.equal(await provider.streamChat({message,signal:new AbortController().signal,permit:async()=>{},onDelta:()=>{}}),"done");assert.equal(calls,2);
 calls=0;global.fetch=async()=>{calls++;return response([{promptFeedback:{blockReason:"SAFETY"}}])};
 await assert.rejects(()=>provider.streamChat({message,signal:new AbortController().signal,permit:async()=>{throw Error("must not retry")},onDelta:()=>{}}),/clearer/);assert.equal(calls,1);
 const controller=new AbortController();controller.abort();await assert.rejects(()=>provider.streamChat({message,signal:controller.signal,permit:async()=>{},onDelta:()=>{}}),/cancelled/);
 const p=summarizeRoadmaps({plans:[{title:"DSA",track:"dsa",level:"beginner",steps:[{title:"Arrays",status:"done",minutes:60,secret:"hidden"},{title:"Trees",status:"todo",minutes:120}],id:"private-id"}]});
 assert.equal(p[0].completed,1);assert.equal(p[0].next[0].title,"Trees");assert(!JSON.stringify(p).includes("private-id"));assert(!JSON.stringify(p).includes("secret"));
 const stats=summarizeRevision({rows:[{notes:"private"}],overdue:2,queue:[],topics:[{tag:"dp",weak:true}],current:3});assert.deepEqual(stats.weak,["dp"]);assert(!JSON.stringify(stats).includes("notes"));
 // Verify context reads are user-bound and paused revision is not read.
 const queries=[];let snapshot=0;const dbContext={rpc:(name,args)=>{queries.push([name,args]);return name==="cs_site_controls"?{maintenance:false,smart_revision:false,leetcode:true}:{}},from(name){const result={select:()=>result,eq:(k,v)=>{queries.push([k,v]);return result},in:(k,v)=>{queries.push([k,v]);return result},limit:async()=>name==="platform_accounts"?[{id:"internal-id",platform:"LEETCODE",handle:"secret"}]:[{platform_account_id:"internal-id",problems_solved:100,current_rating:1400,contributions:0}]};return result}};
 const ctx=await readContext(uid,dbContext,{get:async q=>await q,snapshot:async()=>{snapshot++;throw Error("paused")}});
 assert.deepEqual(ctx.platforms,[{platform:"LEETCODE",solved:100,rating:1400,contributions:0}]);assert.equal(snapshot,0);assert(queries.some(q=>q[0]==="user_id"&&q[1]===uid));assert(!JSON.stringify(ctx).includes("internal-id"));
 // Real Express route with server-owned identity, authorization and quota settlement.
 let rpcCalls=[],contextReads=0,denyStart=false,denyRetry=false,streamFailure=false;
 const db={rpc:async(name,args)=>{
  assert.equal(name,"cs_mentor_student");assert.equal(args.p_uid,uid);rpcCalls.push(args);
  const op=args.p_op;
  if(op==="list")return {data:{enabled:true,conversations:[],used:0,limit:15}};
  if(op==="history"||op==="delete")return {error:{code:"42501"}};
  if(op==="start"){assert.deepEqual(Object.keys(args.p_args).sort(),["conversation_id","message","request_id"]);return {data:denyStart?{denied:"messages"}:{turn,conversation,history,used:1,limit:15}}}
  if(op==="retry")return {data:denyRetry?{denied:"shared"}:{turn}};
  if(op==="finish")return {data:{saved:true}};
  throw Error("unexpected RPC");
 }};
 const app=express();app.use("/api/mentor",express.json(),createRouter({db,auth:(req,res,next)=>{if(req.get("Authorization")!=="Bearer mock")return res.sendStatus(401);req.userId=uid;next()},readContext:async u=>{assert.equal(u,uid);contextReads++;return {weak:["recursion"]}},engine:{configured:()=>true,streamChat:async args=>{assert.deepEqual(args.history,history);await args.permit();args.onDelta("Hello ");if(streamFailure)throw Object.assign(Error("Provider interrupted"),{status:503});args.onDelta("world");return "Hello world"}}}));
 const post=(b=base)=>request(app).post("/api/mentor/chat").set("Authorization","Bearer mock").send(b);
 await request(app).post("/api/mentor/chat").send(base).expect(401);
 await post({...base,uid:id(99)}).expect(400);await post({...base,history}).expect(400);await post({...base,personalize:1}).expect(400);
 let r=await post().expect(200);assert.deepEqual(collect(r).map(x=>x.type),["start","delta","delta","done"]);assert.equal(contextReads,0);assert.deepEqual(rpcCalls.map(r=>r.p_op),["start","retry","finish"]);assert.equal(rpcCalls.at(-1).p_args.reply,"Hello world");
 rpcCalls=[];r=await post({...base,personalize:true}).expect(200);assert.equal(contextReads,1);assert.equal(rpcCalls.at(-1).p_args.success,true);
 rpcCalls=[];denyRetry=true;r=await post().expect(200);assert.equal(collect(r).at(-1).type,"error");assert.equal(collect(r).at(-1).status,429);assert.equal(rpcCalls.at(-1).p_args.success,false);
 denyRetry=false;rpcCalls=[];streamFailure=true;r=await post().expect(200);assert.deepEqual(collect(r).map(x=>x.type),["start","delta","error"]);assert.equal(rpcCalls.at(-1).p_args.success,false);
 denyStart=true;await post().expect(429);
 await request(app).get("/api/mentor/history/"+conversation).set("Authorization","Bearer mock").expect(403);
 await request(app).delete("/api/mentor/history/"+conversation).set("Authorization","Bearer mock").expect(403);
 // Admin operations use the existing authenticated MFA router and dedicated SQL function.
 const origin="http://localhost:5174",adminApp=express();let adminCalls=0;
 adminApp.use("/api/admin",require("../backend/src/admin/router")({auth:{getUser:async()=>({data:{user:{id:uid}}})},rpc:async(name,p)=>{assert.equal(name,"cs_console_mentor");assert.equal(p.actor_id,uid);adminCalls++;return {data:{enabled:false}}}},origin));
 const admin=(op,args={},aal="aal2",age=0)=>request(adminApp).post("/api/admin/"+op).set("Origin",origin).set("Authorization","Bearer h."+Buffer.from(JSON.stringify({sub:uid,session_id:id(11),aal,amr:[{method:"totp",timestamp:Math.floor(Date.now()/1000)-age}]})).toString("base64url")+".sig").send(args);
 const save={enabled:true,daily_messages:15,daily_calls:30,shared_calls:200,revision:0,reason:"Enable pilot"};
 await admin("mentorSettings",{},"aal1").expect(403);await admin("mentorSettings").expect(200);await admin("saveMentorSettings",save,"aal2",14400).expect(403);await admin("saveMentorSettings",{...save,daily_calls:1}).expect(400);await admin("saveMentorSettings",save).expect(200);assert.equal(adminCalls,2);
 console.log("PASS AI Mentor: real SSE decoding, fallback/network/429, partial no replay, context privacy, streaming routes, quota failure, auth and admin MFA");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{global.fetch=originalFetch;for(const k of ["GEMINI_API_KEY","GEMINI_MODEL","GEMINI_FALLBACK_MODELS"]){if(oldEnv[k]===undefined)delete process.env[k];else process.env[k]=oldEnv[k]}});
