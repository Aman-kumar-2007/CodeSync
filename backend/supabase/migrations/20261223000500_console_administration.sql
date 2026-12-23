begin;
-- V7 requires the applied V6 and original verified student schema.
create table if not exists cs_console.student_restrictions (
 uid uuid primary key references auth.users(id) on delete cascade,
 suspended_at timestamptz not null default now(),
 actor uuid not null,
 reason text not null check(length(reason) between 5 and 200)
);
create table if not exists cs_console.staff_profiles (
 uid uuid primary key references cs_console.members(uid) on delete cascade,
 display_name text not null check(length(display_name) between 2 and 45)
);
create table if not exists cs_console.recovery_records (
 id uuid primary key default gen_random_uuid(),
 actor uuid not null, created_at timestamptz not null default now(),
 kind text not null check(kind in ('external_backup','restore_drill','operational_snapshot')),
 label text not null check(length(label) between 3 and 120),
 digest text check(digest ~ '^[a-f0-9]{64}$'),
 note text not null check(length(note) between 5 and 240)
);
create table if not exists cs_console.activity_quarantine (
 batch uuid not null, uid uuid not null, actor uuid not null,
 removed_at timestamptz not null default now(), row_data jsonb not null
);
create index if not exists cs_activity_quarantine_batch on cs_console.activity_quarantine(batch);
alter table cs_console.student_restrictions enable row level security;
alter table cs_console.staff_profiles enable row level security;
alter table cs_console.recovery_records enable row level security;
alter table cs_console.activity_quarantine enable row level security;
revoke all on cs_console.student_restrictions,cs_console.staff_profiles,cs_console.recovery_records,cs_console.activity_quarantine from public,anon,authenticated,service_role;

-- Service-only, authoritative account check, including deleted Auth users.
create or replace function public.cs_student_allowed(p_uid uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select exists(select from auth.users where id=p_uid and deleted_at is null)
 and not exists(select from cs_console.student_restrictions where uid=p_uid)
$$;
revoke all on function public.cs_student_allowed(uuid) from public,anon,authenticated,service_role;
grant execute on function public.cs_student_allowed(uuid) to service_role;
-- Browser gets only its own access status, never another user's restriction reason.
create or replace function public.cs_my_student_access() returns boolean
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select public.cs_student_allowed(auth.uid())
$$;
revoke all on function public.cs_my_student_access() from public,anon,authenticated,service_role;
grant execute on function public.cs_my_student_access() to authenticated;

-- Restrictive policies on existing RLS-enabled public application tables only.
-- Never grant additional access; authenticated suspended users cannot bypass the API.
do $$
declare t record;
begin
 for t in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind in ('r','p') and c.relrowsecurity
 loop
   execute format('drop policy if exists cs_suspension_gate on public.%I',t.relname);
   execute format('create policy cs_suspension_gate on public.%I as restrictive for all to authenticated using ((select public.cs_my_student_access())) with check ((select public.cs_my_student_access()))',t.relname);
 end loop;
end $$;

create or replace function public.cs_feedback(category text, message text) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare student uuid:=auth.uid();
begin
 if not public.cs_student_allowed(student) or not exists(select from cs_console.students where id=student) or (select maintenance from cs_console.site_controls) or not (select feedback from cs_console.preferences) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(student::text,5));
 if (select count(*) from cs_console.tickets where uid=student and created>now()-interval '1 hour')>=3 then raise exception 'Hourly limit' using errcode='P0001';end if;
 insert into cs_console.tickets(uid,kind,body) values(student,category,trim(message));
end $$;
revoke all on function public.cs_feedback(text,text) from public,anon;
grant execute on function public.cs_feedback(text,text) to authenticated;
create or replace function public.cs_active_banners() returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(t) order by t.starts desc),'[]') from (
 select b.id,b.title,b.body,b.starts,b.ends from cs_console.broadcasts b
 where b.kind='publish' and not b.cancelled and b.starts<=now() and b.ends>now()
 and public.cs_student_allowed(auth.uid())
 and not (select maintenance from cs_console.site_controls)
 and exists(select from cs_console.audience(b.audience,b.audience_key) a where a.uid=auth.uid())
 order by b.starts desc limit 10) t
$$;
revoke all on function public.cs_active_banners() from public,anon;
grant execute on function public.cs_active_banners() to authenticated;

