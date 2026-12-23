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
create table student_profiles(user_id uuid);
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
create type notification_type as enum ('CONTEST','LEADERBOARD','STREAK','PROGRESS','SYSTEM');
create table notifications(id uuid primary key default gen_random_uuid(),title text,message text,type notification_type,created_at timestamptz default now());
create table user_preferences(user_id uuid primary key,contest_notifications boolean default true,leaderboard_notifications boolean default true);
create table sr_notices(id uuid primary key default gen_random_uuid(),uid uuid,title text,message text,created timestamptz default now(),seen boolean default false,hidden boolean default false);
create table notification_recipients(id uuid primary key default gen_random_uuid(),notification_id uuid references notifications,user_id uuid,is_read boolean default false,read_at timestamptz,created_at timestamptz default now(),unique(notification_id,user_id));
create function public.cs_leaderboard_v3() returns table("userId" uuid,rank int,score int,solved int) language sql as $$select id,case when username='changed' then 2 else 1 end,100,50 from public.users$$;`);
await apply("20261223000200_console_operations");
await apply("20261223000200_console_operations");
await pg.exec(
  `insert into cs_console.members values('${admin}','SUPER_ADMIN',true);set role authenticated`,
);
async function rpc(op, args = {}, id = admin) {
  return (
    await pg.query("select public.cs_console_v7($1,$1,$2,$3) as v", [
      id,
      op,
      JSON.stringify(args),
    ])
  ).rows[0].v;
}
await pg.exec(`reset role;
create table platform_stats(platform_account_id uuid,problems_solved int,hard_solved int,max_rating int,current_rating int,contest_count int,contributions int);
create table sr_history(uid uuid,at_time timestamptz,qid uuid,automatic boolean,outcome text);
create table rating_history(user_id uuid,platform text,contest_id uuid,recorded_at timestamptz,rating_after int,rating_change int,created_at timestamptz default now(),updated_at timestamptz default now());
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
await apply("20261223000500_console_administration");
await apply("20261223000500_console_administration");
await apply("20261223000600_console_integrity_scan");
await apply("20261223000600_console_integrity_scan");

await pg.exec(`create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;
insert into users values('20000000-0000-4000-8000-000000000001','optout',now()),('20000000-0000-4000-8000-000000000002','suspended',now());
insert into auth.users(id,deleted_at,email_confirmed_at) values('20000000-0000-4000-8000-000000000001',null,now()),('20000000-0000-4000-8000-000000000002',null,now());`);
await apply("20261223000900_unified_auth_role");
await apply("20261223001000_notifications");
await apply("20261223001000_notifications");
const opt="20000000-0000-4000-8000-000000000001", suspended="20000000-0000-4000-8000-000000000002";
await pg.exec(`insert into user_preferences(user_id,contest_notifications,leaderboard_notifications,platform_notifications) values('${opt}',false,false,false);
insert into cs_console.student_restrictions(uid,reason,actor) values('${suspended}','Test suspension','${admin}');`);
const query=async(sql,args=[]) => (await pg.query(sql,args)).rows[0]?.v;
const inbox=(uid=live,action="list",id=null,offset=0)=>query("select public.cs_inbox($1,$2,$3,$4) v",[uid,action,id,offset]);
const tick=(items=[])=>query("select public.cs_notification_tick($1) v",[JSON.stringify(items)]);
const contest={platform:"LEETCODE",name:"Weekly Test",externalContestId:"test123",startTime:new Date(Date.now()+7200000).toISOString()};
await pg.exec("set role authenticated");
await assert.rejects(inbox());await assert.rejects(tick([contest]));await assert.rejects(rpc("preview",{audience:"all"}));
await pg.exec("reset role;set role service_role");
await assert.rejects(inbox(suspended));await assert.rejects(inbox(admin));
assert.equal((await tick([contest])).delivered,1);
assert.equal((await tick([contest])).delivered,0);
assert.equal((await inbox()).unreadCount,1);
assert.equal((await inbox(opt)).totalCount,0);
const first=(await inbox()).notifications[0].id;
await assert.rejects(inbox(opt,"read",first));
assert.equal((await inbox(live,"read",first)).unreadCount,0);
assert.equal((await inbox(live,"clear")).totalCount,0);
assert.equal((await tick([contest])).delivered,0);
const preview=await rpc("preview",{audience:"all"});assert.equal(preview.count,1);
const message={title:"Platform update",body:"Testing preference-aware delivery",id:admin,audience:"all",key:"",expected:1};
await assert.rejects(rpc("notify",{...message,expected:2}));
assert.equal((await rpc("notify",message)).count,1);
assert.equal((await rpc("notify",message)).duplicate,true);
assert.equal((await inbox(opt)).totalCount,0);
await pg.exec(`reset role;update auth.sessions set aal='aal1' where id='${admin}';set role service_role`);
await assert.rejects(rpc("notify",{...message,id:live}));
await pg.exec(`reset role;update auth.sessions set aal='aal2' where id='${admin}';
update users set username='changed' where id='${live}';
update cs_console.notification_schedule set next_rank=now()-interval '1 min';
insert into contests values('${live}','Contest Results','LEETCODE',now()-interval '1 day');
insert into rating_history(user_id,platform,contest_id,recorded_at,rating_after,rating_change) values('${live}','LEETCODE','${live}',now(),1500,24);
set role service_role`);
assert.equal((await tick()).delivered,2);
assert.equal((await tick()).delivered,0);
await pg.exec(`reset role;
insert into sr_notices(uid,title,message) values('${live}','Revision','Review today'),('${opt}','Revision','Must be skipped');
with msgs as (insert into notifications(title,message,type) select 'Bulk','Test','SYSTEM' from generate_series(1,115) returning id)
insert into notification_recipients(notification_id,user_id) select id,'${live}' from msgs;
set role service_role`);
assert.equal((await inbox(opt)).totalCount,0);
const list=await inbox();
assert.equal(list.unreadCount,119);assert.equal(list.notifications.length,100);
assert.equal((await inbox(live,"list",null,100)).notifications.length,19);
assert.equal((await inbox(live,"read-all")).unreadCount,0);
assert.equal((await inbox(live,"clear")).totalCount,0);
await pg.exec("reset role;update cs_console.site_controls set notifications=false;set role service_role");
assert.equal((await tick([contest])).paused,true);await assert.rejects(inbox());
await pg.exec("reset role;update cs_console.site_controls set notifications=true;set role service_role");
const soon={...contest,externalContestId:"soon",startTime:new Date(Date.now()+1800000).toISOString()};
assert.equal((await tick([soon])).delivered,1);assert.equal((await tick([soon])).delivered,0);
assert.equal((await inbox()).notifications[0].title,"Contest starting soon");
await pg.close();
console.log("PASS: migration twice, authorization, preference filtering, admin AAL2/preview/idempotency, reminders, rank/results, ownership, revision, exact counts, pagination, clear, controls");
