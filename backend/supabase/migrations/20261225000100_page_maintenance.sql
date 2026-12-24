begin;
-- Independent page switches; no student tables or existing feature settings are changed.
create table if not exists cs_console.page_maintenance (
 page text primary key check(page in ('dashboard','analytics','profile','leaderboard','contests','revision','roadmap','sheets','syncmate','notifications','settings','public_profile')),
 enabled boolean not null default false,
 message text not null default '' check(length(message)<=500),
 eta timestamptz,
 revision bigint not null default 0 check(revision>=0)
);
insert into cs_console.page_maintenance(page) values
 ('dashboard'),('analytics'),('profile'),('leaderboard'),('contests'),('revision'),('roadmap'),('sheets'),('syncmate'),('notifications'),('settings'),('public_profile')
 on conflict do nothing;
alter table cs_console.page_maintenance enable row level security;
revoke all on cs_console.page_maintenance from public,anon,authenticated,service_role;

-- Keep the existing public status contract; only publish student-facing fields.
create or replace function public.cs_site_controls() returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select (to_jsonb(c)-'singleton')||jsonb_build_object('feedback',p.feedback,'pageMaintenance',
   (select coalesce(jsonb_object_agg(m.page,jsonb_build_object('enabled',m.enabled,'message',case when m.enabled then m.message else '' end,'eta',case when m.enabled then m.eta else null end)),'{}'::jsonb) from cs_console.page_maintenance m))
 from cs_console.site_controls c cross join cs_console.preferences p where c.singleton
$$;
revoke all on function public.cs_site_controls() from public,anon,authenticated,service_role;
grant execute on function public.cs_site_controls() to anon,authenticated,service_role;

create or replace function public.cs_console_page_maintenance(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare old_row cs_console.page_maintenance%rowtype; new_row cs_console.page_maintenance%rowtype; recovery timestamptz;
begin
 if not exists(select from cs_console.members m join auth.sessions s on s.user_id=m.uid and s.id=cs_console_page_maintenance.sid
 join auth.users u on u.id=m.uid and u.deleted_at is null where m.uid=actor_id and m.enabled and m.access_level='SUPER_ADMIN'
 and s.aal::text='aal2' and (s.not_after is null or s.not_after>now()) and not exists(select from cs_console.revoked_sessions r where r.sid=s.id)) then raise insufficient_privilege;end if;
 if op is null or op not in ('pageMaintenance','savePageMaintenance') or jsonb_typeof(args) is distinct from 'object' then raise invalid_parameter_value;end if;
 if op='pageMaintenance' then
   if args <> '{}'::jsonb then raise invalid_parameter_value;end if;
 else
   if (select count(*) from jsonb_object_keys(args))<>6 or not (args ?& array['page','enabled','message','eta','revision','reason'])
   or jsonb_typeof(args->'page') is distinct from 'string'
   or jsonb_typeof(args->'enabled') is distinct from 'boolean'
   or jsonb_typeof(args->'message') is distinct from 'string' or length(args->>'message')>500
   or jsonb_typeof(args->'reason') is distinct from 'string' or length(trim(args->>'reason')) not between 5 and 180
   or jsonb_typeof(args->'revision') is distinct from 'number' or (args->>'revision') !~ '^[0-9]{1,16}$'
   or jsonb_typeof(args->'eta') not in ('null','string') then raise invalid_parameter_value;end if;
   if jsonb_typeof(args->'eta')='string' then
     if (args->>'eta') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$' then raise invalid_parameter_value;end if;
     recovery:=(args->>'eta')::timestamptz;
     if recovery<'2000-01-01'::timestamptz or recovery>'2100-01-01'::timestamptz then raise invalid_parameter_value;end if;
   end if;
   select * into old_row from cs_console.page_maintenance where page=args->>'page' for update;
   if not found then raise invalid_parameter_value;end if;
   if old_row.revision is distinct from (args->>'revision')::bigint then raise exception 'Page settings changed' using errcode='40001';end if;
   update cs_console.page_maintenance set enabled=(args->>'enabled')::boolean,message=trim(args->>'message'),eta=recovery,revision=old_row.revision+1 where page=old_row.page returning * into new_row;
   insert into cs_console.events(actor,action,details) values(actor_id,'PAGE_MAINTENANCE',jsonb_build_object('page',old_row.page,'before',to_jsonb(old_row),'after',to_jsonb(new_row),'reason',trim(args->>'reason')));
 end if;
 return jsonb_build_object('pages',(select jsonb_agg(to_jsonb(m) order by m.page) from cs_console.page_maintenance m));
end $$;
revoke all on function public.cs_console_page_maintenance(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_page_maintenance(uuid,uuid,text,jsonb) to service_role;

-- Feedback is the only page-exclusive student RPC called directly by the browser.
-- Preserve its existing membership/global controls and quota.
create or replace function public.cs_feedback(category text, message text) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare student uuid:=auth.uid();
begin
 if not public.cs_student_allowed(student) or not exists(select from cs_console.students where id=student) or (select maintenance from cs_console.site_controls) or not (select feedback from cs_console.preferences) or (select enabled from cs_console.page_maintenance where page='settings') then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(student::text,5));
 if (select count(*) from cs_console.tickets where uid=student and created>now()-interval '1 hour')>=3 then raise exception 'Hourly limit' using errcode='P0001';end if;
 insert into cs_console.tickets(uid,kind,body) values(student,category,trim(message));
end $$;
revoke all on function public.cs_feedback(text,text) from public,anon;
grant execute on function public.cs_feedback(text,text) to authenticated;
-- The legacy revision workspace has backend-only RPCs whose definitions are not
-- included in the old schema export. If present, keep them service-only so the
-- student cannot invoke them directly instead of the guarded Express routes.
do $$
declare f regprocedure; t text; key text;
begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
          where n.nspname='public' and p.proname in ('sr_apply','sr_snapshot','sr_claim') and p.prokind='f'
 loop
   execute format('revoke execute on function %s from public,anon,authenticated',f);
   execute format('grant execute on function %s to service_role',f);
 end loop;
 -- Add restrictive access only to existing RLS-enabled exclusive tables.
 -- Existing policies are untouched; privileged background jobs retain their access.
 foreach t in array array['sr_questions','sr_history','sr_settings','sr_google','sr_oauth','sr_events','sr_notices','notification_recipients','notifications'] loop
   if exists(select from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity) then
     key:=case when t in ('notification_recipients','notifications') then 'notifications' else 'revision' end;
     execute format('drop policy if exists cs_page_maintenance_gate on public.%I',t);
     execute format('create policy cs_page_maintenance_gate on public.%I as restrictive for all to anon,authenticated using (not coalesce((select (public.cs_site_controls()->''pageMaintenance''->%L->>''enabled'')::boolean),false)) with check (not coalesce((select (public.cs_site_controls()->''pageMaintenance''->%L->>''enabled'')::boolean),false))',t,key,key);
   end if;
 end loop;
end $$;
commit;
