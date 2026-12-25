const request = require("supertest");
const assert = require("node:assert/strict");
const express = require("express");
const app = express();
const id = "10000000-0000-4000-8000-000000000001";
const origin = "http://localhost:5174";
const fake = {
  auth: {
    getUser: async (token) =>
      token.endsWith("bad") ? { error: true } : { data: { user: { id } } },
  },
  rpc: async (name, p) =>
    p.op==="badges"?{data:{counts:[],custom:[],awards:true}}:["audit","access"].includes(p.op) ? { error: { code: "42501" } } : { data: p.actor_id },
};
app.use("/api/admin", require("../backend/src/admin/router")(fake, origin));
async function run() {
  const post = (op, body = {}, aal = "aal2", sig = "ok") =>
    request(app)
      .post("/api/admin/" + op)
      .set("Origin", origin)
      .set(
        "Authorization",
        "Bearer h." +
          Buffer.from(
            JSON.stringify({ sub: id, session_id: id, aal,amr:[{method:"totp",timestamp:Math.floor(Date.now()/1000)}] }),
          ).toString("base64url") +
          "." +
          sig,
      )
      .send(body);
  await request(app).post("/api/admin/me").send({}).expect(403);
  await request(app)
    .post("/api/admin/me")
    .set("Origin", origin)
    .send({})
    .expect(401);
  await post("platforms",{provider:"ALL_OTHERS"}).expect(400)
  await post("platforms",{provider:"GFG"}).expect(200)
  await post("platforms",{provider:"GFG",filter:"all",days:30,page:1,search:""}).expect(200)
  await post("notify",{id,title:"Hi",body:"Message",audience:"all",key:"",expected:2},"aal1").expect(403)
  await post("notify",{id,title:"Hi",body:"Message",audience:"all",key:"",expected:2}).expect(200)
  await post("notify",{id,title:"Hi",body:"Message",audience:"all",key:"",expected:0}).expect(400)
  await post("publish",{id,title:"Hi",body:"Message",audience:"all",key:"",starts:null,ends:new Date(Date.now()+360000).toISOString()}).expect(200)
  await post("publish",{id,title:"Hi",body:"Message",audience:"all",key:"",starts:null,ends:"yesterday"}).expect(400)
  await post("review",{uid:id,flagged:true,reason:"Test reason"}).expect(200)
  await post("preview",{audience:"badge",key:"invalid"}).expect(400)
  await post("leaderboard",{filter:"flagged"}).expect(200)
  await post("overview", {}, "aal2", "bad").expect(401);
  await post("me", {}, "aal1").expect(403);
  await post("check", {}, "aal1").expect(200);
  await post("students", { page: -1 }).expect(400);
  await post("students", { actor_id: id }).expect(400);
  await post("access", { role: "ADMIN", uid: id, reason: "check MFA" }).expect(
    403,
  );
  await post("audit").expect(403);
  assert.equal((await post("overview").expect(200)).body.data, id);
  const badges=(await post("badges").expect(200)).body.data.catalog;
  assert.ok(badges.some(b=>b.id==="solved-50"));
  assert.equal(badges.filter(b=>b.year).length,4);
  await post("createbadge",{name:"Demo",description:"First demo",rarity:"Epic",icon:"code"}).expect(200);
  await post("grant",{uid:id,key:"solved-50",reason:"demo day"}).expect(400);
  await post("grant",{uid:id,key:"custom-"+id,reason:"demo day",catalog:{}}).expect(400);
  await post("grant",{uid:id,key:"custom-"+id,reason:"demo day"}).expect(200);
  await post("configure",{hours:0,feedback:true,awards:true}).expect(400);
  await post("triage",{id,state:"Resolved"},"aal1").expect(403);
  for (let i = 0; i < 60; i++) await post("overview");
  await post("overview").expect(429);
  console.log("HTTP checks passed");
}
run();
