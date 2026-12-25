const assert=require("node:assert/strict"),express=require("express"),request=require("supertest");
const uid="10000000-0000-4000-8000-000000000001",sid="10000000-0000-4000-8000-000000000002",id="10000000-0000-4000-8000-000000000003",origin="http://localhost:5174";
let calls=[],err=null;
const db={auth:{getUser:async t=>t.endsWith(".verified")?{data:{user:{id:uid}}}:{error:true}},rpc:async(name,args)=>{calls.push({name,args});return err?{error:{code:err}}:{data:{state:"pending"}}}};
const app=express();app.use("/api/admin",require("../backend/src/admin/router")(db,origin));
const token=(age=0,aal="aal2",sub=uid)=>"h."+Buffer.from(JSON.stringify({sub,session_id:sid,aal,amr:[{method:"totp",timestamp:Math.floor(Date.now()/1000)-age}]})).toString("base64url")+".verified";
const post=(op,args={},t=token())=>request(app).post("/api/admin/"+op).set("Origin",origin).set("Authorization","Bearer "+t).send(args);
(async()=>{
 const body={email:"staff@example.test",reason:"Approved ownership"};
 await post("ownershipStatus",{},token(1000)).expect(200);
 for(const [op,args] of [["ownershipRequest",body],["ownershipAccept",{id}],["ownershipCancel",{id}]]){
  const n=calls.length;await post(op,args,token(301)).expect(403);assert.equal(calls.length,n);
  await post(op,{...args,freshAt:Math.floor(Date.now()/1000)},token(0)).expect(400);
  await post(op,args,token(0,"aal1")).expect(403);
  await post(op,args,token(0,"aal2",id)).expect(401);
  await post(op,args,token(0).replace(/verified$/,"fake")).expect(401);
  await post(op,args).expect(200);assert.equal(calls.at(-1).name,"cs_console_ownership");
  assert.equal(calls.at(-1).args.actor_id,uid);assert.equal(calls.at(-1).args.sid,sid);assert.ok(Number.isInteger(calls.at(-1).args.args.freshAt));
 }
 await post("ownershipAccept",{id:"bad"}).expect(400);await post("ownershipRequest",{...body,email:"bad"}).expect(400);
 for(const [code,status] of [["CS003",403],["CS004",409],["CS005",409],["42501",403],["PGRST202",503]]){err=code;await post("ownershipAccept",{id}).expect(status)}
 console.log("PASS ownership HTTP: 5-minute MFA for writes, 4-hour reads, validated actor/session, forged timestamp denied, error mapping");
})().catch(e=>{console.error(e);process.exitCode=1});
