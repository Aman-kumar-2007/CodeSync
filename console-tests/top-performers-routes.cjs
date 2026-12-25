const assert=require("node:assert/strict"),express=require("express"),request=require("supertest");
const uid="10000000-0000-4000-8000-000000000001",sid="10000000-0000-4000-8000-000000000002",origin="http://localhost:5174";
let calls=[],errorCode=null;
const db={auth:{getUser:async()=>({data:{user:{id:uid}}})},rpc:async(name,p)=>{calls.push({name,p});return errorCode?{error:{code:errorCode}}:{data:{version:1,coder:{rows:[]},developer:{rows:[]}}}}};
const app=express();app.use("/api/admin",require("../backend/src/admin/router")(db,origin));
const post=(body,aal="aal2",sub=uid,from=origin)=>request(app).post("/api/admin/topPerformers").set("Origin",from).set("Authorization","Bearer h."+Buffer.from(JSON.stringify({sub,session_id:sid,aal,amr:[{method:"totp",timestamp:Math.floor(Date.now()/1000)}]})).toString("base64url")+".sig").send(body);
(async()=>{
 const args={period:"week",anchor:"2025-01-15"};
 const r=await post(args).expect(200);assert.equal(r.headers["cache-control"],"no-store");assert.equal(calls[0].name,"cs_console_top_performers");assert.deepEqual(calls[0].p,{actor_id:uid,sid,op:"topPerformers",args});
 await post(args,"aal1").expect(403);await post(args,"aal2",sid).expect(401);await post(args,"aal2",uid,"http://evil.test").expect(403);
 await request(app).post("/api/admin/topPerformers").set("Origin",origin).send(args).expect(401);
 for(const body of [{...args,actor_id:uid},{period:"day",anchor:"2025-01-15"},{period:"year",anchor:"2025-02-30"},{period:"week",anchor:"2025-1-1"},{}])await post(body).expect(400);
 assert.equal(calls.length,1);
 errorCode="42501";await post(args).expect(403);errorCode="PGRST202";await post(args).expect(503);errorCode="22023";await post(args).expect(400);
 console.log("PASS Top Performers HTTP: token identity, MFA, origin, validation, no-store, RPC routing and migration errors");
})().catch(e=>{console.error(e);process.exitCode=1});
