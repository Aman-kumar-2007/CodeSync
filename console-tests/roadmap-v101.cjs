const assert=require("node:assert/strict");
const ai=require("../backend/src/roadmap/ai");
const {references}=require("../backend/src/roadmap/sources");
const {createRouter}=require("../backend/src/roadmap/routes");
const express=require("express"),request=require("supertest");
const input={track:"custom",title:"Spring Boot",level:"beginner",topics:["Spring Boot"],daily_goal:1,weekly_goal:2,target_date:null,today:"2026-12-24",reminders:false};
const rows=(titles,scope="broad",coverage=()=>[1])=>({scope,steps:titles.map((title,i)=>({title,phase:i<2?"Foundations":"Implementation",minutes:180,tags:["spring boot"],task:"Implement the topic and validate it with practical tests.",covers:coverage(i)}))});
const broad=rows(["Java and Maven","Spring IoC","Spring Boot setup","REST controllers","Validation","JPA persistence","Security","Testing","Deployment","Capstone"]);
const focus=rows(["REST controller setup","DTO validation","API service","Exception handling","API tests"],"focused");
const compact=rows(["Setup","Essential REST","Test and demo"],"timeboxed");
const combined=rows(["Docker images","Docker networking","Compose","Kubernetes deployment","Kubernetes services","Integrated deployment"],"combined",i=>i<3?[1]:i<5?[2]:[1,2]);
const fixture="Explore this concept with a concrete example. Design the implementation, explain why the code works, test boundary conditions and compare trade-offs. ".repeat(3).trim();
const lessonRaw={objectives:["Explain the core concepts","Build a working example","Test expected behavior"],prerequisites:["Understand basic Java syntax"],mistakes:["Check input validation","Do not expose credentials","Test failure paths"],example:{title:"Worked example",code:"public record User(String name) {}",explanation:fixture},interview:[1,2,3].map(i=>({question:"Explain the behavior in case "+i,answer:fixture})),subtopics:["Controllers","Validation","Services","Testing"],articles:[{title:"Concept",body:fixture},{title:"Tradeoffs",body:fixture}],tutorials:[{title:"Walkthrough",body:fixture}],exercises:Array.from({length:8},(_,i)=>({title:"Exercise "+i,difficulty:["Easy","Medium","Hard"][i%3],task:"Implement a component and test empty input as well as invalid values. Exercise "+i,hint:"Start from a minimal working example.",solution:"Implement the component and verify the expected result using a boundary test."})),project:"Build a small tested CRUD application with validation and error handling.",practiceIds:[],referenceIds:[]};
const plan={id:"10000000-0000-4000-8000-000000000101",version:0,track:"custom",title:"Spring Boot",level:"beginner",steps:[]};
const step={id:"spring-rest",ai:true,title:"Spring Boot REST APIs",phase:"Implementation",task:"Implement a validated REST controller.",tags:["spring boot","spring rest"],status:"todo"};
plan.steps=[step];
(async()=>{
 const result=await ai.outline(input,{weak:["java"]},async(prompt,schema)=>{
  assert.match(prompt,/infer scope/i);assert.match(prompt,/Spring Boot/);assert.match(prompt,/Numbered requests/);assert.ok(schema.properties.scope);
  return broad;
 });
 assert.equal(result.length,10);assert.equal(result[0].status,"todo");assert.equal(result[0].customScope,"broad");
 assert.equal(new Set(result.map(x=>x.id)).size,result.length);
 assert.deepEqual(ai.normalizeCustomOutline(broad,input),result);
 assert.throws(()=>ai.normalizeCustomOutline(focus,input),e=>e.status===502);
 assert.equal(ai.normalizeCustomOutline(focus,{...input,title:"Spring Boot REST API",topics:["Spring Boot REST API"]}).length,5);
 assert.equal(ai.normalizeCustomOutline(combined,{...input,title:"Docker and Kubernetes",topics:["Docker","Kubernetes"]}).length,6);
 assert.equal(ai.normalizeCustomOutline(compact,{...input,title:"Spring Boot in 7 days",topics:["Spring Boot in 7 days"],target_date:"2026-12-31"}).length,3);
 assert.throws(()=>ai.normalizeCustomOutline({...combined,steps:combined.steps.map(x=>({...x,covers:[1]}))},{...input,topics:["Docker","Kubernetes"]}),e=>e.reason==="coverage");
 assert.throws(()=>ai.normalizeCustomOutline({...broad,steps:broad.steps.map((s,i)=>i===1?{...s,title:broad.steps[0].title}:s)},input),e=>e.status===502);
 assert.throws(()=>ai.normalizeCustomOutline({...broad,steps:broad.steps.map((s,i)=>i===2?{...s,task:"https://fabricated.example"}:s)},input),e=>e.status===502);
 assert.ok(references("custom",step.tags,step.title).some(r=>r.id==="spring-boot"));
 let calls=0,permits=0;
 const repairedOutline=await ai.outline(input,{},async()=>{calls++;return calls===1?{scope:"broad",steps:[]}:broad},async()=>{permits++});
 assert.equal(repairedOutline.length,10);assert.equal(calls,2);assert.equal(permits,1);
 // Repair only missing/invalid sections, keeping good articles and exercises unchanged.
 calls=0;permits=0;
 const missing={...lessonRaw,tutorials:[],example:{...lessonRaw.example,explanation:"short"}};
 const repaired=await ai.detail(plan,step,async(prompt,schema)=>{
  calls++;if(calls===1)return missing;
  assert.deepEqual(Object.keys(schema.properties).sort(),["example","tutorials"]);assert.match(prompt,/Replace only these invalid fields/);assert.doesNotMatch(prompt,/short"/);
  return {tutorials:lessonRaw.tutorials,example:lessonRaw.example,articles:[{title:"Do not overwrite valid fields",body:fixture}]};
 },async()=>[],async()=>{permits++});
 assert.equal(calls,2);assert.equal(permits,1);assert.deepEqual(repaired.articles,lessonRaw.articles);assert.deepEqual(repaired.example,lessonRaw.example);
 assert.deepEqual(ai.normalizeDetail({...lessonRaw,practiceIds:undefined,referenceIds:undefined},plan,[],[]).problems,[]);
 assert.throws(()=>ai.normalizeDetail({...lessonRaw,referenceIds:["unknown-identifier"]},plan,[],[]),e=>e.sections.includes("referenceIds"));
 assert.throws(()=>ai.normalizeDetail({...lessonRaw,example:{...lessonRaw.example,code:"https://example.test"}},plan,[],[]),e=>e.sections.includes("example"));
 calls=0;permits=0;
 await assert.rejects(()=>ai.detail(plan,step,async()=>{calls++;return missing},async()=>[],async()=>{permits++}),/after a repair attempt/);
 assert.equal(calls,2);assert.equal(permits,1);
 calls=0;
 await assert.rejects(()=>ai.detail(plan,step,async()=>{calls++;return missing},async()=>[],async()=>{throw Object.assign(Error("Quota denied"),{status:429})}),e=>e.status===429);
 assert.equal(calls,1);
 calls=0;permits=0;
 await assert.rejects(()=>ai.detail(plan,step,async()=>{calls++;throw Object.assign(Error("Provider rate limit"),{status:429})},async()=>[],async()=>{permits++}),e=>e.status===429);
 assert.equal(calls,1);assert.equal(permits,0);
 // Truncation retries a complete compact response; safety blocks never retry.
 const oldFetch=global.fetch;process.env.GEMINI_API_KEY="mock";process.env.GEMINI_MODEL="gemini-test";
 try{
   calls=0;permits=0;
   global.fetch=async(url,options)=>{
     calls++;const req=JSON.parse(options.body);assert.equal(req.generationConfig.responseSchema,undefined);assert.equal(req.generationConfig.responseMimeType,"application/json");
     return {ok:true,json:async()=>({candidates:[calls===1?{finishReason:"MAX_TOKENS"}:{finishReason:"STOP",content:{parts:[{text:JSON.stringify(lessonRaw)}]}}]})};
   };
   assert.equal((await ai.detail(plan,step,ai.gemini,async()=>[],async()=>{permits++})).exercises.length,8);
   assert.equal(calls,2);assert.equal(permits,1);
   calls=0;permits=0;global.fetch=async()=>{calls++;return {ok:true,json:async()=>({candidates:[{finishReason:"SAFETY"}]})}};
   await assert.rejects(()=>ai.detail(plan,step,ai.gemini,async()=>[],async()=>{permits++}),e=>e.status===502);assert.equal(calls,1);assert.equal(permits,0);
   calls=0;global.fetch=async()=>{calls++;return {ok:true,json:async()=>({promptFeedback:{blockReason:"SAFETY"}})}};
   await assert.rejects(()=>ai.detail(plan,step,ai.gemini,async()=>[],async()=>{permits++}),e=>e.status===502);assert.equal(calls,1);assert.equal(permits,0);
   calls=0;global.fetch=async()=>{calls++;throw Object.assign(Error("private provider message"),{name:"TimeoutError"})};
   await assert.rejects(()=>ai.detail(plan,step,ai.gemini,async()=>[],async()=>{permits++}),e=>e.status===503&&e.message.includes("timed out"));assert.equal(calls,1);assert.equal(permits,0);
 }finally{global.fetch=oldFetch;delete process.env.GEMINI_API_KEY;delete process.env.GEMINI_MODEL}
 // HTTP integration: permit is server-owned and only called after validation failure.
 const uid="10000000-0000-4000-8000-000000000001",lease="10000000-0000-4000-8000-000000000002";
 let cache=null,denyRepair=false,alwaysInvalid=false,providerCalls=0,rpcCalls=[];
 const db={rpc:async(name,p)=>{
  assert.equal(p.p_uid,uid);rpcCalls.push(p);
  if(name==="cs_roadmap_apply")return {data:{plans:[plan],today:"2026-12-24",selected:plan.id}};
  switch(p.p_op){
   case "get":return {data:{content:cache}};
   case "reserve":return {data:{lease}};
   case "repair":return {data:denyRepair?{denied:"attempt_quota"}:{lease}};
   case "save":cache=p.p_args.content;return {data:{content:cache}};
   case "release":return {data:{}};
  }throw Error("Unexpected RPC");
 }};
 const app=express();app.use("/api/roadmap",express.json(),createRouter({db,auth:(req,res,next)=>{if(req.get("Authorization")!=="Bearer mock")return res.sendStatus(401);req.userId=uid;next()},readEvidence:async()=>({}),addRevision:async()=>({added:0}),generator:{configured:()=>true,outline:(p,e,_call,permit)=>ai.outline(p,e,async(prompt,schema)=>{assert.match(prompt,/"today":"2026-12-24"/);assert.ok(schema.properties.scope);return broad},permit),detail:(p,s,_call,_candidates,permit)=>ai.detail(p,s,async()=>{providerCalls++;return alwaysInvalid||providerCalls%2===1?missing:lessonRaw},async()=>[],permit)}}));
 const args={id:plan.id,version:0,step:step.id};
 const post=(op,p)=>request(app).post("/api/roadmap/"+op).set("Authorization","Bearer mock").send(p);
 await request(app).post("/api/roadmap/material").send(args).expect(401);
 await post("repair",args).expect(400);assert.equal(providerCalls,0);
 await post("material",args).expect(200);
 assert.equal(providerCalls,2);assert.equal(rpcCalls.filter(x=>x.p_op==="repair").length,1);assert.equal(rpcCalls.findLast(x=>x.p_op==="release").p_args.success,true);
 await post("material",args).expect(200);assert.equal(providerCalls,2);
 cache=null;denyRepair=true;providerCalls=0;rpcCalls=[];
 await post("material",args).expect(429);assert.equal(providerCalls,1);assert.equal(rpcCalls.some(x=>x.p_op==="save"),false);assert.equal(rpcCalls.findLast(x=>x.p_op==="release").p_args.success,false);
 denyRepair=false;alwaysInvalid=true;providerCalls=0;rpcCalls=[];
 await post("material",args).expect(502);assert.equal(providerCalls,2);assert.equal(rpcCalls.some(x=>x.p_op==="save"),false);assert.equal(rpcCalls.findLast(x=>x.p_op==="release").p_args.success,false);
 const {today,...createInput}=input;
 await post("create",createInput).expect(200);
 const createCall=rpcCalls.findLast(x=>x.p_op==="create");
 assert.equal(createCall.p_payload.steps.length,10);assert.equal(createCall.p_payload.steps[0].status,"todo");
 assert.equal(createCall.p_payload.today,undefined);assert.equal(createCall.p_payload.topics,undefined);
 console.log("PASS V10.1: adaptive custom scope, input coverage, bounded field repair, provider truncation, safety/429 handling, cache and quota-protected HTTP integration");
})().catch(e=>{console.error(e);process.exitCode=1});
