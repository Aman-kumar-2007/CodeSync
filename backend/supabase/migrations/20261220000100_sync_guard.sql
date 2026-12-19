begin;
create table if not exists public.cs_sync_guard (
 user_id uuid primary key references public.users(id) on delete cascade,
 lease_id uuid not null,
 running_until timestamptz not null,
 next_allowed timestamptz not null
);
alter table public.cs_sync_guard enable row level security;
revoke all on public.cs_sync_guard from public, anon, authenticated;
grant select, insert, update on public.cs_sync_guard to service_role;

create or replace function public.cs_begin_sync(p_user uuid, p_lease uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
 insert into public.cs_sync_guard as g (user_id, lease_id, running_until, next_allowed)
 values (p_user, p_lease, now()+interval '10 minutes', now()+interval '60 seconds')
 on conflict (user_id) do update set lease_id=excluded.lease_id,
 running_until=excluded.running_until, next_allowed=excluded.next_allowed
 where g.running_until <= now() and g.next_allowed <= now();
 return found;
end;
$$;
revoke all on function public.cs_begin_sync(uuid,uuid) from public, anon, authenticated;
grant execute on function public.cs_begin_sync(uuid,uuid) to service_role;
notify pgrst, 'reload schema';
commit;
