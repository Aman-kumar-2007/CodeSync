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
await apply("20261223000500_console_administration");
await apply("20261223000500_console_administration");
await apply("20261223000600_console_integrity_scan");
await apply("20261223000600_console_integrity_scan");
await pg.exec("set role anon");
await assert.rejects(pg.query("select cs_console.integrity_report()"));
await assert.rejects(rpc("integrity"));
await assert.rejects(pg.query("select * from cs_console.student_restrictions"));
await assert.rejects(pg.query("select public.cs_student_allowed($1)",[live]));
await pg.exec("reset role;set role service_role");
await pg.exec("reset role; update auth.sessions set aal='aal1' where id='"+admin+"'; set role service_role");
assert.equal(await rpc("check"),true);
await assert.rejects(rpc("me"));
await assert.rejects(rpc("integrity"));
await pg.exec("reset role; update auth.sessions set aal='aal2' where id='"+admin+"'; set role service_role");
const report=await rpc("integrity");
assert.equal(report.issues.length,7);
assert.equal(report.issues.every(r=>r.status==="complete"),true);
await assert.rejects(pg.query("select cs_console.integrity_report()"));
await pg.exec("reset role; alter table public.platform_stats rename column platform_account_id to account_id; set role service_role");
const partial=await rpc("integrity");
assert.equal(partial.issues.find(r=>r.key==="missing_stats").status,"unavailable");
assert.equal(partial.issues.find(r=>r.key==="missing_stats").count,null);
assert.equal(partial.issues.find(r=>r.key==="orphan_activity").count,1);
await pg.exec("reset role; alter table public.platform_stats rename column account_id to platform_account_id; set role service_role");
assert.equal(report.issues.find(x=>x.key==="orphan_activity").count,1);
assert.equal(report.issues.find(x=>x.key==="missing_profiles").count,1);
await assert.rejects(rpc("integrity",{},quiet));
await assert.rejects(rpc("quarantineActivity",{expected:1,reason:"test cleanup",confirm:"QUARANTINE"}));
await assert.rejects(rpc("studentRestrict",{ids:[quiet],suspended:true,reason:"test protected staff"}));
const status=async(uid)=> (await pg.query("select public.cs_student_allowed($1) v",[uid])).rows[0].v;
assert.equal(await status(live),true);
assert.equal((await rpc("studentRestrict",{ids:[live],suspended:true,reason:"test suspension"},quiet)).updated,1);
assert.equal(await status(live),false);
assert.equal((await rpc("students",{days:30})).rows.find(r=>r.id===live).suspended,true);
assert.equal((await rpc("studentDetails",{uid:live})).suspended,true);
await assert.rejects(rpc("studentDeletionReview",{uid:live,confirm:live,reason:"test deletion review"},quiet));
assert.equal(await rpc("studentDeletionReview",{uid:live,confirm:live,reason:"test deletion review"}),true);
assert.equal((await rpc("studentDetails",{uid:live})).history.some(r=>r.action==="STUDENT_DELETION_REVIEW"),true);
await assert.rejects(rpc("studentSync",{uid:live,reason:"test sync"}));
await assert.rejects(rpc("access",{uid:live,role:"ADMIN",reason:"test grant"}));
await pg.exec("reset role;set role authenticated");
assert.equal((await pg.query("select public.cs_my_student_access() v")).rows[0].v,false);
assert.equal(Number((await pg.query("select count(*) n from users")).rows[0].n),0);
await assert.rejects(pg.query("select public.cs_feedback('Feedback','test long feedback')"));
await pg.exec("reset role;set role service_role");
assert.equal((await rpc("studentRestrict",{ids:[live],suspended:false,reason:"test restore"})).updated,1);
assert.equal(await status(live),true);
assert.equal(await rpc("studentSync",{uid:live,reason:"test sync"}),true);
await assert.rejects(rpc("studentSync",{uid:live,reason:"test spam"}));
const d=await rpc("siteSettings");delete d.nextSync;
await rpc("saveSite",{...d,maintenance:true,reason:"test maintenance"});
await assert.rejects(rpc("quarantineActivity",{expected:2,reason:"test changed scan",confirm:"QUARANTINE"}));
const batch=await rpc("quarantineActivity",{expected:1,reason:"test orphan cleanup",confirm:"QUARANTINE"});
assert.equal(batch.count,1);
assert.equal((await rpc("integrity")).issues.find(x=>x.key==="orphan_activity").count,0);
assert.equal((await rpc("integrity")).cleanup[0].rows,1);
const snapshot=await rpc("snapshot");assert.equal(snapshot.format,"codesync-operational-snapshot-v1");
assert.equal(snapshot.counts.students,1);
assert.equal(JSON.stringify(snapshot).includes(live),false);
assert.equal(await rpc("writeRecovery",{kind:"external_backup",label:"Test backup",note:"Verified by fixture",digest:null}),true);
assert.equal((await rpc("backupHistory")).length,2);
await assert.rejects(rpc("backupHistory",{},quiet));
assert.equal(await rpc("saveAdminName",{name:"Test Admin"},quiet),true);
assert.equal((await rpc("accountSettings",{},quiet)).displayName,"Test Admin");
const extra="10000000-0000-4000-8000-000000000099";
await pg.exec("reset role");
await pg.query("insert into auth.sessions values($1,$2,'aal2',null)",[extra,quiet]);
await pg.exec("set role service_role");
assert.equal((await rpc("revokeOwnSessions",{},quiet)).count,1);
await assert.rejects(pg.query("select public.cs_console_v7($1,$2,'accountSettings','{}')",[quiet,extra]));
assert.equal((await rpc("accountSettings",{},quiet)).sessions.length,1);
await pg.exec("reset role");
console.log("V7.1 SQL: isolated scan failure, migration reapply, RBAC, suspension RLS, guarded sync authorization, quarantine, backup metadata and own sessions passed");
await pg.close();
