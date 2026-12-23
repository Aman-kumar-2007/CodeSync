-- V8.4: authoritative self-role lookup; no role grants or data deletion.
begin;
create or replace function public.cs_my_login_role()
returns text language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select case
   when not exists (
     select 1 from auth.users u join auth.sessions s on s.user_id=u.id
     where u.id=auth.uid() and u.deleted_at is null
       and s.id::text=(auth.jwt()->>'session_id')
       and (s.not_after is null or s.not_after>now())
       and not exists(select 1 from cs_console.revoked_sessions r where r.sid=s.id)
   ) then 'invalid'
   when exists(select 1 from cs_console.members m where m.uid=auth.uid() and m.enabled and m.access_level in ('SUPER_ADMIN','ADMIN','MODERATOR')) then 'admin'
   when exists(select 1 from cs_console.members m where m.uid=auth.uid()) then 'disabled'
   when exists(select 1 from cs_console.student_restrictions r where r.uid=auth.uid()) then 'suspended'
   else 'student'
 end
$$;
revoke all on function public.cs_my_login_role() from public,anon,authenticated,service_role;
grant execute on function public.cs_my_login_role() to authenticated;
-- Staff accounts cannot fall back to student APIs/onboarding (even disabled).
create or replace function public.cs_student_allowed(p_uid uuid)
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select exists(select 1 from auth.users where id=p_uid and deleted_at is null)
 and not exists(select 1 from cs_console.members where uid=p_uid)
 and not exists(select 1 from cs_console.student_restrictions where uid=p_uid)
$$;
revoke all on function public.cs_student_allowed(uuid) from public,anon,authenticated,service_role;
grant execute on function public.cs_student_allowed(uuid) to service_role;
create or replace function public.cs_my_student_access()
returns boolean language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select public.cs_my_login_role()='student'
$$;
revoke all on function public.cs_my_student_access() from public,anon,authenticated,service_role;
grant execute on function public.cs_my_student_access() to authenticated;
notify pgrst,'reload schema';
commit;
