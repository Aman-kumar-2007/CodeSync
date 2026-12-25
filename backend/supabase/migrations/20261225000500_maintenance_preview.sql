begin;
-- Per-student, per-scope maintenance exceptions. No grant modifies student rights or feature switches.
create table if not exists cs_console.maintenance_preview (
 uid uuid not null references auth.users(id) on delete cascade,
 scope text not null check(scope in ('global','dashboard','analytics','profile','leaderboard','contests','revision','roadmap','sheets','syncmate','notifications','settings','public_profile')),
 expires_at timestamptz,
 granted_at timestamptz not null default now(),
 granted_by uuid not null,
 primary key(uid,scope)
);
alter table cs_console.maintenance_preview enable row level security;
revoke all on cs_console.maintenance_preview from public,anon,authenticated,service_role;
create index if not exists cs_maintenance_preview_expiry on cs_console.maintenance_preview(expires_at);
create or replace function cs_console.preview_has(p_uid uuid,p_scope text)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select public.cs_student_allowed(p_uid) and exists(select from public.users u where u.id=p_uid and u.profile_setup_completed)
 and exists(select from cs_console.maintenance_preview g where g.uid=p_uid and g.scope=p_scope and (g.expires_at is null or g.expires_at>now()))
$$;
revoke all on function cs_console.preview_has(uuid,text) from public,anon,authenticated,service_role;
create or replace function public.cs_my_preview_has(p_scope text)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select coalesce(public.cs_my_login_role()='student' and cs_console.preview_has(auth.uid(),p_scope),false)
$$;
revoke all on function public.cs_my_preview_has(text) from public,anon,authenticated,service_role;
grant execute on function public.cs_my_preview_has(text) to anon,authenticated;
-- Backend uses verified Supabase subject and session, never request-supplied identity or role.
create or replace function public.cs_preview_for_session(p_uid uuid,p_sid uuid)
returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object('scope',g.scope,'expires_at',g.expires_at) order by g.scope),'[]'::jsonb)
 from cs_console.maintenance_preview g where g.uid=p_uid and (g.expires_at is null or g.expires_at>now())
 and public.cs_student_allowed(p_uid) and exists(select from public.users u where u.id=p_uid and u.profile_setup_completed)
 and exists(select from auth.sessions s where s.id=p_sid and s.user_id=p_uid and (s.not_after is null or s.not_after>now())
 and not exists(select from cs_console.revoked_sessions r where r.sid=s.id))