-- Read-only integrity findings, counts and limited examples, no credential columns.
create or replace function cs_console.integrity_report() returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object('scannedAt',now(),'issues',jsonb_build_array(
 jsonb_build_object('key','orphan_users','count',(select count(*) from public.users u where not exists(select from auth.users a where a.id=u.id and a.deleted_at is null)),
 'examples',(select coalesce(jsonb_agg(id),'[]') from (select u.id from public.users u where not exists(select from auth.users a where a.id=u.id and a.deleted_at is null) order by u.id limit 10) q)),
 jsonb_build_object('key','orphan_activity','count',(select count(*) from public.daily_activity d where not exists(select from auth.users a where a.id=d.user_id)),
 'examples',(select coalesce(jsonb_agg(user_id),'[]') from (select distinct d.user_id from public.daily_activity d where not exists(select from auth.users a where a.id=d.user_id) order by d.user_id limit 10) q)),
 jsonb_build_object('key','orphan_platforms','count',(select count(*) from public.platform_accounts p where not exists(select from auth.users a where a.id=p.user_id and a.deleted_at is null)),
 'examples',(select coalesce(jsonb_agg(user_id),'[]') from (select distinct p.user_id from public.platform_accounts p where not exists(select from auth.users a where a.id=p.user_id and a.deleted_at is null) order by p.user_id limit 10) q)),
 jsonb_build_object('key','duplicate_handles','count',(select count(*) from (select platform,lower(trim(username)) from public.platform_accounts where verification_status::text='VERIFIED' group by 1,2 having count(distinct user_id)>1) q),
 'examples',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select platform::text as platform,lower(trim(username)) as handle,count(distinct user_id) as users from public.platform_accounts where verification_status::text='VERIFIED' group by 1,2 having count(distinct user_id)>1 order by 3 desc,1,2 limit 10) q)),
 jsonb_build_object('key','missing_profiles','count',(select count(*) from cs_console.students u where not exists(select from public.student_profiles p where p.user_id=u.id)),
 'examples',(select coalesce(jsonb_agg(id),'[]') from (select u.id from cs_console.students u where not exists(select from public.student_profiles p where p.user_id=u.id) order by u.id limit 10) q)),
 jsonb_build_object('key','missing_stats','count',(select count(*) from public.platform_accounts p join cs_console.students u on u.id=p.user_id where p.verification_status::text='VERIFIED' and not exists(select from public.platform_stats s where s.platform_account_id=p.id)),
 'examples',(select coalesce(jsonb_agg(id),'[]') from (select p.id from public.platform_accounts p join cs_console.students u on u.id=p.user_id where p.verification_status::text='VERIFIED' and not exists(select from public.platform_stats s where s.platform_account_id=p.id) order by p.id limit 10) q)),
 jsonb_build_object('key','negative_activity','count',(select count(*) from public.daily_activity d where least(d.problem_count,d.contribution_count,d.submission_count,d.contest_count)<0),
 'examples',(select coalesce(jsonb_agg(user_id),'[]') from (select distinct d.user_id from public.daily_activity d where least(d.problem_count,d.contribution_count,d.submission_count,d.contest_count)<0 order by d.user_id limit 10) q))
 ))
$$;
revoke all on function cs_console.integrity_report() from public,anon,authenticated,service_role;

