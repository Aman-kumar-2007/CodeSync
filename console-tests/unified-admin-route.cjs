const assert=require("node:assert/strict");
const express=require("express");
const request=require("supertest");
const origin="http://localhost:5173";
const staff="10000000-0000-4000-8000-000000000001";
const student="10000000-0000-4000-8000-000000000002";
const tokens=new Map();
function token(uid,aal){
  const raw="header."+Buffer.from(JSON.stringify({sub:uid,session_id:uid,aal,amr:[{method:"totp",timestamp:Math.floor(Date.now()/1000)}]})).toString("base64url")+".signature";
  tokens.set(raw,uid);return raw;
}
const staffAal1=token(staff,"aal1"),staffAal2=token(staff,"aal2"),studentAal2=token(student,"aal2");
const fake={
  auth:{getUser:async raw=>tokens.has(raw)?{data:{user:{id:tokens.get(raw)}}}:{error:true}},
  rpc:async(name,args)=>{
    assert.equal(name,"cs_console_v7");
    if(args.actor_id!==staff)return {error:{code:"42501"}};
    return {data:args.op==="check"?true:{id:staff,role:"SUPER_ADMIN"}};
  }
};
const app=express();
app.use("/api/admin",require("../backend/src/admin/router")(fake,origin));
function post(op,t,from=origin) {
  const r=request(app).post("/api/admin/"+op).set("Origin",from);
  if(t)r.set("Authorization","Bearer "+t);
  return r.send({});
}
(async()=>{
  await post("check",staffAal1,"http://localhost:5174").expect(403);
  await post("check").expect(401);
  assert.equal((await post("check",staffAal1).expect(200)).body.data,true);
  await post("me",staffAal1).expect(403);
  await post("check",studentAal2).expect(403);
  await post("me",studentAal2).expect(403);
  assert.equal((await post("me",staffAal2).expect(200)).body.data.role,"SUPER_ADMIN");
  console.log("Unified admin API: root origin exact, anonymous and student denied, AAL1 check only, AAL2 member allowed");
})().catch(e=>{console.error(e);process.exitCode=1});
