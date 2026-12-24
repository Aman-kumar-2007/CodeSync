const assert=require("node:assert/strict");
const {curriculum}=require("../backend/src/roadmap/curriculum");
const ai=require("../backend/src/roadmap/ai");
const sources=require("../backend/src/roadmap/sources");
(async()=>{
 const totals={};
 for(const track of ["dsa","cp","frontend","backend","fullstack"]){
  for(const level of ["beginner","intermediate","advanced"]){
   const core=curriculum(track,level);
   assert.ok(core.length>=20&&core.length<=40);
   assert.equal(new Set(core.map(s=>s.id)).size,core.length);
   assert.ok(core.every(s=>/^[a-z0-9-]{1,40}$/.test(s.id)&&s.minutes>=15&&s.minutes<=480&&s.tags.length<=6&&s.status==="todo"&&s.ai&&s.curriculum===10));
   const phases=core.map(s=>s.phase).filter((s,i,a)=>i===0||s!==a[i-1]);
   assert.equal(new Set(phases).size,phases.length);
   const focus=phases.map(phase=>({phase,advice:"Implement each core topic and review boundary cases before moving forward."}));
   const steps=await ai.outline({track,level,title:"Learn coding"},{weak:["array"]},async(prompt,schema)=>{assert.match(prompt,/weakTopics/);assert.ok(schema.properties.focus);return {focus}});
   assert.deepEqual(steps.map(({focus,...s})=>s),core);
   assert.ok(Buffer.byteLength(JSON.stringify(steps))<110000);
   assert.throws(()=>ai.personalize(core,{focus:focus.slice(1)}),e=>e.status===502);
   assert.throws(()=>ai.personalize(core,{focus:focus.map((f,i)=>i===0?{...f,advice:"Study using https://fake.example instead of official resources."}:f)}),e=>e.status===502);
   if(level==="beginner")totals[track]=[core.length,core.reduce((n,s)=>n+s.minutes,0)/60];
  }
  assert.ok(curriculum(track,"advanced").reduce((n,s)=>n+s.minutes,0)<curriculum(track,"beginner").reduce((n,s)=>n+s.minutes,0));
 }
 const dsa=curriculum("dsa","beginner"),fe=curriculum("frontend","beginner");
 for(const id of ["arrays","hashing","recursion","trees","graphs","dp-basics","dp-sequences","range-queries"])assert.ok(dsa.some(s=>s.id===id),id);
 for(const id of ["html","css","flexbox","grid","js","async","react","routing","testing","deployment","frontend-capstone"])assert.ok(fe.some(s=>s.id===id),id);
 const custom=await ai.outline({track:"custom",level:"beginner",topics:["Java basics"]},{},async()=>({scope:"focused",steps:["Java syntax","Control flow","Java methods"].map(title=>({title,phase:"Basics",minutes:180,tags:["java"],task:"Write and test a basic Java program.",covers:[1]}))}));
 assert.equal(custom[0].title,"Java syntax");assert.equal(custom.length,3);assert.equal(custom[0].curriculum,10);
 const fixture="Explain the concept using a concrete worked example and discuss implementation choices, edge cases and expected results. ".repeat(3);
 const raw={objectives:["Explain core concepts","Implement the pattern","Test expected behavior"],prerequisites:["Understand basic programming"],mistakes:["Check boundary cases","Avoid invalid indices","Do not skip testing"],example:{title:"Worked example",code:"let total = values.reduce((a,b)=>a+b,0);",explanation:fixture},interview:[1,2,3].map(i=>({question:"Explain the trade-off in scenario "+i,answer:fixture})),subtopics:["Indexing","Frequency","Complexity","Testing"],articles:[{title:"Concept",body:fixture},{title:"Tradeoffs",body:fixture}],tutorials:[{title:"Walkthrough",body:fixture}],exercises:Array.from({length:15},(_,i)=>({title:"Exercise "+i,difficulty:["Easy","Medium","Hard"][Math.floor(i/5)],task:"Implement an operation and test empty input as well as repeated values. Exercise "+i,hint:"Start with the smallest possible input.",solution:"Trace the algorithm on a small example and compare its result with the expected value."})),project:"Design an array library with unit tests and documented time complexity.",practiceIds:[],referenceIds:[]};
 const plan={track:"dsa",level:"beginner",title:"DSA"};
 const lesson=ai.normalizeDetail(raw,plan,[],[]);assert.equal(lesson.version,10);assert.equal(lesson.exercises.length,15);assert.ok(lesson.example.code);
 assert.throws(()=>ai.normalizeDetail({...raw,exercises:raw.exercises.slice(1)},plan,[],[]),e=>e.status===502);
 assert.throws(()=>ai.normalizeDetail({...raw,exercises:raw.exercises.map(x=>({...x,difficulty:"Easy"}))},plan,[],[]),e=>e.status===502);
 assert.throws(()=>ai.normalizeDetail({...raw,practiceIds:["lc:invented"]},plan,[],[]),e=>e.status===502);
 assert.throws(()=>ai.normalizeDetail({...raw,referenceIds:["invented"]},plan,[],[]),e=>e.status===502);
 assert.throws(()=>ai.normalizeDetail({...raw,example:{...raw.example,code:"https://evil.example"}},plan,[],[]),e=>e.status===502);
 assert.equal(ai.normalizeDetail({...raw,exercises:raw.exercises.slice(0,8)},{track:"frontend"},[],[]).exercises.length,8);
 assert.throws(()=>ai.normalizeDetail({...raw,exercises:raw.exercises.slice(0,7)},{track:"frontend"},[],[]),e=>e.status===502);
 assert.ok(sources.references("frontend",["css","flexbox"],"Flexbox")[0].url.includes("CSS_flexible_box_layout"));
 const {summarize}=await import("../src/roadmap/model.js");
 const p={steps:dsa,daily_goal:1,weekly_goal:5};const slow=summarize(p,"2026-12-24","2026-12-21",5),fast=summarize(p,"2026-12-24","2026-12-21",20);
 assert.ok(slow.days>fast.days);assert.equal(slow.remaining,192*60);assert.ok(slow.weeklyHours>20);
 assert.equal(summarize({...p,steps:dsa.map(s=>({...s,status:"done"}))},"2026-12-24","2026-12-21",5).remaining,0);
 const fetchBefore=global.fetch;process.env.GEMINI_API_KEY="mock";process.env.GEMINI_MODEL="gemini-test";
 global.fetch=async(url,opts)=>{assert.match(url,/gemini-test:generateContent$/);const body=JSON.parse(opts.body);assert.equal(body.generationConfig.responseMimeType,"application/json");assert.equal(body.generationConfig.responseSchema,undefined);assert.match(body.contents[0].parts[0].text,/Contract:/);return {ok:true,json:async()=>({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify({focus:[...new Set(dsa.map(s=>s.phase))].map(phase=>({phase,advice:"Use examples and practice to validate each core concept before continuing."}))})}]}}]})}};
 try{assert.equal((await ai.outline({track:"dsa",level:"beginner"},{})).length,31)}finally{global.fetch=fetchBefore;delete process.env.GEMINI_API_KEY;delete process.env.GEMINI_MODEL}
 console.table(totals);console.log("PASS: V10 curriculum coverage, bounded payloads, personalization validation, custom compatibility, lesson quality, URL rejection, workload and prompt-only Gemini transport.");
})().catch(e=>{console.error(e);process.exitCode=1});
