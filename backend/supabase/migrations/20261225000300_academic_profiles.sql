-- Academic profiles V1: nullable for existing accounts, required when completing the new setup.
begin;
alter table public.student_profiles
  add column if not exists college text,
  add column if not exists degree text,
  add column if not exists academic_year smallint,
  add column if not exists graduation_year smallint,
  add column if not exists bio text;
alter table public.student_profiles drop constraint if exists cs_academic_profile_valid;
alter table public.student_profiles add constraint cs_academic_profile_valid check (
  (academic_year is null)
  or (college is not null and length(btrim(college)) between 1 and 160
      and degree is not null and length(btrim(degree)) between 1 and 100
      and branch is not null and length(btrim(branch)) between 1 and 120
      and academic_year is not null and academic_year between 1 and 6
      and graduation_year is not null and graduation_year between 2000 and 2100)
);
alter table public.student_profiles drop constraint if exists cs_academic_bio_valid;
alter table public.student_profiles add constraint cs_academic_bio_valid check(bio is null or length(bio)<=300);

-- Keep a confirmed academic profile complete; legacy accounts may remain null until setup.
create or replace function public.cs_guard_academic_profile()
returns trigger language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if old.academic_year is not null and new.academic_year is null then
   raise invalid_parameter_value using message='Academic details cannot be cleared';
 end if;
 return new;
end $$;
drop trigger if exists cs_guard_academic_profile on public.student_profiles;
create trigger cs_guard_academic_profile before update of college,degree,branch,academic_year,graduation_year
on public.student_profiles for each row execute function public.cs_guard_academic_profile();
revoke all on function public.cs_guard_academic_profile() from public,anon,authenticated,service_role;

-- Enforce required details at the setup transition, including older browser clients.
create or replace function public.cs_require_academic_setup()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if new.profile_setup_completed and (tg_op='INSERT' or not old.profile_setup_completed) and not exists(
   select from public.student_profiles p where p.user_id=new.id and p.academic_year is not null
 ) then raise invalid_parameter_value using message='Complete academic details first'; end if;
 return new;
end $$;
drop trigger if exists cs_require_academic_setup on public.users;
create trigger cs_require_academic_setup before insert or update of profile_setup_completed on public.users
for each row execute function public.cs_require_academic_setup();
revoke all on function public.cs_require_academic_setup() from public,anon,authenticated,service_role;

-- Validate and save a whitelisted set of academic fields. Internal helper; no browser RPC grant.
create or replace function public.cs_write_academic_profile(p_uid uuid,p_name text,p_details jsonb)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare p public.student_profiles%rowtype;
  c text:=btrim(p_details->>'college'); d text:=btrim(p_details->>'degree');
  b text:=btrim(p_details->>'branch'); bio_text text:=nullif(btrim(p_details->>'bio'),'');
  ay int; gy int; cols text:='user_id,full_name,college,degree,branch,academic_year,graduation_year,bio';
  vals text:='$1,$2,$3,$4,$5,$6,$7,$8'; legacy text;
