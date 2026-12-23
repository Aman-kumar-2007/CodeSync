import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
const pg=new PGlite();
const id=n=>"10000000-0000-4000-8000-"+String(n).padStart(12,"0");
const q=n=>"'"+id(n)+"'";
await pg.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema cs_console;
create table auth.users(id uuid primary key,deleted_at timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table cs_console.members(uid uuid primary key, enabled boolean, access_level text);
create table cs_console.revoked_sessions(sid uuid primary key,uid uuid);
create table cs_console.student_restrictions(uid uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('request.jwt.claim.session_id',true))$$;
insert into auth.users(id) values ${Array.from({length:8},(_,i)=>'('+q(i+1)+')').join(',')};
insert into auth.sessions select ('20000000-0000-4000-8000-'||right(id::text,12))::uuid,id,null from auth.users;
insert into cs_console.members values(${q(2)},true,'SUPER_ADMIN'),(${q(3)},false,'ADMIN'),(${q(4)},true,'MODERATOR');
insert into cs_console.student_restrictions values(${q(5)});
update auth.users set deleted_at=now() where id=${q(6)};
update auth.sessions set not_after=now()-interval '1 day' where user_id=${q(7)};
insert into cs_console.revoked_sessions select id,user_id from auth.sessions where user_id=${q(8)};
`);
await pg.exec(readFileSync(new URL("../backend/supabase/migrations/20261223000900_unified_auth_role.sql",import.meta.url),"utf8"));
for(const [n,role] of [[1,"student"],[2,"admin"],[3,"disabled"],[4,"admin"],[5,"suspended"],[6,"invalid"],[7,"invalid"],[8,"invalid"]]){
 await pg.exec("reset role");
 await pg.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.session_id',$2,false)",[id(n),id(n).replace(/^1/,"2")]);
 await pg.exec("set role authenticated");
 assert.equal((await pg.query("select public.cs_my_login_role() r")).rows[0].r,role);
 assert.equal((await pg.query("select public.cs_my_student_access() r")).rows[0].r,role==="student");
}
await pg.exec("reset role; set role anon");
await assert.rejects(pg.query("select public.cs_my_login_role()"),e=>e.code==="42501");
await pg.exec("reset role; set role service_role");
for(const [n,allowed] of [[1,true],[2,false],[3,false],[4,false],[5,false],[6,false]])assert.equal((await pg.query("select public.cs_student_allowed($1) r",[id(n)])).rows[0].r,allowed);
await pg.close();
console.log("PASS: verified identity roles, suspended/disabled/deleted, expired/revoked sessions, RLS and service-only grants");
