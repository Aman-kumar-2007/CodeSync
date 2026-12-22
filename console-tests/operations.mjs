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
await pg.exec(`
create function auth.uid() returns uuid language sql as $$select '${live}'::uuid$$;
create table cs_badges(uid uuid,badge text,recorded_at timestamptz);
insert into cs_badges values('${live}','solved-50',now());
create table notifications(id uuid primary key default gen_random_uuid(),title text,message text,type text);
create table notification_recipients(notification_id uuid,user_id uuid,is_read boolean default false);
create function public.cs_leaderboard_v3() returns table("userId" uuid,rank int,score int,solved int) language sql as $$select id,1,100,50 from public.users$$;`);
await apply("20261223000200_console_operations");
await apply("20261223000200_console_operations");
await pg.exec(
  `insert into cs_console.members values('${admin}','SUPER_ADMIN',true);set role authenticated`,
);
async function rpc(op, args = {}, id = admin) {
  return (
    await pg.query("select public.cs_console_v4($1,$1,$2,$3) as v", [
      id,
      op,
      JSON.stringify(args),
    ])
  ).rows[0].v;
}
await assert.rejects(rpc("overview"));
await pg.exec("reset role;set role service_role");

assert.equal((await rpc("platforms", { provider: "CODEFORCES" })).total, 0);
assert.equal((await rpc("platforms", { provider: "GITHUB" })).total, 2);
assert.equal((await rpc("talent"))[0].n, 1);
assert.equal((await rpc("leaderboard", { filter: "all" })).total, 2);
await rpc("review", { uid: live, flagged: true, reason: "review" });
assert.equal((await rpc("leaderboard", { filter: "flagged" })).total, 1);
assert.equal((await rpc("badges"))[0].holders, 1);
assert.equal((await rpc("holders", { key: "solved-50" })).length, 1);
assert.equal(
  (await rpc("preview", { audience: "badge", key: "solved-50" })).count,
  1,
);
const msg = {
  title: "Testing",
  body: "Hello",
  id: live,
  audience: "all",
  key: "",
  expected: 2,
};
await assert.rejects(rpc("notify", { ...msg, expected: 1 }));
assert.equal((await rpc("notify", msg)).count, 2);
assert.equal((await rpc("notify", msg)).duplicate, true);
assert.equal((await rpc("notifications", {})).length, 1);
await rpc("publish", {
  ...msg,
  id: admin,
  ends: new Date(Date.now() + 3600000).toISOString(),
});
await pg.exec("reset role;set role authenticated");
const banners = async () =>
  (await pg.query("select cs_active_banners() as v")).rows[0].v;
assert.equal((await banners()).length, 1);
await assert.rejects(rpc("notify", msg));
await pg.exec("reset role;set role service_role");
await rpc("withdraw", { id: admin });
await pg.exec(
  `reset role;insert into cs_console.members values('${quiet}','MODERATOR',true);set role authenticated`,
);
assert.equal((await banners()).length, 0);
await pg.exec("reset role;set role service_role");
await assert.rejects(rpc("notify", msg, quiet));
await assert.rejects(rpc("badges", {}, quiet));
await pg.close();
console.log("Operations migration and permissions passed");
