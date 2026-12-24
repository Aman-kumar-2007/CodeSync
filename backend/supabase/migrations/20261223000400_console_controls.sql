begin;
-- Requires Admin V5 and the existing guarded sync functions. All defaults preserve existing service.
do $$ begin
 if to_regprocedure('public.cs_begin_user_sync(uuid,uuid,boolean)') is null or to_regprocedure('public.cs_manual_sync_status(uuid)') is null then
  raise exception 'Existing CodeSync guarded sync functions missing; stop and verify schema before applying this migration';
 end if;
end $$;
create table if not exists cs_console.site_controls (
 singleton boolean primary key default true check(singleton),
 revision bigint not null default 0,
 maintenance boolean not null default false,
 message text not null default 'CodeSync is temporarily under maintenance. Please check back soon.' check(length(message) between 5 and 240),
 registration boolean not null default true,
 smart_revision boolean not null default true,
 achievements boolean not null default true,
 leaderboard boolean not null default true,
 public_profiles boolean not null default true,
 notifications boolean not null default true,
 rewind boolean not null default true,
 leetcode boolean not null default true,
 codeforces boolean not null default true,
 github boolean not null default true,
 gfg boolean not null default true,
 auto_sync boolean not null default true,
 sync_hours int not null default 6 check(sync_hours in (6,8,12,24)),
 manual_daily int not null default 48 check(manual_daily in (2,4,8,12,24,48)),
 cache_seconds int not null default 30 check(cache_seconds in (15,30,60,120)),
 run_retention int not null default 30 check(run_retention in (7,30,90))
);
insert into cs_console.site_controls default values on conflict do nothing;
create table if not exists cs_console.revoked_sessions (
 sid uuid primary key, uid uuid not null, at_time timestamptz not null default now()
);
create table if not exists cs_console.sync_daily (
 uid uuid not null references public.users(id) on delete cascade, day date not null, used int not null default 0 check(used>=0), primary key(uid,day)
);
create table if not exists cs_console.sync_schedule (
 singleton boolean primary key default true check(singleton), next_at timestamptz not null default (now()+interval '6 hours')
);
insert into cs_console.sync_schedule default values on conflict do nothing;
create table if not exists cs_console.sync_runs (
 id uuid primary key default gen_random_uuid(), started timestamptz not null default now(),
 finished timestamptz, status text not null default 'Running' check(status in ('Running','Completed','Failed','Interrupted')),
 successful int, partial int, failed int, skipped int
);
alter table cs_console.site_controls enable row level security;
alter table cs_console.revoked_sessions enable row level security;
alter table cs_console.sync_daily enable row level security;
alter table cs_console.sync_schedule enable row level security;
alter table cs_console.sync_runs enable row level security;
revoke all on cs_console.site_controls,cs_console.revoked_sessions,cs_console.sync_daily,cs_console.sync_schedule,cs_console.sync_runs from public,anon,authenticated,service_role;

-- Only public feature status/settings are returned. No secrets, sessions or private data.
create or replace function public.cs_site_controls() returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select (to_jsonb(c)-'singleton')||jsonb_build_object('feedback',p.feedback) from cs_console.site_controls c cross join cs_console.preferences p where c.singleton
$$;
revoke all on function public.cs_site_controls() from public,anon,authenticated,service_role;
grant execute on function public.cs_site_controls() to anon,authenticated,service_role;

create or replace function public.cs_feedback(category text, message text) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare student uuid:=auth.uid();
begin
 if not exists(select from cs_console.students where id=student) or (select maintenance from cs_console.site_controls) or not (select feedback from cs_console.preferences) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(student::text,5));
 if (select count(*) from cs_console.tickets where uid=student and created>now()-interval '1 hour')>=3 then raise exception 'Hourly limit' using errcode='P0001';end if;
 insert into cs_console.tickets(uid,kind,body) values(student,category,trim(message));
end $$;
revoke all on function public.cs_feedback(text,text) from public,anon;
grant execute on function public.cs_feedback(text,text) to authenticated;