begin
 if p_uid is null or not public.cs_student_allowed(p_uid) then raise insufficient_privilege; end if;
 if jsonb_typeof(p_details) is distinct from 'object'
    or p_details - array['college','degree','branch','academicYear','graduationYear','bio'] <> '{}'::jsonb
    or jsonb_typeof(p_details->'college') is distinct from 'string'
    or jsonb_typeof(p_details->'degree') is distinct from 'string'
    or jsonb_typeof(p_details->'branch') is distinct from 'string'
    or jsonb_typeof(p_details->'academicYear') is distinct from 'number'
    or jsonb_typeof(p_details->'graduationYear') is distinct from 'number'
    or (p_details?'bio' and jsonb_typeof(p_details->'bio') not in ('string','null'))
    or coalesce(length(c),0) not between 1 and 160
    or coalesce(length(d),0) not between 1 and 100
    or coalesce(length(b),0) not between 1 and 120
    or coalesce(length(bio_text),0)>300
    or (p_details->>'academicYear') !~ '^[1-6]$'
    or (p_details->>'graduationYear') !~ '^[0-9]{4}$'
 then raise invalid_parameter_value using message='Invalid academic details'; end if;
 ay:=(p_details->>'academicYear')::int; gy:=(p_details->>'graduationYear')::int;
 if gy not between 2000 and 2100 or coalesce(length(btrim(p_name)),0) not between 1 and 120
 then raise invalid_parameter_value; end if;
 update public.student_profiles set full_name=btrim(p_name),college=c,degree=d,branch=b,academic_year=ay,graduation_year=gy,bio=bio_text,updated_at=now()
 where user_id=p_uid returning * into p;
 if not found then
   -- Support older required year/city/batch columns without fabricating details.
   for legacy in select attname from pg_catalog.pg_attribute
     where attrelid='public.student_profiles'::regclass and attnum>0 and not attisdropped
       and attname in ('year','city','batch') and attnotnull and not atthasdef
   loop
     cols:=cols||','||quote_ident(legacy);
     vals:=vals||case when legacy='year' then ',$6' else ','||quote_literal('') end;
   end loop;
   execute 'insert into public.student_profiles('||cols||') values('||vals||') returning *'
     into p using p_uid,btrim(p_name),c,d,b,ay,gy,bio_text;
 end if;
 return jsonb_build_object('userId',p_uid,'name',p.full_name,'college',p.college,'degree',p.degree,'branch',p.branch,
    'academicYear',p.academic_year,'graduationYear',p.graduation_year,'bio',p.bio);
end $$;
revoke all on function public.cs_write_academic_profile(uuid,text,jsonb) from public,anon,authenticated,service_role;

-- Self-only onboarding, role and live session checked inside the transaction.
-- Existing students adding academics never change their username/password.
create or replace function public.cs_complete_academic_setup(p_name text,p_username text,p_details jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare uid uuid:=auth.uid(); u public.users%rowtype; saved jsonb; existing_name text;
begin
 if public.cs_my_login_role() is distinct from 'student' or
   exists(select from cs_console.site_controls where singleton and maintenance) then raise insufficient_privilege; end if;
 select * into u from public.users where id=uid for update;
 if not found then raise no_data_found; end if;
 if u.profile_setup_completed then
   if p_username is not null then raise insufficient_privilege;end if;
   select full_name into existing_name from public.student_profiles where user_id=uid;
   -- Only the one-time missing-details flow belongs here; later edits use the backend.
   if exists(select from public.student_profiles where user_id=uid and academic_year is not null)
   then raise insufficient_privilege;end if;
   saved:=public.cs_write_academic_profile(uid,coalesce(existing_name,p_name),p_details);
 else
   if p_username is null or btrim(p_username) !~ '^[A-Za-z0-9_][A-Za-z0-9_.-]{2,29}$' then raise invalid_parameter_value;end if;
   saved:=public.cs_write_academic_profile(uid,p_name,p_details);
   update public.users set username=btrim(p_username),profile_setup_completed=true,updated_at=now() where id=uid returning * into u;
 end if;
 return saved||jsonb_build_object('username',u.username);
end $$;
revoke all on function public.cs_complete_academic_setup(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_complete_academic_setup(text,text,jsonb) to authenticated;

-- Service-only atomic identity + academics edit. Older clients may still update identity alone.
create or replace function public.cs_update_own_profile_academic(p_uid uuid,p_full_name text,p_username text,p_details jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ident jsonb; academics jsonb;
begin
 ident:=public.cs_update_own_profile(p_uid,p_full_name,p_username);
 academics:=public.cs_write_academic_profile(p_uid,p_full_name,p_details);
 return ident||academics;
end $$;
revoke all on function public.cs_update_own_profile_academic(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_update_own_profile_academic(uuid,text,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
