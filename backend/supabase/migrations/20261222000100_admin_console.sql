begin;
-- Deliberately independent from student-editable profile fields.
create schema cs_console;
revoke all on schema cs_console from public, anon, authenticated;
create table cs_console.members (
 uid uuid primary key references auth.users(id) on delete restrict,
 access_level text not null check(access_level in ('SUPER_ADMIN','ADMIN','MODERATOR')),
 enabled boolean not null default true
);
create table cs_console.events (
 seq bigint generated always as identity primary key, at_time timestamptz not null default now(),
 actor uuid not null, action text not null, target uuid, details jsonb not null default '{}'
);
alter table cs_console.members enable row level security;
alter table cs_console.events enable row level security;
revoke all on all tables in schema cs_console from public, anon, authenticated, service_role;

create function public.cs_console_v1(actor_id uuid, sid uuid, op text, args jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
 lvl text; result jsonb; target_id uuid; prev jsonb; new_level text;
 days_back int := coalesce((args->>'days')::int,30);
 first_day date := (now() at time zone 'Asia/Kolkata')::date - days_back + 1;
 term text := lower(coalesce(args->>'search',''));
 page_no int := coalesce((args->>'page')::int,1);
begin
 if op='access' then lock table cs_console.members in share row exclusive mode; end if;
 select m.access_level into lvl from cs_console.members m
 join auth.sessions s on s.user_id=m.uid and s.id=sid
 where m.uid=actor_id and m.enabled and (s.not_after is null or s.not_after>now())
 and (op='check' or s.aal::text='aal2');
 if lvl is null then raise insufficient_privilege; end if;
 if op='check' then return 'true'::jsonb; end if;
 if op='me' then
   insert into cs_console.events(actor,action) values(actor_id,'OPEN_CONSOLE');
   return jsonb_build_object('role',lvl,'id',actor_id);
 end if;
 if op='access' and lvl='SUPER_ADMIN' then
   target_id := (args->>'uid')::uuid;
   new_level := args->>'role';
   if target_id=actor_id or new_level not in ('ADMIN','MODERATOR','DISABLED')
   or not exists(select from auth.users where id=target_id and email_confirmed_at is not null)
   then raise insufficient_privilege; end if;
   select to_jsonb(m) into prev from cs_console.members m where uid=target_id;
   if prev->>'access_level'='SUPER_ADMIN' then raise insufficient_privilege; end if;
   if new_level='DISABLED' then
     update cs_console.members set enabled=false where uid=target_id;
     if not found then raise insufficient_privilege; end if;
   else
     insert into cs_console.members values(target_id,new_level,true)
     on conflict(uid) do update set access_level=excluded.access_level,enabled=true;
   end if;
   insert into cs_console.events(actor,action,target,details) values(actor_id,'CHANGE_ACCESS',target_id,
    jsonb_build_object('before',prev,'after',new_level,'reason',args->>'reason'));
   return 'true'::jsonb;
 elsif op='staff' and lvl='SUPER_ADMIN' then
   select coalesce(jsonb_agg(to_jsonb(m) order by m.uid),'[]') into result from cs_console.members m;
 elsif op='audit' and lvl='SUPER_ADMIN' then
   select coalesce(jsonb_agg(to_jsonb(e) order by seq desc),'[]') into result from
    (select * from cs_console.events order by seq desc limit 25 offset (page_no-1)*25) e;
 elsif op='overview' then
   with dates as (select first_day+i d from generate_series(0,days_back-1) i),
   visits as (select activity_date d,count(distinct user_id) n from public.daily_activity
    where activity_date between first_day and first_day+days_back-1
    and greatest(problem_count,contribution_count,submission_count,contest_count)>0 group by 1)
   select jsonb_build_object('users',(select count(*) from public.users),
    'newUsers',(select count(*) from public.users where created_at>=first_day::timestamp at time zone 'Asia/Kolkata'),
    'active',(select count(distinct user_id) from public.daily_activity where activity_date between first_day and first_day+days_back-1
     and greatest(problem_count,contribution_count,submission_count,contest_count)>0),
    'contests',(select count(distinct contest_id) from public.contest_participation p join public.contests c on c.id=p.contest_id where c.start_time between (first_day::timestamp at time zone 'Asia/Kolkata') and now()),
    'trend',jsonb_agg(jsonb_build_object('date',dates.d,'count',coalesce(n,0)) order by dates.d))
    into result from dates left join visits using(d);
 elsif op in ('students','export') then
   if op='export' then
     if lvl='MODERATOR' then raise insufficient_privilege; end if;
     insert into cs_console.events(actor,action,details) values(actor_id,'EXPORT_PAGE',args-'search');
   end if;
   with activity as (
     select user_id, max(activity_date) last_day,
       count(distinct activity_date) filter(where activity_date>=first_day) active_days,
       count(distinct activity_date) filter(where activity_date>=first_day and platform::text='GITHUB') dev_days,
       count(distinct activity_date) filter(where activity_date>=first_day and platform::text='CODEFORCES') cp_days,
       count(distinct activity_date) filter(where activity_date>=first_day and platform::text in ('LEETCODE','GFG')) dsa_days
     from public.daily_activity where activity_date<=first_day+days_back-1 and
       greatest(problem_count,contribution_count,submission_count,contest_count)>0 group by user_id
   ), filtered as (
     select u.id,u.username,a.last_day,coalesce(a.active_days,0) active_days,
       coalesce(a.dev_days,0) dev_days,coalesce(a.cp_days,0) cp_days,coalesce(a.dsa_days,0) dsa_days
     from public.users u left join activity a on u.id=a.user_id
     where (term='' or strpos(lower(u.username),term)>0 or u.id::text=term)
       and case args->>'filter' when 'inactive' then a.last_day<first_day when 'unknown' then a.last_day is null
         when 'active' then a.last_day>=first_day else true end
   ), chunk as (select * from filtered order by active_days desc,id limit 25 offset (page_no-1)*25)
   select jsonb_build_object('total',(select count(*) from filtered),'rows',
     coalesce((select jsonb_agg(to_jsonb(c) order by active_days desc,id) from chunk c),'[]')) into result;
 elsif op='contests' then
   select coalesce(jsonb_agg(to_jsonb(t) order by start_time desc,id),'[]') into result from (
    select c.id,c.name,c.platform,c.start_time,count(distinct p.user_id) participants,
     min(p.rank) best_rank,round(avg(p.rating_change),1) avg_change
    from public.contests c join public.contest_participation p on p.contest_id=c.id
    where c.start_time between (first_day::timestamp at time zone 'Asia/Kolkata') and now()
    group by c.id,c.name,c.platform,c.start_time order by c.start_time desc,c.id limit 25 offset (page_no-1)*25
   ) t;
 else raise insufficient_privilege;
 end if;
 return result;
end $$;
revoke all on function public.cs_console_v1(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.cs_console_v1(uuid,uuid,text,jsonb) to service_role;
commit;