-- Additional restrictive policies on existing RLS-enabled student tables used by the browser.
-- These never grant access and never change existing owner policies. Service-role jobs bypass RLS.
do $$
declare t text;
begin
 foreach t in array array['users','student_profiles','platform_accounts','platform_stats','student_analytics','daily_activity','rating_history','problem_activity','github_repositories','social_accounts','user_preferences','notification_recipients','notifications','contest_participation'] loop
  if exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then
   execute format('drop policy if exists cs_maintenance_gate on public.%I',t);
   execute format('create policy cs_maintenance_gate on public.%I as restrictive for all to anon,authenticated using (not (select (public.cs_site_controls()->>''maintenance'')::boolean)) with check (not (select (public.cs_site_controls()->>''maintenance'')::boolean))',t);
  end if;
 end loop;
end $$;
-- This RPC is used by the Express backend and merit function, never by the supplied browser code.
revoke execute on function public.cs_leaderboard_v3() from public,anon,authenticated;
grant execute on function public.cs_leaderboard_v3() to service_role;
-- Covers both email signup and first-time OAuth. Existing auth users may still authenticate.
create or replace function cs_console.check_registration() returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if not (select registration from cs_console.site_controls where singleton) then
  raise exception 'New CodeSync registrations are temporarily paused.' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function cs_console.check_registration() from public,anon,authenticated,service_role;
drop trigger if exists cs_console_registration on auth.users;
create trigger cs_console_registration before insert on auth.users for each row execute function cs_console.check_registration();

-- Keep the original distributed lease and 2/hour quota. Additional quota counts accepted manual starts in an IST calendar day.
create or replace function public.cs_site_sync_status(p_user uuid) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare q jsonb; lim int; used_count int; today date:=(now() at time zone 'Asia/Kolkata')::date; wait_s int;
begin
 select manual_daily into lim from cs_console.site_controls;
 select coalesce((select used from cs_console.sync_daily where uid=p_user and day=today),0) into used_count;
 q:=to_jsonb(public.cs_manual_sync_status(p_user));
 wait_s:=greatest(1,ceil(extract(epoch from ((today+1)::timestamp at time zone 'Asia/Kolkata')-now()))::int);
 q:=q||jsonb_build_object('dailyLimit',lim,'dailyRemaining',greatest(0,lim-used_count));
 if used_count>=lim then q:=q||jsonb_build_object('remaining',0,'retryAfterSeconds',wait_s,'nextSlotInSeconds',wait_s); end if;
 return q;
end $$;
create or replace function public.cs_site_begin_user_sync(p_user uuid,p_lease uuid,p_initial boolean) returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare q jsonb; today date:=(now() at time zone 'Asia/Kolkata')::date; c cs_console.site_controls%rowtype;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,61223));
 select * into c from cs_console.site_controls;
 if c.maintenance then return public.cs_site_sync_status(p_user)||jsonb_build_object('accepted',false,'reason','maintenance');end if;
 if not p_initial then
  delete from cs_console.sync_daily where uid=p_user and day<today-1;
  q:=public.cs_site_sync_status(p_user);
  if (q->>'dailyRemaining')::int=0 then return q||jsonb_build_object('accepted',false,'reason','daily_limit');end if;
 end if;
 q:=to_jsonb(public.cs_begin_user_sync(p_user,p_lease,p_initial));
 if not p_initial and (q->>'accepted')::boolean then
  insert into cs_console.sync_daily(uid,day,used) values(p_user,today,1)
  on conflict(uid,day) do update set used=cs_console.sync_daily.used+1;
 end if;
 return q|| (public.cs_site_sync_status(p_user)-'accepted'-'reason');