$$;
revoke all on function public.cs_preview_for_session(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.cs_preview_for_session(uuid,uuid) to service_role;
-- Public status remains identity-free; only the current, live session receives its own grant list.
create or replace function public.cs_site_controls_for_me()
returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select public.cs_site_controls()||jsonb_build_object('previewUid',auth.uid(),'preview',case when auth.uid() is not null and public.cs_my_login_role()='student'
 then public.cs_preview_for_session(auth.uid(),(auth.jwt()->>'session_id')::uuid) else '[]'::jsonb end)
$$;
revoke all on function public.cs_site_controls_for_me() from public,anon,authenticated,service_role;
grant execute on function public.cs_site_controls_for_me() to anon,authenticated;

create or replace function public.cs_console_maintenance_preview(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare target_id uuid; scope_key text; duration text; expiry timestamptz; reason_text text; before_row jsonb; after_row jsonb; term text; page_no int; ids uuid[]; scopes text[];
begin
 if not exists(select from cs_console.members m join auth.sessions s on s.user_id=m.uid and s.id=cs_console_maintenance_preview.sid
 join auth.users u on u.id=m.uid and u.deleted_at is null where m.uid=actor_id and m.enabled and m.access_level='SUPER_ADMIN'
 and s.aal::text='aal2' and (s.not_after is null or s.not_after>now()) and not exists(select from cs_console.revoked_sessions r where r.sid=s.id)) then raise insufficient_privilege;end if;
 if jsonb_typeof(args) is distinct from 'object' then raise invalid_parameter_value;end if;
 if op='previewUsers' then
  if args-array['search']<>'{}'::jsonb or jsonb_typeof(args->'search') is distinct from 'string' or length(trim(args->>'search')) not between 2 and 80 then raise invalid_parameter_value;end if;
  term:=lower(trim(args->>'search'));
  return jsonb_build_object('students',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (
    select u.id,u.username,p.full_name as name,p.profile_image as avatar
    from cs_console.students u join public.users b on b.id=u.id and b.profile_setup_completed left join public.student_profiles p on p.user_id=u.id
    where public.cs_student_allowed(u.id) and (strpos(lower(coalesce(u.username,'')),term)>0 or strpos(lower(coalesce(p.full_name,'')),term)>0)
    order by lower(coalesce(p.full_name,u.username)),u.id limit 20)t));
 elsif op='previewAccess' then
  if args-array['page']<>'{}'::jsonb or jsonb_typeof(args->'page') is distinct from 'number' or (args->>'page') !~ '^[0-9]{1,5}$' then raise invalid_parameter_value;end if;
  page_no:=(args->>'page')::int;if page_no<1 then raise invalid_parameter_value;end if;
  return jsonb_build_object('total',(select count(*) from cs_console.maintenance_preview),
   'active',(select count(*) from cs_console.maintenance_preview g where (g.expires_at is null or g.expires_at>now()) and public.cs_student_allowed(g.uid) and exists(select from public.users b where b.id=g.uid and b.profile_setup_completed)),
   'grants',(select coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) from (select g.uid,g.scope,g.expires_at,g.granted_at,u.username,p.full_name as name,p.profile_image as avatar,
    case when g.expires_at is not null and g.expires_at<=now() then 'expired' when not public.cs_student_allowed(g.uid) or not coalesce(u.profile_setup_completed,false) then 'ineligible' else 'active' end as status
    from cs_console.maintenance_preview g left join public.users u on u.id=g.uid left join public.student_profiles p on p.user_id=g.uid
    order by g.granted_at desc,g.uid,g.scope limit 25 offset (page_no-1)*25)t));
 elsif op='grantPreviewAccess' then
  if args-array['ids','scopes','duration','reason']<>'{}'::jsonb or jsonb_typeof(args->'ids') is distinct from 'array' or jsonb_typeof(args->'scopes') is distinct from 'array'
   or jsonb_typeof(args->'duration') is distinct from 'string' or jsonb_typeof(args->'reason') is distinct from 'string'
   or length(trim(args->>'reason')) not between 5 and 180 then raise invalid_parameter_value;end if;
  if jsonb_array_length(args->'ids') not between 1 and 10 or jsonb_array_length(args->'scopes') not between 1 and 13 then raise invalid_parameter_value;end if;
  select array_agg(distinct v::uuid order by v::uuid) into ids from jsonb_array_elements_text(args->'ids') v;
  select array_agg(distinct v order by v) into scopes from jsonb_array_elements_text(args->'scopes') v;
  if cardinality(ids)<>jsonb_array_length(args->'ids') or cardinality(scopes)<>jsonb_array_length(args->'scopes') or array_position(ids,null) is not null or array_position(scopes,null) is not null
   or exists(select from unnest(scopes) s where s<>'global' and not exists(select from cs_console.page_maintenance p where p.page=s)) then raise invalid_parameter_value;end if;
  duration:=args->>'duration';reason_text:=trim(args->>'reason');
  if duration not in ('hour','day','week','manual') then raise invalid_parameter_value;end if;
  expiry:=case duration when 'hour' then now()+interval '1 hour' when 'day' then now()+interval '24 hours' when 'week' then now()+interval '7 days' else null end;
  -- Serialize identity changes/other grants. Never grant staff, suspended or unfinished accounts.
  lock table cs_console.members in share row exclusive mode;
  foreach target_id in array ids loop
   perform pg_advisory_xact_lock(hashtextextended(target_id::text,71));
   if not public.cs_student_allowed(target_id) or not exists(select from public.users where id=target_id and profile_setup_completed) then raise insufficient_privilege;end if;
   foreach scope_key in array scopes loop
    select to_jsonb(g) into before_row from cs_console.maintenance_preview g where uid=target_id and scope=scope_key;
    insert into cs_console.maintenance_preview(uid,scope,expires_at,granted_by) values(target_id,scope_key,expiry,actor_id)
    on conflict(uid,scope) do update set expires_at=excluded.expires_at,granted_at=now(),granted_by=excluded.granted_by;
    select to_jsonb(g) into after_row from cs_console.maintenance_preview g where uid=target_id and scope=scope_key;
    insert into cs_console.events(actor,action,target,details) values(actor_id,'MAINTENANCE_PREVIEW_GRANT',target_id,jsonb_build_object('scope',scope_key,'before',before_row,'after',after_row,'reason',reason_text));
   end loop;
  end loop;
  return jsonb_build_object('updated',cardinality(ids)*cardinality(scopes));
 elsif op='revokePreviewAccess' then
  if args-array['uid','scope','reason']<>'{}'::jsonb or jsonb_typeof(args->'uid') is distinct from 'string' or jsonb_typeof(args->'scope') is distinct from 'string' or jsonb_typeof(args->'reason') is distinct from 'string' or length(trim(args->>'reason')) not between 5 and 180 then raise invalid_parameter_value;end if;
  target_id:=(args->>'uid')::uuid;scope_key:=args->>'scope';reason_text:=trim(args->>'reason');
  perform pg_advisory_xact_lock(hashtextextended(target_id::text,71));
  delete from cs_console.maintenance_preview g where uid=target_id and scope=scope_key returning to_jsonb(g) into before_row;
  if before_row is null then raise invalid_parameter_value;end if;
  insert into cs_console.events(actor,action,target,details) values(actor_id,'MAINTENANCE_PREVIEW_REVOKE',target_id,jsonb_build_object('scope',scope_key,'before',before_row,'reason',reason_text));
  return jsonb_build_object('updated',1);
 else raise invalid_parameter_value;end if;
