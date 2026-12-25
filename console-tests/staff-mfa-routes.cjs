const assert=require("node:assert/strict"),express=require("express"),request=require("supertest");
const uid="10000000-0000-4000-8000-000000000001",sid="10000000-0000-4000-8000-000000000002",other="10000000-0000-4000-8000-000000000003",origin="http://localhost:5174";
let calls=[],deny=false,blocked=false,tokenSet=new Set();
const token=(age=0,aal="aal2",amr,sub=uid,session=sid)=>{
 const t="h."+Buffer.from(JSON.stringify({sub,session_id:session,aal,iat:Math.floor(Date.now()/1000),amr:amr??[{method:"totp",timestamp:Math.floor(Date.now()/1000)-age}]})).toString("base64url")+".sig";tokenSet.add(t);return t;
};
const db={auth:{getUser:async t=>tokenSet.has(t)?{data:{user:{id:uid}}}:{error:true}},rpc:async(name,p)=>{
 calls.push({name,p});if(deny)return {error:{code:"42501"}};
 if(p.op==="access"&&blocked)return {error:{code:"CS001"}};
 return {data:p.op==="check"?true:p.op==="stafflookup"?[{id:other,email:"student@example.test",student_account:true}]:true};
}};
const app=express();app.use("/api/admin",require("../backend/src/admin/router")(db,origin));
const post=(op,body={},t=token())=>request(app).post("/api/admin/"+op).set("Origin",origin).set("Authorization","Bearer "+t).send(body);
(async()=>{
 const access={uid:other,role:"ADMIN",reason:"Verified staff"};
 await post("check",{},token(20000,"aal1")).expect(200);
 await post("sessionStatus",{},token(300,"aal2")).expect(200);
 assert.equal(calls.at(-1).p.op,"check");
 await post("overview",{},token(14390)).expect(200);
 await post("access",access,token(14390)).expect(200);assert.equal(calls.at(-1).name,"cs_console_staff_directory");
 for(const op of ["sessionStatus","overview","me","stafflookup","access"]){
  const body=op==="access"?access:op==="stafflookup"?{email:"student@example.test"}:{};
  const n=calls.length,r=await post(op,body,token(14400)).expect(403);
  assert.equal(r.body.code,"MFA_EXPIRED");assert.equal(calls.length,n);
 }
 await post("me",{},token(0,"aal2",[])).expect(403);
 await post("me",{},token(-30)).expect(403);
 await post("me",{},token(0,"aal2",[{method:"password",timestamp:Math.floor(Date.now()/1000)}])).expect(403);
 await post("me",{},token(0,"aal1")).expect(403);
 await post("me",{},token(0,"aal2",undefined,other)).expect(401);
 await post("me",{},token().replace(/sig$/,"forged")).expect(401);
 // New TOTP verification, not fresh JWT iat, unlocks access.
 await post("me",{},token(0)).expect(200);
 const r=await post("stafflookup",{email:"student@example.test"}).expect(200);
 assert.equal(r.body.data[0].student_account,true);assert.equal(calls.at(-1).name,"cs_console_staff_directory");
 blocked=true;const b=await post("access",access).expect(409);assert.match(b.body.error,/student account/);
 deny=true;await post("sessionStatus").expect(403);await post("me").expect(403);
 console.log("PASS 4-hour MFA: all admin reads/writes, exact expiry, fresh-token cannot extend, reverify, AAL1, forged JWT, role/session denial, staff lookup and blocked grant");
})().catch(e=>{console.error(e);process.exitCode=1});