create or replace function public.cs_console_v7(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare lvl text; result jsonb; target_id uuid; ids uuid[]; qty int; expected int; batch_id uuid; reason text; flag boolean; begin
 -- Recheck live membership, MFA and session in the database for every request.
 select m.access_level into lvl from cs_console.members m join auth.sessions s on s.user_id=m.uid and s.id=sid
 join auth.users u on u.id=m.uid and u.deleted_at is null
 where m.uid=actor_id and m.enabled and (s.not_after is null or s.not_after>now())
 and (op='check' or s.aal::text='aal2') and not exists(select from cs_console.revoked_sessions r where r.sid=s.id);
 if lvl is null then raise insufficient_privilege;end if;
 if op in ('integrity','quarantineActivity','backupHistory','writeRecovery','snapshot','studentDeletionReview') and lvl<>'SUPER_ADMIN' then raise insufficient_privilege;end if;
 if op in ('studentDetails','studentRestrict','studentSync') and lvl='MODERATOR' then raise insufficient_privilege;end if;
 if op='students' then
   result:=public.cs_console_v6(actor_id,sid,op,args);
   return jsonb_set(result,'{rows}',coalesce((select jsonb_agg(r||jsonb_build_object('suspended',exists(select from cs_console.student_restrictions s where s.uid=(r->>'id')::uuid)) order by n) from jsonb_array_elements(result->'rows') with ordinality as x(r,n)),'[]'));
 elsif op='studentDetails' then
   target_id:=(args->>'uid')::uuid;
   if not exists(select from cs_console.students where id=target_id) then raise invalid_parameter_value;end if;
   return jsonb_build_object('uid',target_id,'suspended',not public.cs_student_allowed(target_id),
     'restriction',(select jsonb_build_object('at',suspended_at,'reason',s.reason) from cs_console.student_restrictions s where uid=target_id),
     'platforms',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select platform::text,username,verification_status::text,last_synced_at from public.platform_accounts where user_id=target_id order by platform limit 20)t),
     'history',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select action,at_time,details->>'reason' as reason from cs_console.events where target=target_id and action in ('STUDENT_SUSPEND','STUDENT_ACTIVATE','STUDENT_SYNC_REQUEST','STUDENT_DELETION_REVIEW') order by seq desc limit 10)t));
 elsif op='studentRestrict' then
   reason:=trim(args->>'reason');flag:=(args->>'suspended')::boolean;
   if coalesce(length(reason),0) not between 5 and 200 or jsonb_typeof(args->'suspended') is distinct from 'boolean' or jsonb_typeof(args->'ids') is distinct from 'array' then raise invalid_parameter_value;end if;
   select array_agg(distinct value::uuid) into ids from jsonb_array_elements_text(args->'ids');
   if coalesce(cardinality(ids),0) not between 1 and 25 then raise invalid_parameter_value;end if;
   -- Serializes against staff provisioning, preventing staff suspension.
   lock table cs_console.members in share row exclusive mode;
   if exists(select from unnest(ids) as t(uid) where not exists(select from cs_console.students u where u.id=t.uid)) then raise insufficient_privilege;end if;
   qty:=0;
   foreach target_id in array ids loop
    perform pg_advisory_xact_lock(hashtextextended(target_id::text,71));
    if flag then
     insert into cs_console.student_restrictions(uid,actor,reason) values(target_id,actor_id,reason) on conflict do nothing;
     if not found then continue;end if;
     if to_regclass('public.cs_lc_devices') is not null then execute 'delete from public.cs_lc_devices where user_id=$1' using target_id;end if;
     if to_regclass('public.sr_oauth') is not null then execute 'delete from public.sr_oauth where uid=$1' using target_id;end if;
    else
     delete from cs_console.student_restrictions where uid=target_id;
     if not found then continue;end if;
    end if;
    qty:=qty+1;
    insert into cs_console.events(actor,action,target,details) values(actor_id,case when flag then 'STUDENT_SUSPEND' else 'STUDENT_ACTIVATE' end,target_id,jsonb_build_object('reason',reason));
   end loop;
   return jsonb_build_object('updated',qty);
 elsif op='studentDeletionReview' then
   target_id:=(args->>'uid')::uuid;reason:=trim(args->>'reason');
   if coalesce(length(reason),0) not between 5 and 200 or args->>'confirm' is distinct from target_id::text then raise invalid_parameter_value;end if;
   lock table cs_console.members in share row exclusive mode;
   perform pg_advisory_xact_lock(hashtextextended(target_id::text,71));
   if not exists(select from cs_console.students where id=target_id) or not exists(select from cs_console.student_restrictions where uid=target_id) then raise invalid_parameter_value;end if;
   insert into cs_console.events(actor,action,target,details) values(actor_id,'STUDENT_DELETION_REVIEW',target_id,jsonb_build_object('reason',reason,'status','manual_review_required'));
   return 'true'::jsonb;
 elsif op='studentSync' then
   target_id:=(args->>'uid')::uuid;reason:=trim(args->>'reason');
   if coalesce(length(reason),0) not between 5 and 200 or not exists(select from cs_console.students where id=target_id) or not public.cs_student_allowed(target_id) then raise invalid_parameter_value;end if;
   perform pg_advisory_xact_lock(hashtextextended(target_id::text,71));
   if (select maintenance from cs_console.site_controls) or exists(select from cs_console.events where target=target_id and action='STUDENT_SYNC_REQUEST' and at_time>now()-interval '1 minute') then raise invalid_parameter_value;end if;
   insert into cs_console.events(actor,action,target,details) values(actor_id,'STUDENT_SYNC_REQUEST',target_id,jsonb_build_object('reason',reason));
   return 'true'::jsonb;
 elsif op='integrity' then
   return cs_console.integrity_report()||jsonb_build_object('cleanup',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select batch,min(removed_at) at_time,count(*) rows from cs_console.activity_quarantine group by batch order by 2 desc limit 10)t));
 elsif op='quarantineActivity' then
   reason:=trim(args->>'reason');expected:=(args->>'expected')::int;
   if coalesce(length(reason),0) not between 5 and 200 or coalesce(expected,0) not between 1 and 500 or args->>'confirm' is distinct from 'QUARANTINE' then raise invalid_parameter_value;end if;
   -- Maintenance + short lock and exact recheck; no cascade operations on Auth/profile tables.
   if not (select maintenance from cs_console.site_controls) then raise invalid_parameter_value;end if;
   perform set_config('lock_timeout','3s',true);
   lock table public.daily_activity in share row exclusive mode;
   select count(*) into qty from public.daily_activity d where not exists(select from auth.users a where a.id=d.user_id);
   if qty<>expected then raise exception 'Scan changed' using errcode='40001';end if;
   batch_id:=gen_random_uuid();
   with removed as (delete from public.daily_activity d where not exists(select from auth.users a where a.id=d.user_id) returning d.*)
   insert into cs_console.activity_quarantine(batch,uid,actor,row_data) select batch_id,r.user_id,actor_id,to_jsonb(r) from removed r;
   get diagnostics qty=row_count;
   insert into cs_console.events(actor,action,details) values(actor_id,'INTEGRITY_QUARANTINE',jsonb_build_object('batch',batch_id,'count',qty,'reason',reason));
   return jsonb_build_object('batch',batch_id,'count',qty);
 elsif op='backupHistory' then
   return (select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select * from cs_console.recovery_records order by created_at desc,id limit 30)t);
 elsif op='snapshot' then
   -- Not a database backup: no PII, Auth, OAuth secrets, or raw data.
   result:=jsonb_build_object('format','codesync-operational-snapshot-v1','createdAt',now(),'settings',public.cs_site_controls(),
     'counts',jsonb_build_object('students',(select count(*) from cs_console.students),'suspended',(select count(*) from cs_console.student_restrictions),'platformAccounts',(select count(*) from public.platform_accounts),'activityRows',(select count(*) from public.daily_activity)),
     'integrityCounts',(select jsonb_agg(x-'examples') from jsonb_array_elements(cs_console.integrity_report()->'issues') x));
   insert into cs_console.recovery_records(actor,kind,label,note) values(actor_id,'operational_snapshot','Operational snapshot','Generated metadata export; not a database backup');
   insert into cs_console.events(actor,action) values(actor_id,'OPERATIONAL_SNAPSHOT');
   return result;
 elsif op='writeRecovery' then
   if args->>'kind' not in ('external_backup','restore_drill') or coalesce(length(trim(args->>'label')),0) not between 3 and 120 or coalesce(length(trim(args->>'note')),0) not between 5 and 240 or (args->>'digest' is not null and args->>'digest' !~ '^[a-f0-9]{64}$') then raise invalid_parameter_value;end if;
   insert into cs_console.recovery_records(actor,kind,label,digest,note) values(actor_id,args->>'kind',trim(args->>'label'),args->>'digest',trim(args->>'note'));
   insert into cs_console.events(actor,action,details) values(actor_id,'RECOVERY_RECORD',jsonb_build_object('kind',args->>'kind','label',args->>'label'));
   return 'true'::jsonb;
 elsif op='accountSettings' then
   return jsonb_build_object('email',(select email from auth.users where id=actor_id),'role',lvl,'displayName',(select display_name from cs_console.staff_profiles where uid=actor_id),
     'sessions',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select s.id, s.id=sid as "current", s.aal::text as aal,s.not_after from auth.sessions s where s.user_id=actor_id and (s.not_after is null or s.not_after>now()) and not exists(select from cs_console.revoked_sessions r where r.sid=s.id) order by (s.id=sid) desc,s.id limit 50)t),
     'activity',(select coalesce(jsonb_agg(to_jsonb(t)),'[]') from (select action,at_time from cs_console.events where actor=actor_id order by seq desc limit 10)t));
 elsif op='saveAdminName' then
   if coalesce(length(trim(args->>'name')),0) not between 2 and 45 then raise invalid_parameter_value;end if;
   insert into cs_console.staff_profiles(uid,display_name) values(actor_id,trim(args->>'name')) on conflict(uid) do update set display_name=excluded.display_name;
   insert into cs_console.events(actor,action) values(actor_id,'ADMIN_PROFILE_UPDATED');
   return 'true'::jsonb;
 elsif op='revokeOwnSessions' then
   insert into cs_console.revoked_sessions(sid,uid) select s.id,actor_id from auth.sessions s where s.user_id=actor_id and s.id<>sid on conflict do nothing;
   get diagnostics qty=row_count;
   insert into cs_console.events(actor,action,details) values(actor_id,'ADMIN_OTHER_SESSIONS_REVOKED',jsonb_build_object('count',qty));
   return jsonb_build_object('count',qty);
 elsif op in ('passwordAuthorize','mfaAuthorize') then
   insert into cs_console.events(actor,action) values(actor_id,case when op='passwordAuthorize' then 'PASSWORD_CHANGE_AUTHORIZED' else 'MFA_ENROLLMENT_AUTHORIZED' end);return 'true'::jsonb;
 elsif op='me' then
   result:=public.cs_console_v6(actor_id,sid,op,args);
   return result||jsonb_build_object('displayName',(select display_name from cs_console.staff_profiles where uid=actor_id));
 elsif op='access' then
   lock table cs_console.members in share row exclusive mode;
   if exists(select from cs_console.student_restrictions where uid=(args->>'uid')::uuid) then raise insufficient_privilege;end if;
 end if;
 return public.cs_console_v6(actor_id,sid,op,args);
end $$;
revoke all on function public.cs_console_v7(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_v7(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
