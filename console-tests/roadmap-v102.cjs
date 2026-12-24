const assert=require("node:assert/strict");
const ai=require("../backend/src/roadmap/ai");
const {createRouter}=require("../backend/src/roadmap/routes");
const express=require("express"),request=require("supertest");
const input={title:"Spring Boot",track:"custom",level:"beginner",topics:["Spring Boot"],daily_goal:1,weekly_goal:2,target_date:null,reminders:false};
const raw={scope:"broad",steps:["Java fundamentals","Maven and IoC","REST Controllers","Validation","JPA","Security","Testing","Deployment","Capstone"].map((title,i)=>({title,phase:i<2?"Foundations":"Implementation",minutes:180,tags:["spring boot"],task:"Implement this topic and test the expected behavior.",covers:[1]}))};
const good=payload=>({ok:true,json:async()=>({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(payload)}]}}]})});
const http=(status,body={},retryAfter=null)=>({ok:false,status,headers:{get:k=>k==="retry-after"?retryAfter:null},json:async()=>body});
const hint=retryDelay=>({error:{details:[{"@type":"type.googleapis.com/google.rpc.RetryInfo",retryDelay}]}});
const network=()=>Object.assign(new TypeError("secret transport detail"),{});
const origFetch=global.fetch,origEnv={...process.env};
let calls=[],permits=[],events=[],times=[],seq=[];
const setup=(responses,fallback="gemini-fallback,gemini-backup")=>{
 process.env.GEMINI_API_KEY="test-private-key";process.env.GEMINI_MODEL="gemini-primary";process.env.GEMINI_FALLBACK_MODELS=fallback;
 calls=[];permits=[];events=[];times=[];seq=[...responses];
 global.fetch=async(url,opts)=>{
  assert.match(url,/^https:\/\/generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-[a-z-]+:generateContent$/);
  const model=url.split("/").pop().split(":")[0];calls.push(model);events.push("call:"+model);times.push(performance.now());
  assert.equal(opts.headers["x-goog-api-key"],"test-private-key");assert.equal(opts.redirect,"error");
  assert(!url.includes("test-private-key"));assert(opts.signal instanceof AbortSignal);
  const body=JSON.parse(opts.body);
  assert.equal(body.generationConfig.responseSchema,undefined);
  assert.equal(body.generationConfig.responseMimeType,"application/json");
  assert.ok(body.contents[0].parts[0].text.includes("Spring Boot"));
  assert(seq.length,"unexpected extra provider call");
  const item=seq.shift();if(item instanceof Error)throw item;return item;
 };
};
const permit=async kind=>{permits.push(kind);events.push("permit:"+kind)};
const outline=()=>ai.outline(input,{},undefined,permit);
(async()=>{
 assert.deepEqual(ai.modelChain({GEMINI_MODEL:"gemini-primary",GEMINI_FALLBACK_MODELS:"gemini-primary, gemini-fallback "}),["gemini-primary","gemini-fallback"]);
 for(const value of ["https://other.example","gemini-ok/secret","gemini-a1,gemini-a2,gemini-a3"])assert.deepEqual(ai.modelChain({GEMINI_MODEL:"gemini-primary",GEMINI_FALLBACK_MODELS:value}),[]);
 // Overload -> fallback succeeds; reserve before first supplemental provider call.
 setup([http(503),good(raw)]);
 assert.equal((await outline()).length,9);
 assert.deepEqual(events,["call:gemini-primary","permit:retry","call:gemini-fallback"]);
 assert(times[1]-times[0]>=450);
 // Two retries, increasing wait, each model attempt charged.
 setup([http(503),network(),good(raw)]);
 assert.equal((await outline()).length,9);
 assert.deepEqual(calls,["gemini-primary","gemini-fallback","gemini-backup"]);
 assert.deepEqual(permits,["retry","retry"]);
 assert(times[2]-times[1]>=950);
 // Without a configured fallback, repeat primary at most twice.
 setup([http(503),http(503),http(503)],"");
 await assert.rejects(outline,e=>e.status===503&&e.aiCode==="AI_PROVIDER_BUSY");
 assert.deepEqual(calls,["gemini-primary","gemini-primary","gemini-primary"]);assert.equal(permits.length,2);
 // Short, explicit 429 hint permits retry; long/absent/daily quota does not.
 setup([http(429,hint("0.6s")),good(raw)]);
 assert.equal((await outline()).length,9);assert(times[1]-times[0]>=550);
 setup([http(429,{}, "0"),good(raw)]);await outline();assert.equal(permits.length,1);
 for(const bad of [http(429),http(429,hint("60s")),http(429, {...hint("1s"),error:{details:[...hint("1s").error.details,{"@type":"type.googleapis.com/google.rpc.QuotaFailure",violations:[{quotaId:"GenerateRequestsPerDay"}]}]}}),http(429,{error:{details:[...hint("1s").error.details,{"@type":"type.googleapis.com/google.rpc.QuotaFailure",violations:[{quotaValue:"0"}]}]}})]){
  setup([bad]);await assert.rejects(outline,e=>e.status===429&&e.aiCode==="AI_PROVIDER_RATE_LIMIT");assert.equal(calls.length,1);assert.equal(permits.length,0);
 }
 for(const status of [400,401,403,404]){
  setup([http(status)]);await assert.rejects(outline,e=>e.status===503&&["AI_CONFIGURATION","AI_ACCESS"].includes(e.aiCode));assert.equal(calls.length,1);assert.equal(permits.length,0);
 }
 setup([http(503,{},"120")]);await assert.rejects(outline,e=>e.aiCode==="AI_PROVIDER_BUSY");assert.equal(permits.length,0);
 setup([Object.assign(Error("secret"),{name:"TimeoutError"}),good(raw)]);await outline();assert.deepEqual(permits,["retry"]);
 setup([{ok:true,json:async()=>{throw new TypeError("response stream failed")}},good(raw)]);await outline();assert.deepEqual(permits,["retry"]);
 // Invalid successful response still gets one validation repair and no accidental extra transport budget.
 setup([http(503),good({scope:"broad",steps:[]}),good(raw)]);
 await outline();assert.deepEqual(permits,["retry","repair"]);assert.deepEqual(calls,["gemini-primary","gemini-fallback","gemini-fallback"]);
 setup([good({scope:"broad",steps:[]}),http(503),good(raw)]);
 await outline();assert.deepEqual(permits,["repair","retry"]);
 setup([http(503),http(503),good({scope:"broad",steps:[]})]);
 await assert.rejects(outline,e=>e.aiCode==="AI_INVALID_CONTENT");assert.equal(permits.length,2);
 setup([good({scope:"broad",steps:[]}),good({scope:"broad",steps:[]})]);
 await assert.rejects(outline,e=>e.aiCode==="AI_INVALID_CONTENT");assert.deepEqual(permits,["repair"]);
 setup([{ok:true,json:async()=>({promptFeedback:{blockReason:"SAFETY"}})}]);
 await assert.rejects(outline,e=>e.aiCode==="AI_CONTENT_BLOCKED");assert.equal(permits.length,0);
 setup([http(503)]);
 await assert.rejects(()=>ai.outline(input,{},undefined,async()=>{throw Object.assign(Error("attempt quota"),{status:429})}),e=>e.status===429);assert.equal(calls.length,1);
 setup([http(503)]);await assert.rejects(()=>ai.outline(input,{}),e=>e.aiCode==="AI_PROVIDER_BUSY");assert.equal(calls.length,1);
 // A slow initial attempt cannot trigger an extra call outside the monotonic window.
 const realPerformance=global.performance;
 try{let now=0;global.performance={now:()=>now};
  let count=0;await assert.rejects(()=>ai.outline(input,{},async()=>{count++;now=60000;throw Object.assign(Error("slow"),{aiTransient:true})},async()=>{throw Error("must not reserve")}),/slow/);assert.equal(count,1);
 }finally{global.performance=realPerformance}
 // End-to-end Express API with real generator and mocked DB/provider: no new public retry endpoint.
 const uid="10000000-0000-4000-8000-000000000001",lease="10000000-0000-4000-8000-000000000002";
 let rpcs=[],denied=false,wrongLease=false,saveCount=0;
 const db={rpc:async(name,p)=>{
   assert.equal(p.p_uid,uid);rpcs.push(p);
   if(name==="cs_roadmap_apply"){
    if(p.p_op==="list")return {data:{plans:[],today:"2026-12-24"}};
    assert.equal(p.p_op,"create");saveCount++;assert.equal(p.p_payload.steps.length,9);
    return {data:{plans:[{steps:p.p_payload.steps}]}};
   }
   if(p.p_op==="reserve")return {data:{lease}};
   if(p.p_op==="retry"||p.p_op==="repair"){assert.equal(p.p_args.lease,lease);assert.equal(p.p_args.kind,"outline");return {data:denied?{denied:"global_quota"}:{lease:wrongLease?uid:lease}}}
   if(p.p_op==="release")return {data:{}};
   throw Error("unexpected db call");
 }};
 const app=express();app.use("/api/roadmap",express.json(),createRouter({db,auth:(req,res,next)=>{if(req.get("Authorization")!=="Bearer test")return res.sendStatus(401);req.userId=uid;next()},readEvidence:async()=>({}),addRevision:async()=>({added:0})}));
 const post=op=>request(app).post("/api/roadmap/"+op).set("Authorization","Bearer test").send(input);
 setup([http(503),good(raw)]);await post("create").expect(200);assert.equal(saveCount,1);
 assert.deepEqual(rpcs.map(x=>x.p_op),["list","reserve","retry","create","release"]);assert.equal(rpcs.at(-1).p_args.success,true);
 rpcs=[];denied=true;setup([http(503)]);let res=await post("create").expect(429);assert.equal(res.body.code,"AI_SHARED_QUOTA");assert.equal(calls.length,1);assert.equal(saveCount,1);assert.equal(rpcs.at(-1).p_args.success,false);
 rpcs=[];denied=false;wrongLease=true;setup([http(503)]);res=await post("create").expect(503);assert.equal(res.body.code,"AI_RETRY_WINDOW");assert.equal(calls.length,1);assert.equal(rpcs.at(-1).p_args.success,false);
 rpcs=[];wrongLease=false;setup([http(503),http(503),http(503)]);res=await post("create").expect(503);assert.equal(res.body.code,"AI_PROVIDER_BUSY");assert.match(res.body.message,/temporarily/);assert.equal(saveCount,1);assert.equal(rpcs.at(-1).p_args.success,false);
 rpcs=[];setup([http(429)]);res=await post("create").expect(429);assert.equal(res.body.code,"AI_PROVIDER_RATE_LIMIT");
 await post("retry").expect(400);await request(app).post("/api/roadmap/create").send(input).expect(401);
 const {roadmapHttpError,roadmapTransportError}=await import("../src/roadmap/errors.mjs");
 assert.match(roadmapHttpError(503,null).message,/temporarily unavailable/);
 assert.equal(roadmapHttpError(429,{message:"Provider limit",code:"AI_PROVIDER_RATE_LIMIT"}).code,"AI_PROVIDER_RATE_LIMIT");
 assert.match(roadmapTransportError({name:"TimeoutError"},"create").message,/Refresh your roadmap/);
 assert.equal(roadmapTransportError(new TypeError(),"material").code,"ROADMAP_NETWORK");
 console.log("PASS V10.2: model fallback, backoff, network/429/503, no retries on fatal errors, shared repair cap, deadline, quota-safe HTTP, frontend errors");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{global.fetch=origFetch;for(const k of ["GEMINI_API_KEY","GEMINI_MODEL","GEMINI_FALLBACK_MODELS"]){if(origEnv[k]===undefined)delete process.env[k];else process.env[k]=origEnv[k]}});
