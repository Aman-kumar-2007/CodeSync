import assert from "node:assert/strict";
import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
const db=new PGlite(),id=n=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0"),q=n=>"'"+id(n)+"'";
const ids=[1,2,3,4,5,6,...Array.from({length:18},(_,i)=>10+i)];
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema cs_console;
create table auth.users(id uuid primary key,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,aal text,not_after timestamptz);
create table cs_console.members(uid uuid primary key,access_level text,enabled boolean);
create table cs_console.revoked_sessions(sid uuid primary key);
create table cs_console.student_restrictions(uid uuid primary key);
create table public.users(id uuid primary key,username text,created_at timestamptz default now());
create table public.student_profiles(user_id uuid primary key,full_name text,profile_image text);
create table public.platform_accounts(id uuid primary key,user_id uuid,platform text,username text,verification_status text,verified_at timestamptz,last_synced_at timestamptz);
create table public.platform_stats(platform_account_id uuid primary key,updated_at timestamptz);
create table public.daily_activity(user_id uuid,platform text,activity_date date,submission_count int default 0,contribution_count int default 0,problem_count int default 0,updated_at timestamptz default now(),primary key(user_id,platform,activity_date));
alter table public.daily_activity enable row level security;
create view cs_console.students as select u.id,u.username,u.created_at from public.users u join auth.users a on a.id=u.id and a.deleted_at is null where not exists(select from cs_console.members m where m.uid=u.id);
insert into auth.users(id) values ${ids.map(n=>"("+q(n)+")").join(",")};
insert into public.users(id,username) select id,'student-'||right(id::text,2) from auth.users;
insert into public.student_profiles select id,'Name '||right(id::text,2),'https://example.com/'||right(id::text,2)||'.jpg' from public.users;
insert into cs_console.members values (${q(1)},'SUPER_ADMIN',true),(${q(2)},'MODERATOR',true),(${q(3)},'ADMIN',false);
insert into auth.sessions values (${q(101)},${q(1)},'aal2',null),(${q(102)},${q(2)},'aal2',null),(${q(103)},${q(3)},'aal2',null),(${q(104)},${q(1)},'aal1',null),(${q(105)},${q(1)},'aal2',now()-interval '1 day'),(${q(106)},${q(1)},'aal2',null),(${q(107)},${q(5)},'aal2',null);
insert into cs_console.revoked_sessions values(${q(106)});
update auth.users set deleted_at=now() where id=${q(4)};
insert into cs_console.student_restrictions values(${q(6)});
-- Fixture uses an old, closed ISO week with a genuinely recorded calendar.
insert into public.platform_accounts values
(${q(201)},${q(10)},'LEETCODE','lc-one','VERIFIED','2024-01-01','2025-01-20'),
(${q(202)},${q(10)},'CODEFORCES','cf-one','VERIFIED','2024-01-01','2025-01-20'),
(${q(203)},${q(11)},'CODEFORCES','cf-two','VERIFIED','2024-01-01','2025-01-20'),
(${q(204)},${q(12)},'LEETCODE','lc-three','VERIFIED','2024-01-01','2025-01-20'),
(${q(205)},${q(13)},'GFG','gfg-one','VERIFIED','2024-01-01','2025-01-20'),
(${q(206)},${q(14)},'LEETCODE','shared','VERIFIED','2024-01-01','2025-01-20'),
(${q(207)},${q(15)},'LEETCODE','SHARED','VERIFIED','2024-01-01','2025-01-20'),
(${q(208)},${q(16)},'LEETCODE','pending','PENDING','2024-01-01','2025-01-20'),
(${q(209)},${q(17)},'LEETCODE','relinked','VERIFIED','2025-01-25','2025-01-26'),
(${q(210)},${q(18)},'GITHUB','gh-one','VERIFIED','2024-01-01','2025-01-20'),
(${q(211)},${q(19)},'GITHUB','gh-two','VERIFIED','2024-01-01','2025-01-20'),
(${q(212)},${q(20)},'GITHUB','gh-incomplete','VERIFIED','2024-01-01','2025-01-20'),
(${q(213)},${q(21)},'LEETCODE','stale','VERIFIED','2024-01-01','2025-01-10'),
(${q(214)},${q(4)},'LEETCODE','deleted','VERIFIED','2024-01-01','2025-01-20'),
(${q(215)},${q(6)},'LEETCODE','suspended','VERIFIED','2024-01-01','2025-01-20'),
(${q(216)},${q(1)},'LEETCODE','staff','VERIFIED','2024-01-01','2025-01-20');
insert into platform_stats select id,last_synced_at from platform_accounts;
insert into daily_activity(user_id,platform,activity_date,submission_count,updated_at)
select u,p,'2025-01-13'::date+d,n,'2025-01-20'::timestamptz from (values
(${q(10)}::uuid,'LEETCODE',5,4),(${q(10)}::uuid,'CODEFORCES',1000,4),(${q(11)}::uuid,'CODEFORCES',5,4),
(${q(12)}::uuid,'LEETCODE',10000,1),(${q(13)}::uuid,'GFG',9000,7),(${q(14)}::uuid,'LEETCODE',500,7),(${q(15)}::uuid,'LEETCODE',500,7),
(${q(16)}::uuid,'LEETCODE',500,7),(${q(17)}::uuid,'LEETCODE',500,7),(${q(21)}::uuid,'LEETCODE',500,7),(${q(4)}::uuid,'LEETCODE',500,7),(${q(6)}::uuid,'LEETCODE',500,7),(${q(1)}::uuid,'LEETCODE',500,7))v(u,p,n,num) cross join lateral generate_series(0,num-1)d;
insert into daily_activity(user_id,platform,activity_date,contribution_count,updated_at)
select u,'GITHUB','2025-01-13'::date+d,case when d<4 then n else 0 end,'2025-01-20'::timestamptz from (values
(${q(18)}::uuid,5,7),(${q(19)}::uuid,5000,7),(${q(20)}::uuid,5000,6))v(u,n,num) cross join lateral generate_series(0,num-1)d;
-- Outside period must not count.
insert into daily_activity(user_id,platform,activity_date,submission_count,updated_at) values(${q(10)},'LEETCODE','2025-01-20',10000,'2025-01-21');
`);
const before=(await db.query("select count(*)::int n from public.daily_activity")).rows[0].n;
const sql=readFileSync(new URL("../backend/supabase/migrations/20261224001100_top_performers.sql",import.meta.url),"utf8");
await db.exec(sql);await db.exec(sql);
const args={period:"week",anchor:"2025-01-15"};
const rpc=async(a=args,actor=1,sid=101,op="topPerformers")=>(await db.query("select public.cs_console_top_performers($1,$2,$3,$4::jsonb) result",[id(actor),id(sid),op,JSON.stringify(a)])).rows[0].result;
const deny=(f,code="42501")=>assert.rejects(f,e=>e.code===code);
const r=await rpc();
assert.equal(r.start,"2025-01-13");assert.equal(r.end,"2025-01-19");assert.equal(r.elapsedDays,7);assert.equal(r.ongoing,false);
assert.equal(r.coder.rows.length,2);assert.equal(r.coder.leaderCount,2);assert.deepEqual(r.coder.rows.map(x=>x.position),[1,1]);assert.equal(r.coder.rows[0].score,r.coder.rows[1].score);
assert.equal(r.coder.rows[0].active_days,4);assert.equal(Number(r.coder.rows[0].recorded_units),4000);assert.equal(r.coder.rows[0].profile_image,"https://example.com/10.jpg");
assert.equal(r.coder.coverage.duplicate_handles,2);assert.equal(r.coder.coverage.gfg_only,1);
assert.equal(r.developer.rows.length,2);assert.equal(r.developer.leaderCount,2);assert.equal(r.developer.rows[0].score,r.developer.rows[1].score);assert.equal(r.developer.rows[0].recorded_days,7);
assert.equal(r.developer.coverage.insufficient_evidence,1);
assert.equal((await rpc({period:"month",anchor:"2024-02-03"})).end,"2024-02-29");
assert.equal((await rpc({period:"year",anchor:"2024-04-03"})).elapsedDays,366);
assert.equal((await rpc({period:"year",anchor:"2024-04-03"})).coder.rows.length,0);
const today=(await db.query("select (now() at time zone 'Asia/Kolkata')::date::text today")).rows[0].today;
const cur=await rpc({period:"week",anchor:today});assert.equal(cur.ongoing,true);assert.equal(cur.through,today);
for(const sid of [104,105,106]) await deny(()=>rpc(args,1,sid));
await deny(()=>rpc(args,3,103));await deny(()=>rpc(args,5,107));assert.equal((await rpc(args,2,102)).coder.leaderCount,2);
for(const bad of [{period:"day",anchor:"2025-01-15"},{period:"week",anchor:"2025-02-30"},{period:"month",anchor:"2099-01-01"},{...args,uid:id(10)},{}])await deny(()=>rpc(bad),"22023");
await db.exec("set role authenticated");await deny(()=>rpc());await db.exec("reset role;set role service_role");assert.equal((await rpc()).coder.rows.length,2);await db.exec("reset role");
assert.equal((await db.query("select count(*)::int n from public.daily_activity")).rows[0].n,before);
// At a tie crossing the display cap, rank remains shared (not manufactured unique winners).
await db.exec(`
insert into auth.users(id) select ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(50,61)n;
insert into public.users(id,username) select id,'extra-'||id::text from auth.users where id::text >= '10000000-0000-4000-8000-000000000050' and id::text <= '10000000-0000-4000-8000-000000000061';
insert into public.platform_accounts
 select id,user_id,'LEETCODE','extra-'||user_id::text,'VERIFIED','2024-01-01','2025-01-20'
 from (select gen_random_uuid() id, u.id user_id from public.users u where u.id not in(select user_id from public.platform_accounts) and u.id not in(select uid from cs_console.members)) t;
insert into platform_stats select id,last_synced_at from platform_accounts on conflict do nothing;
insert into daily_activity(user_id,platform,activity_date,submission_count,updated_at)
 select user_id,'LEETCODE','2025-01-13'::date+d,5,'2025-01-20'::timestamptz from platform_accounts cross join generate_series(0,3)d where username like 'extra-%';
`);
const capped=await rpc();assert(capped.coder.leaderCount>10);assert.equal(capped.coder.rows.length,10);assert(capped.coder.rows.every(r=>r.position===1));
await db.close();console.log("PASS Top Performers SQL: IST periods, leap year, equal scoring, caps, shared handles, relink, stale/partial, profiles, eligibility, roles and RLS");
