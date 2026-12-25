const assert=require("node:assert/strict"),express=require("express"),request=require("supertest");
const uid="10000000-0000-4000-8000-000000000001",sid="10000000-0000-4000-8000-000000000002",origin="http://localhost:5174";
let config={maintenance:false,revision:9,leaderboard:true,public_profiles:true,notifications:true,smart_revision:true,achievements:true,leetcode:true,gfg:true,github:true,codeforces:true,pageMaintenance:{}},calls=[],errorCode=null,fail=false,delayed=null;
const modulePath=require.resolve("../backend/src/config/supabase");
require.cache[modulePath]={id:modulePath,filename:modulePath,loaded:true,exports:{rpc:()=>({abortSignal:async()=>{const snapshot=config;if(delayed){const wait=delayed;delayed=null;await wait}return fail?{error:true}:{data:snapshot}}})}};
const controls=require("../backend/src/services/siteControls");
const db={auth:{getUser:async()=>({data:{user:{id:uid}}})},rpc:async(name,p)=>{calls.push({name,p});return errorCode?{error:{code:errorCode}}:{data:{pages:[]}}}};
const app=express();app.use("/api/admin",require("../backend/src/admin/router")(db,origin));app.use("/api",controls.gate,(_,res)=>res.sendStatus(200));
const post=(op,body={},aal="aal2",age=0,from=origin)=>request(app).post("/api/admin/"+op).set("Origin",from).set("Authorization","Bearer h."+Buffer.from(JSON.stringify({sub:uid,session_id:sid,aal,amr:[{method:"totp",timestamp:Math.floor(Date.now()/1000)-age}]})).toString("base64url")+".sig").send(body);
const change=pages=>{config={...config,pageMaintenance:Object.fromEntries(pages.map(page=>[page,{enabled:true,message:"Maintenance test",eta:"2026-12-25T06:30:00Z"}]))};controls.invalidate()};
(async()=>{
 const args={page:"sheets",enabled:true,message:"Maintenance test",eta:null,revision:0,reason:"Testing page controls"};
 await post("pageMaintenance",{},"aal1").expect(403);await post("pageMaintenance").expect(200);
 assert.equal(calls[0].name,"cs_console_page_maintenance");
 await post("savePageMaintenance",args,"aal2",14400).expect(403);
 await post("savePageMaintenance",args,"aal2",0,"https://evil.test").expect(403);
 for(const bad of [{...args,page:"admin"},{...args,enabled:"yes"},{...args,eta:"2026-02-30T00:00:00.000Z"},{...args,reason:"x"},{...args,actor:uid},{...args,message:"x".repeat(501)}])await post("savePageMaintenance",bad).expect(400);
 await post("savePageMaintenance",args).expect(200);assert.deepEqual(calls[1].p.args,args);
 errorCode="40001";await post("savePageMaintenance",args).expect(409);errorCode="42501";await post("pageMaintenance").expect(403);errorCode="PGRST202";await post("pageMaintenance").expect(503);errorCode=null;
 change(["sheets","revision","syncmate","leaderboard","notifications","profile","public_profile","settings","dashboard","contests"]);
 for(const [method,path] of [["get","/sheets"],["post","/SHEETS/v2/search/"],["post","/revision/import"],["post","/roadmap/%72evision"],["post","/mentor/chat"],["post","/achievements/featured"],["get","/lc-import/library"],["post","/lc-import/code"],["delete","/mentor/history/x"],["get","/leaderboard"],["get","/leaderboard?rankOnly=2"],["head","/profile/student"],["get","/students/a"],["put","/profile/me"],["delete","/profile/me/photo"],["get","/preferences"],["put","/notifications/read-all"],["post","/platform-sync/sync"],["get","/contests/upcoming"]]){
  const r=await request(app)[method]("/api"+path).set("X-Page","Analytics").expect(503);assert.equal(r.headers["cache-control"],"no-store");if(method!=="head")assert.equal(r.body.code,"PAGE_MAINTENANCE");
 }
 for(const path of ["/roadmap","/analytics","/profile/me","/leaderboard?rankOnly=1","/verification/activity","/health","/lc-import","/platform-sync/readiness"])await request(app).get("/api"+path).expect(200);
 await request(app).post("/api/lc-import/batch").expect(200);await request(app).post("/api/lc-import/disconnect").expect(200);await request(app).post("/api/verification/github/start").expect(200);await request(app).post("/api/platform-sync/first-sync").expect(200);await request(app).options("/api/sheets").expect(200);
 await post("pageMaintenance").expect(200);
 change([]);await request(app).get("/api/sheets").expect(200);
 // A pending old read must not repopulate cache or admit a request after invalidation.
 let release;delayed=new Promise(r=>release=r);controls.invalidate();const pending=controls.controls();change(["sheets"]);release();assert.equal((await pending).pageMaintenance.sheets.enabled,true);
 config={...config,maintenance:true,message:"Global pause"};controls.invalidate();const global=await request(app).get("/api/sheets").expect(503);assert.equal(global.body.code,"MAINTENANCE");await post("pageMaintenance").expect(200);
 fail=true;controls.invalidate();const unavailable=await request(app).get("/api/sheets").expect(503);assert.equal(unavailable.body.code,"CONTROLS_UNAVAILABLE");
 console.log("PASS page maintenance HTTP: MFA, request validation, conflict, direct/encoded API gates, shared routes, health, admin and cache invalidation");
})().catch(e=>{console.error(e);process.exitCode=1});
