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
create table users(id uuid primary key,username text,created_at timestamptz);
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
    await pg.query("select public.cs_console_v6($1,$1,$2,$3) as v", [
      id,
      op,
      JSON.stringify(args),
    ])
  ).rows[0].v;
}
await pg.exec(`reset role;
create table platform_stats(platform_account_id uuid,problems_solved int,hard_solved int,max_rating int,current_rating int,contest_count int,contributions int);
create table sr_history(uid uuid,at_time timestamptz,qid uuid,automatic boolean,outcome text);
create table rating_history(user_id uuid,platform text,contest_id uuid,recorded_at timestamptz);
create table cs_badge_profiles(uid uuid,featured text[]);`);
if (process.env.MERIT_SQL)
  await pg.exec(readFileSync(process.env.MERIT_SQL, "utf8"));
else
  await pg.exec(`create table cs_merit_profiles(uid uuid primary key,featured text[] default '{}',version bigint default 0);
create table cs_merits(uid uuid references cs_merit_profiles,badge text, recorded_at timestamptz default now(),primary key(uid,badge));
create function public.cs_merit_action(u uuid,op text,payload jsonb) returns void language sql as $$ insert into public.cs_merit_profiles(uid) values(u) $$;`);
for (let i = 0; i < 2; i++) await apply("20261223000300_console_merits");
await pg.exec(`alter table auth.users add column email text;
alter table public.users enable row level security; grant select on public.users to authenticated; create policy own_fixture on public.users for select to authenticated using(true);
update auth.users set email=id::text||'@example.test';
create table qstub(uid uuid primary key, starts int default 0);
create function public.cs_manual_sync_status(p_user uuid) returns jsonb language sql as $$select jsonb_build_object('remaining',2,'nextSlotInSeconds',0,'retryAfterSeconds',0)$$;
create function public.cs_begin_user_sync(p_user uuid,p_lease uuid,p_initial boolean) returns jsonb language plpgsql as $$begin
 insert into public.qstub(uid,starts) values(p_user,1) on conflict(uid) do update set starts=qstub.starts+1;
 return '{"accepted":true,"remaining":1}'::jsonb;end$$;
insert into cs_console.members values('${quiet}','ADMIN',true);
`);
await apply("20261223000400_console_controls");
await apply("20261223000400_console_controls");
await pg.exec("set role anon");
const status=async()=> (await pg.query("select cs_site_controls() v")).rows[0].v;
assert.equal((await status()).registration,true);
await assert.rejects(rpc("siteSettings"));
await assert.rejects(pg.query("select * from cs_console.site_controls"));
await assert.rejects(pg.query("select public.cs_claim_platform_run()"));
await assert.rejects(pg.query("select public.cs_site_sync_status($1)",[live]));
await pg.exec("reset role;set role service_role");
let d=await rpc("siteSettings");
assert.equal(d.manual_daily,48);
assert.equal(d.hours,12);
assert.equal(d.feedback,true);
await assert.rejects(rpc("siteSettings",{},quiet));
let {nextSync,...draft}=d;
draft={...draft,manual_daily:2,registration:false,notifications:false,maintenance:false,reason:"Integration test"};
assert.equal(await rpc("saveSite",draft),true);
await assert.rejects(rpc("saveSite",draft));
await assert.rejects(rpc("saveSite",{...draft,revision:1},quiet));
await assert.rejects(rpc("notify",{id:live,audience:"student",key:live,title:"Test",body:"Test",expected:1}));
assert.equal((await rpc("stafflookup",{email:live+"@example.test"}))[0].id,live);
assert.equal((await rpc("staff")).length,2);
const call=async()=> (await pg.query("select cs_site_begin_user_sync($1,$1,false) v",[live])).rows[0].v;
assert.equal((await call()).accepted,true);
assert.equal((await call()).accepted,true);
assert.equal((await call()).reason,"daily_limit");
assert.equal((await pg.query("select cs_site_sync_status($1) v",[live])).rows[0].v.remaining,0);
await pg.exec("reset role");
assert.equal((await pg.query("select starts from public.qstub where uid=$1",[live])).rows[0].starts,2);
await assert.rejects(pg.query("insert into auth.users(id,email_confirmed_at,email) values(gen_random_uuid(),now(),'new@example.test')"));
await pg.exec("update cs_console.sync_schedule set next_at=now()-interval '1 second';set role service_role");
const claim=async()=> (await pg.query("select cs_claim_platform_run() id")).rows[0].id;
const run=await claim();assert.ok(run);assert.equal(await claim(),null);
await pg.query("select cs_finish_platform_run($1,'Completed',1,0,0,0)",[run]);
assert.equal((await rpc("health")).runs[0].status,"Completed");
assert.equal(await rpc("revokeSessions",{uid:quiet,reason:"Test console revocation"}),true);
await assert.rejects(rpc("health",{},quiet));
await assert.rejects(rpc("revokeSessions",{uid:admin,reason:"Test self revoke"}));
assert.equal(await rpc("access",{uid:live,role:"MODERATOR",reason:"Test staff access"}),true);
await assert.rejects(rpc("overview",{},live)); // old student session is revoked for staff access
await pg.exec("reset role;insert into auth.sessions values(gen_random_uuid(),'"+live+"','aal2',null);set role service_role");
const next=await rpc("siteSettings");
let {nextSync:ignored,...update}=next;
await rpc("saveSite",{...update,registration:true,maintenance:true,reason:"Maintenance test"});
assert.equal((await call()).reason,"maintenance");
assert.equal(await claim(),null);
await pg.exec("reset role");
await pg.query("insert into auth.users(id,email_confirmed_at,email) values(gen_random_uuid(),now(),'new@example.test')");
await pg.exec("set role authenticated");
await assert.rejects(pg.query("select cs_feedback('Bug','Test feedback')"));
assert.equal((await status()).maintenance,true);
assert.equal((await pg.query("select count(*) n from public.users")).rows[0].n,0);
await pg.close();console.log("Controls migration, RLS, signup, quota, job claims, settings conflicts and staff revocation passed");
