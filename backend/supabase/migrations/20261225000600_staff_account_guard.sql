-- Staff grants must never convert an established student identity.
-- Auth creates an empty public.users row for every new identity, including
-- prospective staff. Only that unused identity is eligible for provisioning.
begin;

create or replace function cs_console.is_student_identity(p_uid uuid)
returns boolean language sql volatile security definer set search_path=pg_catalog,pg_temp as $$
 select exists(select from public.users u where u.id=p_uid
   and (u.profile_setup_completed or nullif(btrim(u.username),'') is not null))
  or exists(select from public.student_profiles where user_id=p_uid)
  or exists(select from public.platform_accounts where user_id=p_uid)
  or exists(select from public.daily_activity where user_id=p_uid)
  or exists(select from public.contest_participation where user_id=p_uid)
  or exists(select from cs_console.student_restrictions where uid=p_uid)
$$;
revoke all on function cs_console.is_student_identity(uuid) from public,anon,authenticated,service_role;

-- Central membership guard also covers legacy service-role dispatchers.
-- Lock the identity row used by academic onboarding before checking evidence.
-- Existing memberships (including Super Admin) are not modified by migration;
-- disabling an existing membership remains possible.
create or replace function cs_console.guard_staff_identity()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if not new.enabled then return new; end if;
 if tg_op='UPDATE' then
   -- Preserve the protected pre-existing Super Admin, including recovery.
   if new.uid=old.uid and old.access_level='SUPER_ADMIN' and new.access_level='SUPER_ADMIN' then return new;end if;
   if new.uid=old.uid and new.enabled=old.enabled and new.access_level=old.access_level then return new;end if;
 end if;
 perform 1 from public.users where id=new.uid for update;
 if cs_console.is_student_identity(new.uid) then
   raise exception using errcode='CS001',message='Student accounts cannot receive staff access.';
 end if;
 return new;
end $$;
revoke all on function cs_console.guard_staff_identity() from public,anon,authenticated,service_role;
drop trigger if exists cs_guard_staff_identity on cs_console.members;
create trigger cs_guard_staff_identity before insert or update of uid,enabled,access_level
on cs_console.members for each row execute function cs_console.guard_staff_identity();

-- Prevent a concurrent student onboarding/profile/platform insert from
-- creating student evidence after a staff grant has already won the row lock.
create or replace function cs_console.guard_student_identity()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare target uuid;
begin
 if tg_table_name='users' then
   target:=new.id;
   if not new.profile_setup_completed and nullif(btrim(new.username),'') is null then return new;end if;
   if tg_op='UPDATE' then
     if new.profile_setup_completed is not distinct from old.profile_setup_completed
       and new.username is not distinct from old.username then return new;end if;
   end if;
 else
   target:=new.user_id;
   if tg_op='UPDATE' then
     if new.user_id is not distinct from old.user_id then return new;end if;
   end if;
   perform 1 from public.users where id=target for update;
 end if;
 if exists(select from cs_console.members where uid=target) then
   raise insufficient_privilege using message='Staff accounts cannot create student identities.';
 end if;
 return new;
end $$;
revoke all on function cs_console.guard_student_identity() from public,anon,authenticated,service_role;
drop trigger if exists cs_guard_student_identity on public.users;
create trigger cs_guard_student_identity before insert or update of username,profile_setup_completed
on public.users for each row execute function cs_console.guard_student_identity();
drop trigger if exists cs_guard_student_identity on public.student_profiles;
create trigger cs_guard_student_identity before insert or update of user_id
on public.student_profiles for each row execute function cs_console.guard_student_identity();
drop trigger if exists cs_guard_student_identity on public.platform_accounts;
create trigger cs_guard_student_identity before insert or update of user_id
on public.platform_accounts for each row execute function cs_console.guard_student_identity();

-- Reuse the existing authorized staff dispatcher. Never expose a public
-- account-classification endpoint or allow clients to supply the classification.
create or replace function public.cs_console_staff_directory(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
 if op not in ('staff','stafflookup','access') or op is null then raise insufficient_privilege;end if;
 result:=public.cs_console_v7(actor_id,sid,op,args);
 if op='access' then return result; end if;
 return coalesce((select jsonb_agg(row_data||jsonb_build_object('student_account',
     cs_console.is_student_identity(coalesce(row_data->>'uid',row_data->>'id')::uuid)) order by ord)
   from jsonb_array_elements(result) with ordinality as rows(row_data,ord)),'[]'::jsonb);
end $$;
revoke all on function public.cs_console_staff_directory(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_staff_directory(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