end $$;
revoke all on function public.cs_console_maintenance_preview(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_maintenance_preview(uuid,uuid,text,jsonb) to service_role;

-- Only replace our existing restrictive policies; owner/suspension RLS and all other policies stay intact.
do $$
declare t record; k text;
begin
 for t in select tablename from pg_policies where schemaname='public' and policyname='cs_maintenance_gate' loop
  execute format('alter policy cs_maintenance_gate on public.%I using (not (select (public.cs_site_controls()->>''maintenance'')::boolean) or (select public.cs_my_preview_has(''global''))) with check (not (select (public.cs_site_controls()->>''maintenance'')::boolean) or (select public.cs_my_preview_has(''global'')))',t.tablename);
 end loop;
 for t in select tablename from pg_policies where schemaname='public' and policyname='cs_page_maintenance_gate' loop
  if t.tablename not in ('sr_questions','sr_history','sr_settings','sr_google','sr_oauth','sr_events','sr_notices','notification_recipients','notifications') then raise exception 'Unexpected page maintenance policy on %',t.tablename;end if;
  k:=case when t.tablename in ('notification_recipients','notifications') then 'notifications' else 'revision' end;
  execute format('alter policy cs_page_maintenance_gate on public.%I using ((not (select (public.cs_site_controls()->>''maintenance'')::boolean) or (select public.cs_my_preview_has(''global''))) and (not coalesce((select (public.cs_site_controls()->''pageMaintenance''->%L->>''enabled'')::boolean),false) or (select public.cs_my_preview_has(%L)))) with check ((not (select (public.cs_site_controls()->>''maintenance'')::boolean) or (select public.cs_my_preview_has(''global''))) and (not coalesce((select (public.cs_site_controls()->''pageMaintenance''->%L->>''enabled'')::boolean),false) or (select public.cs_my_preview_has(%L))))',t.tablename,k,k,k,k);
 end loop;
end $$;

-- Patch only the exact current global guard on named interactive RPCs; preserve every other check, quota and grant.
-- If an installed function differs, stop the migration rather than silently weaken it.
do $$
declare r record; f regprocedure; def text; patched text;
begin
 for r in select * from (values
  ('cs_inbox(uuid,text,text,integer)','notifications and not maintenance','notifications and (not maintenance or cs_console.preview_has(p_uid,''global''))'),
  ('cs_roadmap_apply(uuid,text,jsonb)','smart_revision and not maintenance','smart_revision and (not maintenance or cs_console.preview_has(p_uid,''global''))'),
  ('cs_roadmap_ai(uuid,text,jsonb)','smart_revision and not maintenance','smart_revision and (not maintenance or cs_console.preview_has(p_uid,''global''))'),
  ('cs_mentor_student(uuid,text,jsonb)','singleton and not maintenance','singleton and (not maintenance or cs_console.preview_has(p_uid,''global''))'),
  ('cs_sheets_student(uuid,text,jsonb)','singleton and not maintenance and smart_revision','singleton and (not maintenance or cs_console.preview_has(p_uid,''global'')) and smart_revision'),
  ('cs_sheets_v2(uuid,text,jsonb)','singleton and not maintenance and smart_revision','singleton and (not maintenance or cs_console.preview_has(p_uid,''global'')) and smart_revision'),
  ('cs_complete_academic_setup(text,text,jsonb)','exists(select from cs_console.site_controls where singleton and maintenance)','exists(select from cs_console.site_controls where singleton and maintenance and not cs_console.preview_has(uid,''global''))')
) as v(signature,old_guard,new_guard) loop
  f:=to_regprocedure('public.'||r.signature);
  if f is null then raise exception 'Missing required CodeSync RPC: %',r.signature;end if;
  def:=pg_get_functiondef(f);
  if strpos(def,r.new_guard)>0 then continue;end if;
  if strpos(def,r.old_guard)=0 or (length(def)-length(replace(def,r.old_guard,'')))<>length(r.old_guard) then raise exception 'Unexpected maintenance guard in %',r.signature;end if;
  patched:=replace(def,r.old_guard,r.new_guard);
  execute patched;
 end loop;
end $$;
create or replace function public.cs_feedback(category text, message text) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare student uuid:=auth.uid();
begin
 if not public.cs_student_allowed(student) or not exists(select from cs_console.students where id=student) or ((select maintenance from cs_console.site_controls) and not public.cs_my_preview_has('global')) or not (select feedback from cs_console.preferences) or ((select enabled from cs_console.page_maintenance where page='settings') and not public.cs_my_preview_has('settings')) then raise insufficient_privilege; end if;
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
 and (not (select maintenance from cs_console.site_controls) or public.cs_my_preview_has('global'))
 and exists(select from cs_console.audience(b.audience,b.audience_key) a where a.uid=auth.uid())
 order by b.starts desc limit 10) t
$$;
revoke all on function public.cs_active_banners() from public,anon;
grant execute on function public.cs_active_banners() to authenticated;


notify pgrst,'reload schema';
commit;
