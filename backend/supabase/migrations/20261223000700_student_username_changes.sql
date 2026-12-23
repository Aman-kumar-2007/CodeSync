-- Run after the existing CodeSync V7 migrations. Does not delete or rename any user.
begin;

-- Abort rather than choose between existing accounts with ambiguous login names.
do $$
begin
  if exists (
    select 1 from public.users where username is not null
    group by lower(username) having count(*) > 1
  ) then
    raise exception 'Resolve case-insensitive duplicate usernames before applying this migration';
  end if;
end $$;

create unique index if not exists cs_users_username_ci_unique
  on public.users (lower(username)) where username is not null;

-- Preserve initial onboarding and legacy stored usernames. Changes after setup
-- must use the existing authenticated backend endpoint, not direct REST updates.
create or replace function public.cs_guard_username_change()
returns trigger language plpgsql security invoker
set search_path = pg_catalog, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if current_user in ('anon', 'authenticated') and old.profile_setup_completed
       and (new.username is distinct from old.username or not new.profile_setup_completed) then
      raise insufficient_privilege using message = 'Use the CodeSync profile editor';
    end if;
    if new.username is not distinct from old.username then
      return new;
    end if;
  end if;

  if new.username is not null and
     (length(new.username) not between 3 and 30 or
      new.username !~ '^[A-Za-z0-9_][A-Za-z0-9_.-]{2,29}$') then
    raise invalid_parameter_value using message = 'Invalid username format';
  end if;
  return new;
end $$;
revoke all on function public.cs_guard_username_change() from public, anon, authenticated;
drop trigger if exists cs_guard_username_change on public.users;
create trigger cs_guard_username_change
  before insert or update of username, profile_setup_completed on public.users
  for each row execute function public.cs_guard_username_change();

-- Only the server service role may call this transaction. Backend derives the
-- ID from the verified token; both identity fields are saved together.
create or replace function public.cs_update_own_profile(
  p_uid uuid, p_full_name text, p_username text default null
) returns jsonb
language plpgsql security invoker set search_path = pg_catalog, pg_temp as $$
declare
  existing_username text;
  next_username text;
begin
  if p_uid is null or not public.cs_student_allowed(p_uid) then
    raise insufficient_privilege;
  end if;
  if p_full_name is null or length(btrim(p_full_name)) not between 1 and 120 then
    raise invalid_parameter_value using message = 'Invalid full name';
  end if;

  select username into existing_username
    from public.users
    where id = p_uid and profile_setup_completed
    for update;
  if not found then raise no_data_found; end if;

  next_username := coalesce(btrim(p_username), existing_username);
  if next_username is distinct from existing_username then
    if next_username is null or length(next_username) not between 3 and 30
       or next_username !~ '^[A-Za-z0-9_][A-Za-z0-9_.-]{2,29}$' then
      raise invalid_parameter_value using message = 'Invalid username format';
    end if;
    update public.users set username = next_username, updated_at = now()
      where id = p_uid;
  end if;

  update public.student_profiles
    set full_name = btrim(p_full_name), updated_at = now()
    where user_id = p_uid;
  if not found then raise no_data_found; end if;

  return jsonb_build_object('userId', p_uid, 'username', next_username,
                            'name', btrim(p_full_name));
end $$;
revoke all on function public.cs_update_own_profile(uuid,text,text)
  from public, anon, authenticated, service_role;
grant execute on function public.cs_update_own_profile(uuid,text,text) to service_role;

commit;
