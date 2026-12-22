import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const pg = new PGlite();
const a = "10000000-0000-4000-8000-000000000001",
  b = a.slice(0, -1) + "2";
await pg.exec(`create role anon;create role authenticated; create role service_role;
create schema auth;create table auth.users(id uuid,email_confirmed_at timestamptz,primary key(id));
create table auth.sessions(id uuid,user_id uuid,aal text,not_after timestamptz);
create table users(id uuid,username text,created_at timestamptz);
create table daily_activity(user_id uuid,activity_date date,platform text,problem_count int,contribution_count int,submission_count int,contest_count int);
create table contests(id uuid,name text,platform text,start_time timestamptz);
create table contest_participation(user_id uuid,contest_id uuid,rank int,rating_change int);
insert into auth.users values('${a}',now()),('${b}',now());
insert into auth.sessions values('${a}','${a}','aal2',null),('${b}','${b}','aal2',null);
insert into users values('${a}','aman',now()),('${b}','demo',now());
insert into daily_activity values('${a}',current_date,'CODEFORCES',1,0,0,0),('${b}',current_date-40,'GFG',2,0,0,0);
insert into contests values('${a}','Test','CF',now()); insert into contest_participation values('${b}','${a}',5,35);`);
await pg.exec(
  readFileSync(
    new URL(
      "../backend/supabase/migrations/20261222000100_admin_console.sql",
      import.meta.url,
    ),
    "utf8",
  ),
);
const upgrade = readFileSync(new URL("../backend/supabase/migrations/20261222000200_console_trends.sql",import.meta.url),"utf8")
await pg.exec(upgrade)
await pg.exec(upgrade)
await pg.exec(
  `insert into cs_console.members values('${a}','SUPER_ADMIN',true);set role authenticated`,
);
async function rpc(op, args = {}, id = a) {
  return (
    await pg.query("select public.cs_console_v1($1,$1,$2,$3) as v", [
      id,
      op,
      JSON.stringify(args),
    ])
  ).rows[0].v;
}
await assert.rejects(rpc("me"), /permission denied/);
await pg.exec("reset role;set role service_role");
assert.equal((await rpc("me")).role, "SUPER_ADMIN");
const summary=await rpc("overview")
assert.equal(summary.active,1)
assert.equal(summary.platforms.CODEFORCES,1)
assert.equal(summary.previousActive,1)
assert.equal(summary.prior.length,30)
assert.equal(summary.registrations.reduce((a,b)=>a+b,0),2)
assert.equal(
  (await rpc("students", { filter: "inactive" })).rows[0].username,
  "demo",
);
assert.equal((await rpc("export")).rows[0].cp_days, 1);
assert.equal((await rpc("contests"))[0].best_rank, 5);
await assert.rejects(rpc("check", {}, b));
await assert.rejects(rpc("access", { uid: a, role: "DISABLED" }));
await rpc("access", { uid: b, role: "MODERATOR", reason: "test grant" });
assert.equal((await rpc("staff")).length, 2);
await assert.rejects(rpc("export", {}, b));
await assert.rejects(rpc("audit", {}, b));
await assert.rejects(rpc("access", { uid: a, role: "DISABLED" }, b));
await rpc("access", { uid: b, role: "DISABLED", reason: "test revoke" });
await assert.rejects(rpc("me", {}, b));
assert.equal((await rpc("audit")).length, 4);
await pg.exec(
  "reset role; update auth.sessions set aal='aal1';set role service_role",
);
await assert.rejects(rpc("overview"));
await pg.close();
console.log("Migration and authorization checks passed");