end $$;
revoke all on function public.cs_site_sync_status(uuid),public.cs_site_begin_user_sync(uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.cs_site_sync_status(uuid),public.cs_site_begin_user_sync(uuid,uuid,boolean) to service_role;

-- Shared scheduler claim across backend instances. Retention applies only to job history, never audit logs.
create or replace function public.cs_claim_platform_run() returns uuid language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare c cs_console.site_controls%rowtype; run_id uuid;
begin
 select * into c from cs_console.site_controls;
 if c.maintenance or not c.auto_sync or not(c.leetcode or c.codeforces or c.github or c.gfg) then return null;end if;
 update cs_console.sync_schedule set next_at=now()+make_interval(hours=>c.sync_hours) where singleton and next_at<=now();
 if not found then return null;end if;
 update cs_console.sync_runs set status='Interrupted',finished=now() where status='Running' and started<now()-interval '6 hours';
 delete from cs_console.sync_runs where finished<now()-make_interval(days=>c.run_retention);
 delete from cs_console.sync_daily where day < (now() at time zone 'Asia/Kolkata')::date-1;
 delete from cs_console.revoked_sessions r where not exists(select from auth.sessions s where s.id=r.sid);
 insert into cs_console.sync_runs default values returning id into run_id;
 return run_id;
end $$;
create or replace function public.cs_finish_platform_run(p_id uuid,p_status text,p_successful int,p_partial int,p_failed int,p_skipped int) returns void language sql security definer set search_path=pg_catalog,pg_temp as $$
 update cs_console.sync_runs set status=p_status,finished=now(),successful=p_successful,partial=p_partial,failed=p_failed,skipped=p_skipped where id=p_id and status='Running'
$$;
revoke all on function public.cs_claim_platform_run(),public.cs_finish_platform_run(uuid,text,int,int,int,int) from public,anon,authenticated,service_role;
grant execute on function public.cs_claim_platform_run(),public.cs_finish_platform_run(uuid,text,int,int,int,int) to service_role;

-- Single API dispatcher: every console request checks the same membership and session revocation.
create or replace function public.cs_console_v6(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare lvl text; c cs_console.site_controls%rowtype; previous jsonb; result jsonb; target_id uuid; qty int; k text;
begin
 if op in ('access','revokeSessions') then lock table cs_console.members in share row exclusive mode;end if;
 select m.access_level into lvl from cs_console.members m join auth.sessions s on s.user_id=m.uid and s.id=sid
 join auth.users u on u.id=m.uid and u.deleted_at is null
 where m.uid=actor_id and m.enabled and (s.not_after is null or s.not_after>now())
 and (op='check' or s.aal::text='aal2') and not exists(select from cs_console.revoked_sessions r where r.sid=s.id);
 if lvl is null then raise insufficient_privilege; end if;
 if op in ('siteSettings','saveSite','staff','stafflookup','access','revokeSessions','settings','configure') and lvl<>'SUPER_ADMIN' then raise insufficient_privilege;end if;
 if op='siteSettings' then
  return (select (to_jsonb(cfg)-'singleton')||jsonb_build_object('feedback',p.feedback,'awards',p.awards,'hours',p.hours,'nextSync',(select next_at from cs_console.sync_schedule)) from cs_console.site_controls cfg cross join cs_console.preferences p);
 elsif op='saveSite' then
  select * into c from cs_console.site_controls for update;
  if (args->>'revision')::bigint is distinct from c.revision then raise exception 'Settings changed' using errcode='40001';end if;
  if coalesce(length(trim(args->>'reason')),0) not between 5 and 180 then raise invalid_parameter_value;end if;
  previous:=(to_jsonb(c)-'singleton')||(select to_jsonb(p)-'singleton' from cs_console.preferences p);
  for k in select unnest(array['maintenance','registration','smart_revision','achievements','leaderboard','public_profiles','notifications','rewind','leetcode','codeforces','github','gfg','auto_sync','feedback','awards']) loop
   if jsonb_typeof(args->k) is distinct from 'boolean' then raise invalid_parameter_value;end if;
  end loop;
  update cs_console.site_controls set
  revision=c.revision+1,maintenance=(args->>'maintenance')::boolean,message=trim(args->>'message'),registration=(args->>'registration')::boolean,
  smart_revision=(args->>'smart_revision')::boolean,achievements=(args->>'achievements')::boolean,leaderboard=(args->>'leaderboard')::boolean,
  public_profiles=(args->>'public_profiles')::boolean,notifications=(args->>'notifications')::boolean,rewind=(args->>'rewind')::boolean,
  leetcode=(args->>'leetcode')::boolean,codeforces=(args->>'codeforces')::boolean,github=(args->>'github')::boolean,gfg=(args->>'gfg')::boolean,
  auto_sync=(args->>'auto_sync')::boolean,sync_hours=(args->>'sync_hours')::int,manual_daily=(args->>'manual_daily')::int,cache_seconds=(args->>'cache_seconds')::int,run_retention=(args->>'run_retention')::int
  WHERE singleton = true;;
update cs_console.preferences set
feedback=(args->>'feedback')::boolean,
awards=(args->>'awards')::boolean,
hours=(args->>'hours')::int
WHERE singleton = true;
  if c.sync_hours<>(args->>'sync_hours')::int or c.auto_sync<>(args->>'auto_sync')::boolean then
   update cs_console.sync_schedule
set next_at=now()+make_interval(hours=>(args->>'sync_hours')::int)
WHERE singleton = true;
  end if;
  insert into cs_console.events(actor,action,details) values(actor_id,'SITE_SETTINGS',jsonb_build_object('before',previous,'after',args-'reason','reason',args->>'reason'));
  return 'true'::jsonb;
 elsif op='staff' then
  return (select coalesce(jsonb_agg(t),'[]') from (select m.uid,m.access_level,m.enabled,u.email,
   (select count(*) from auth.sessions s where s.user_id=m.uid and (s.not_after is null or s.not_after>now()) and s.aal::text='aal2' and not exists(select from cs_console.revoked_sessions r where r.sid=s.id)) sessions
   from cs_console.members m join auth.users u on u.id=m.uid and u.deleted_at is null order by m.access_level,m.uid) t);
 elsif op='stafflookup' then
  return (select coalesce(jsonb_agg(t),'[]') from (select u.id,u.email,m.access_level,m.enabled from auth.users u left join cs_console.members m on m.uid=u.id where u.deleted_at is null and u.email_confirmed_at is not null and lower(u.email)=lower(trim(args->>'email')) limit 1)t);
 elsif op in ('access','revokeSessions') then
  target_id:=(args->>'uid')::uuid;
  if target_id=actor_id or exists(select from cs_console.members m where m.uid=target_id and m.access_level='SUPER_ADMIN') then raise insufficient_privilege;end if;
  if coalesce(length(trim(args->>'reason')),0) not between 5 and 200 then raise invalid_parameter_value;end if;
  if op='access' then result:=public.cs_console_v1(actor_id,sid,op,args);
  elsif not exists(select from cs_console.members where uid=target_id) then raise invalid_parameter_value;end if;
  insert into cs_console.revoked_sessions(sid,uid) select s.id,target_id from auth.sessions s where s.user_id=target_id on conflict do nothing;
  get diagnostics qty=row_count;
  insert into cs_console.events(actor,action,target,details) values(actor_id,'REVOKE_CONSOLE_SESSIONS',target_id,jsonb_build_object('count',qty,'reason',args->>'reason'));
  return 'true'::jsonb;
 elsif op='notify' and not (select notifications from cs_console.site_controls) then raise insufficient_privilege;
 elsif op='configure' then
  result:=public.cs_console_v5(actor_id,sid,op,args);
  update cs_console.site_controls
set revision=revision+1
WHERE singleton = true;
  return result;
 elsif op='health' then
  result:=public.cs_console_v5(actor_id,sid,op,args);
  return result||jsonb_build_object('nextSync',(select next_at from cs_console.sync_schedule),'autoSync',(select auto_sync from cs_console.site_controls),
   'runs',(select coalesce(jsonb_agg(t),'[]') from (select * from cs_console.sync_runs order by started desc limit 12)t));
 elsif op='security' then
  result:=public.cs_console_v5(actor_id,sid,op,args);
  return result||jsonb_build_object('changes',(select coalesce(jsonb_agg(t),'[]') from (select action,at_time,actor,target from cs_console.events where action in ('SITE_SETTINGS','REVOKE_CONSOLE_SESSIONS','CHANGE_ACCESS','CONFIGURE','REVOKE','CREATEBADGE','GRANT') order by seq desc limit 12)t));
 elsif op in ('platforms','sync','badges','holders','rewind','tickets','settings','security','configure','createbadge','grant','revoke','triage') then
  return public.cs_console_v5(actor_id,sid,op,args);
 elsif op in ('notify','publish','withdraw','review','leaderboard','preview','notifications','announcements','talent') then
  return public.cs_console_v4(actor_id,sid,op,args);
 end if;
 return public.cs_console_v1(actor_id,sid,op,args);
end $$;
revoke all on function public.cs_console_v6(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_v6(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
