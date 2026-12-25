import assert from "node:assert/strict"
import {PGlite} from "@electric-sql/pglite"
import {readFileSync} from "node:fs"
const pg=new PGlite()
const id=n=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0")
await pg.exec(`
create role anon;create role authenticated;create role service_role bypassrls;
create schema auth;create schema cs_console;
create table auth.users(id uuid primary key,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table cs_console.members(uid uuid primary key,enabled boolean,access_level text);
create table cs_console.revoked_sessions(sid uuid primary key);
create table cs_console.student_restrictions(uid uuid primary key);
create table cs_console.site_controls(singleton boolean,maintenance boolean);
insert into cs_console.site_controls values(true,false);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('test.sid',true))$$;
create table public.users(id uuid primary key,username text,profile_setup_completed boolean not null default false,updated_at timestamptz default now());
create table public.student_profiles(user_id uuid primary key,full_name text not null,branch text not null,year integer not null,city text not null,batch text not null, updated_at timestamptz default now());
alter table public.users enable row level security;alter table public.student_profiles enable row level security;
grant select,update on users to authenticated;
grant usage on schema auth to authenticated;
create policy own_users on users for all to authenticated using(id=auth.uid()) with check(id=auth.uid());
insert into auth.users(id) values ('${id(1)}'),('${id(2)}'),('${id(3)}'),('${id(4)}');
insert into auth.sessions values ('${id(11)}','${id(1)}',null),('${id(22)}','${id(2)}',null),('${id(33)}','${id(3)}',null),('${id(44)}','${id(4)}',null);
insert into users(id,username,profile_setup_completed) values ('${id(1)}',null,false),('${id(2)}','legacy',true),('${id(3)}','admin',true),('${id(4)}','suspended',true);
insert into student_profiles values ('${id(2)}','Legacy Student','CSE',2,'','',now());
insert into cs_console.members values ('${id(3)}',true,'ADMIN');
insert into cs_console.student_restrictions values ('${id(4)}');
`)
for(const name of ["20261223000900_unified_auth_role.sql","20261223000700_student_username_changes.sql","20261225000300_academic_profiles.sql","20261225000300_academic_profiles.sql"]){
 await pg.exec(readFileSync(new URL("../backend/supabase/migrations/"+name,import.meta.url),"utf8"))
}
await pg.exec(`alter table public.student_profiles add column profile_image text;
alter table auth.sessions add column aal text default 'aal2';
alter table cs_console.student_restrictions add column suspended_at timestamptz, add column reason text;
create view cs_console.students as select u.id from public.users u where not exists(select from cs_console.members m where m.uid=u.id);
create table public.platform_accounts(user_id uuid,platform text,username text,verification_status text,last_synced_at timestamptz);
create table cs_console.events(seq int,target uuid,action text,at_time timestamptz,details jsonb);
update public.student_profiles set college='Old college',degree='BTech',academic_year=6,graduation_year=2028 where user_id='${id(2)}';`)
const adminSQL=readFileSync(new URL("../backend/supabase/migrations/20261223000500_console_administration.sql",import.meta.url),"utf8");
const adminStart=adminSQL.indexOf("create or replace function public.cs_console_v7(");
const adminEnd=adminSQL.indexOf("grant execute on function public.cs_console_v7(uuid,uuid,text,jsonb) to service_role;",adminStart);
await pg.exec(adminSQL.slice(adminStart,adminEnd+"grant execute on function public.cs_console_v7(uuid,uuid,text,jsonb) to service_role;".length));
for(let i=0;i<2;i++) await pg.exec(readFileSync(new URL("../backend/supabase/migrations/20261225000400_profile_rewind_polish.sql",import.meta.url),"utf8"))
assert.equal((await pg.query("select academic_year from student_profiles where user_id=$1",[id(2)])).rows[0].academic_year,6)
const details={college:" PW IOI ",degree:"B.Tech",branch:"Computer Science",academicYear:2,graduationYear:2028,bio:" Learning DSA "}
const as=async(n,role="authenticated")=>{await pg.exec("reset role; set role "+role);await pg.query("select set_config('test.uid',$1,false),set_config('test.sid',$2,false)",[id(n),id(n*11)])}
const setup=(name,user,academic=details)=>pg.query("select cs_complete_academic_setup($1,$2,$3::jsonb) data",[name,user,JSON.stringify(academic)])
await as(1)
await assert.rejects(pg.query("update users set profile_setup_completed=true where id=$1",[id(1)]),{code:"22023"})
for(const wrong of [{...details,academicYear:5},{...details,academicYear:6},{...details,academicYear:0},{...details,college:" "},{...details,graduationYear:2028.5},{...details,bio:1},{...details,uid:id(2)}])await assert.rejects(setup("New","new_student",wrong),{code:"22023"})
await assert.rejects(setup("New","legacy"),{code:"23505"})
const saved=(await setup("New","new_student",{...details,academicYear:7})).rows[0].data
assert.equal(saved.college,"PW IOI");assert.equal(saved.academicYear,7);assert.equal(saved.bio,"Learning DSA")
await assert.rejects(setup("New","changed"),{code:"42501"})
await assert.rejects(pg.query("select public.cs_update_own_profile_academic($1,$2,$3,$4)",[id(2),"No","no",details]),{code:"42501"})
await as(2)
const legacy=(await setup("Should not replace",null)).rows[0].data
assert.equal(legacy.name,"Legacy Student");assert.equal(legacy.username,"legacy")
await as(3);await assert.rejects(setup("Admin",null),{code:"42501"})
await as(4);await assert.rejects(setup("Suspended",null),{code:"42501"})
await as(2,"service_role")
const update=(name,user,academic)=>pg.query("select cs_update_own_profile_academic($1,$2,$3,$4::jsonb) data",[id(2),name,user,JSON.stringify(academic)])
await assert.rejects(update("Rolled back","new_name",{...details,academicYear:6}),{code:"22023"})
for(const stage of [1,2,3,4,7,8,9]) assert.equal((await update("Edited","legacy",{...details,academicYear:stage})).rows[0].data.academicYear,stage)
const changed=(await update("Edited","legacy_2",{...details,academicYear:3,bio:""})).rows[0].data
assert.equal(changed.academicYear,3);assert.equal(changed.bio,null)
await pg.exec("reset role")
assert.equal((await pg.query("select username from users where id=$1",[id(2)])).rows[0].username,"legacy_2")
assert.equal((await pg.query("select year from student_profiles where user_id=$1",[id(1)])).rows[0].year,0)
await assert.rejects(pg.query("update student_profiles set academic_year=null where user_id=$1",[id(2)]),{code:"22023"})
await assert.rejects(pg.query("update student_profiles set academic_year=5 where user_id=$1",[id(2)]),{code:"22023"})
await as(2)
const adminDetails=()=>pg.query("select cs_console_student_profile_details($1,$2,$3,$4) data",[id(3),id(33),"studentDetails",JSON.stringify({uid:id(2)})])
await assert.rejects(adminDetails(),{code:"42501"})
await as(3,"service_role")
assert.equal((await adminDetails()).rows[0].data.academics.academicYear,3)
await assert.rejects(pg.query("select cs_console_student_profile_details($1,$2,$3,$4)",[id(2),id(22),"studentDetails",JSON.stringify({uid:id(2)})]),{code:"42501"})
await pg.exec("reset role;update auth.sessions set aal='aal1' where id='"+id(33)+"';set role service_role")
await assert.rejects(adminDetails(),{code:"42501"})
await pg.exec("reset role;update auth.sessions set aal='aal2' where id='"+id(33)+"';update cs_console.members set access_level='MODERATOR' where uid='"+id(3)+"';set role service_role")
await assert.rejects(adminDetails(),{code:"42501"})
await pg.close()
console.log("PASS profile polish migration: required setup, legacy fields, transaction rollback, privacy grants, suspended/staff denial, identity edit and validation")
