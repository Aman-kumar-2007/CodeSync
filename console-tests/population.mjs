import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const pg = new PGlite();
const [admin, live, gone, soft, quiet] = [1, 2, 3, 4, 5].map(
  (i) => "10000000-0000-4000-8000-00000000000" + i,
);
await pg.exec(`set timezone='Asia/Kolkata';create role anon;create role authenticated;create role service_role;create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid,user_id uuid,aal text,not_after timestamptz);
create table users(id uuid,username text,created_at timestamptz);
create table daily_activity(user_id uuid,activity_date date,platform text,problem_count int,contribution_count int,submission_count int,contest_count int);
create table contests(id uuid,name text,platform text,start_time timestamptz);
create table contest_participation(user_id uuid,contest_id uuid,rank int,rating_change int);
create table platform_accounts(user_id uuid,id uuid,username text,platform text,verification_status text,last_synced_at timestamptz);
insert into contests values('${admin}','Test','CF',now());`);
for (const id of [admin, live, gone, soft, quiet]) {
  await pg.exec(`insert into users values('${id}','student${id.at(-1)}',now());
insert into auth.sessions values('${id}','${id}','aal2',null);
insert into platform_accounts values('${id}','${id}','handle','GITHUB','VERIFIED',null);`);
  if (id !== gone)
    await pg.exec(
      `insert into auth.users values('${id}',now(),${id === soft ? "now()" : "null"})`,
    );
  if (id !== quiet)
    await pg.exec(
      `insert into daily_activity values('${id}',current_date,'CODEFORCES',1,0,0,0);insert into contest_participation values('${id}','${admin}',3,20)`,
    );
}
const apply = (name) =>
  pg.exec(
    readFileSync(
      new URL(
        "../backend/supabase/migrations/" + name + ".sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
await apply("20261222000100_admin_console");
if (!process.env.SKIP_V2) await apply("20261222000200_console_trends");
await apply("20261223000100_console_students");
await apply("20261223000100_console_students");
await pg.exec(
  `insert into cs_console.members values('${admin}','SUPER_ADMIN',true);set role authenticated`,
);
async function rpc(op, args = {}, id = admin) {
  return (
    await pg.query("select public.cs_console_v1($1,$1,$2,$3) as v", [
      id,
      op,
      JSON.stringify(args),
    ])
  ).rows[0].v;
}
await assert.rejects(rpc("overview"));
await pg.exec("reset role;set role service_role");
const s = await rpc("overview");
assert.deepEqual(
  [s.users, s.active, s.platforms.CODEFORCES, s.newUsers, s.contests],
  [2, 1, 1, 2, 1],
);
assert.equal((await rpc("students", { filter: "unknown" })).rows[0].id, quiet);
assert.equal((await rpc("export")).total, 2);
assert.equal((await rpc("compare", { ids: [live, soft, gone] })).total, 1);
assert.equal((await rpc("contests"))[0].participants, 1);
assert.equal((await rpc("platforms")).total, 2);
assert.equal((await rpc("sync")).never, 2);
assert.equal((await rpc("talent")).length, 2);
await pg.exec(
  `reset role;delete from auth.users where id='${live}';set role service_role`,
);
assert.equal((await rpc("students")).total, 1);
assert.equal((await rpc("overview")).active, 0);
assert.equal((await rpc("contests")).length, 0);
await rpc("access", { uid: quiet, role: "MODERATOR", reason: "test grant" });
await assert.rejects(rpc("sync", {}, quiet));
await assert.rejects(rpc("export", {}, quiet));
await pg.close();
console.log("Student scope and permissions passed");
