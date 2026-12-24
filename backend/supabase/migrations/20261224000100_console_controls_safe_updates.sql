-- CodeSync V8.6.1: targeted safe-update fix for cs_console_v6.
-- Applies only to the uploaded V6 dispatcher; V7/V8.6 remain unchanged.
-- Does not change settings values, tables, RLS, existing records or safe-update protection.
begin;

-- Refuse to overwrite a different installed implementation. Both the original
-- and the already-patched function are accepted, so rerunning is safe.
do $guard$
declare
  installed_body text;
begin
  select p.prosrc into installed_body
  from pg_catalog.pg_proc p
  where p.oid = pg_catalog.to_regprocedure('public.cs_console_v6(uuid,uuid,text,jsonb)');
  if installed_body is null or pg_catalog.md5(pg_catalog.replace(installed_body, chr(13), '')) not in (
    '9e45cc84bd05b6fe1e4af49d3e955d4d',  -- uploaded V6
    'ff7c75966655cb7e466525bc832b40dc'   -- V8.6.1
  ) then
    raise exception 'Installed cs_console_v6 differs from the expected V6 or V8.6.1 definition. Stop and review before applying.';
  end if;
end $guard$;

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
  where singleton = true;
  update cs_console.preferences set feedback=(args->>'feedback')::boolean,awards=(args->>'awards')::boolean,hours=(args->>'hours')::int
  where singleton = true;
  if c.sync_hours<>(args->>'sync_hours')::int or c.auto_sync<>(args->>'auto_sync')::boolean then
   update cs_console.sync_schedule set next_at=now()+make_interval(hours=>(args->>'sync_hours')::int)
   where singleton = true;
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
  update cs_console.site_controls set revision=revision+1
  where singleton = true;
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
