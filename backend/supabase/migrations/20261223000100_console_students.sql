begin;
-- Private views keep student lists, totals and exports on the same population.
create or replace view cs_console.students as
select u.id,u.username,u.created_at from public.users u
join auth.users a on a.id=u.id and a.deleted_at is null
where not exists (select from cs_console.members m where m.uid=u.id);
create or replace view cs_console.activity as
select d.* from public.daily_activity d join cs_console.students u on u.id=d.user_id;
create or replace view cs_console.entries as
select p.* from public.contest_participation p join cs_console.students u on u.id=p.user_id;
revoke all on cs_console.students,cs_console.activity,cs_console.entries from public,anon,authenticated,service_role;
create or replace function public.cs_console_v1(actor_id uuid, sid uuid, op text, args jsonb)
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
 join auth.users staff_auth on staff_auth.id=m.uid and staff_auth.deleted_at is null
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
   or not exists(select from auth.users where id=target_id and deleted_at is null and email_confirmed_at is not null)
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
   visits as (select activity_date d,count(distinct user_id) n from cs_console.activity
    where activity_date between first_day and first_day+days_back-1
    and greatest(problem_count,contribution_count,submission_count,contest_count)>0 group by 1)
   select jsonb_build_object('scope','auth-v3','users',(select count(*) from cs_console.students),
    'newUsers',(select count(*) from cs_console.students where created_at>=first_day::timestamp at time zone 'Asia/Kolkata'),
    'active',(select count(distinct user_id) from cs_console.activity where activity_date between first_day and first_day+days_back-1
     and greatest(problem_count,contribution_count,submission_count,contest_count)>0),
    'contests',(select count(distinct contest_id) from cs_console.entries p join public.contests c on c.id=p.contest_id where c.start_time between (first_day::timestamp at time zone 'Asia/Kolkata') and now()),
    'trend',jsonb_agg(jsonb_build_object('date',dates.d,'count',coalesce(n,0)) order by dates.d))
    into result from dates left join visits using(d);
   -- cs_activity_summary_v2
   with events as (
     select user_id, activity_date, platform::text as provider
     from cs_console.activity
     where activity_date between first_day-days_back and first_day+days_back-1
       and greatest(problem_count, contribution_count, submission_count, contest_count)>0
   ), providers as (
     select provider, count(distinct user_id) as people, count(*) as records
     from events where activity_date>=first_day group by provider
   ), days as (
     select first_day+i d from generate_series(0,days_back-1) i
   ), previous as (
     select activity_date+days_back d,count(distinct user_id) n from events where activity_date<first_day group by 1
   ), joins as (
     select (created_at at time zone 'Asia/Kolkata')::date d,count(*) n from cs_console.students
     where created_at >= (first_day::timestamp at time zone 'Asia/Kolkata') group by 1
   )
   select result || jsonb_build_object(
     'platforms',coalesce((select jsonb_object_agg(provider,people) from providers),'{}'::jsonb),
     'previousActive',(select count(distinct user_id) from events where activity_date<first_day),
     'previousNew',(select count(*) from cs_console.students where created_at >= ((first_day-days_back)::timestamp at time zone 'Asia/Kolkata') and created_at < (first_day::timestamp at time zone 'Asia/Kolkata')),
     'previousContests',(select count(distinct p.contest_id) from cs_console.entries p join public.contests c on c.id=p.contest_id where c.start_time >= ((first_day-days_back)::timestamp at time zone 'Asia/Kolkata') and c.start_time < (first_day::timestamp at time zone 'Asia/Kolkata')),
     'prior',jsonb_agg(coalesce(previous.n,0) order by days.d),
     'registrations',jsonb_agg(coalesce(joins.n,0) order by days.d)
   ) into result from days left join previous using(d) left join joins using(d);

 elsif op in ('platforms','sync') then
   if lvl='MODERATOR' then raise insufficient_privilege; end if;
   with links as (
    select u.username, p.id,p.platform::text provider,p.username handle,p.verification_status::text status,
      p.last_synced_at,
      case when p.last_synced_at is null then 'Never synced'
       when p.last_synced_at<now()-interval '12 hours' then 'Over 12h'
       else 'Within 12h' end freshness
    from public.platform_accounts p join cs_console.students u on u.id=p.user_id
    where (op='platforms' or p.verification_status::text='VERIFIED')
    and (term='' or strpos(lower(concat_ws(' ',u.username,p.username,p.platform::text)),term)>0)
   ), page_rows as (
    select * from links order by last_synced_at asc nulls first,id limit 25 offset (page_no-1)*25
   )
   select jsonb_build_object('total',(select count(*) from links),
    'verified',(select count(*) from links where status='VERIFIED'),
    'never',(select count(*) from links where last_synced_at is null),
    'late',(select count(*) from links where freshness='Over 12h'),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by last_synced_at asc nulls first,id) from page_rows r),'[]'))
   into result;
 elsif op='talent' then
   with activity as (
    select a.user_id,u.username,count(distinct activity_date) active_days,
    count(distinct activity_date) filter(where platform::text='GITHUB') dev_days,
    count(distinct activity_date) filter(where platform::text='CODEFORCES') cp_days,
    count(distinct activity_date) filter(where platform::text in ('LEETCODE','GFG')) dsa_days
    from cs_console.activity a join cs_console.students u on u.id=a.user_id
    where activity_date between first_day and first_day+days_back-1
    and greatest(problem_count,submission_count,contest_count,contribution_count)>0 group by 1,2
   ), ranked as (
    select a.user_id id,a.username,k.track,k.n,row_number() over(partition by k.track order by k.n desc,a.user_id) pos
    from activity a cross join lateral (values ('Development',dev_days),('CP',cp_days),('DSA',dsa_days),('Consistency',active_days)) k(track,n)
    where k.n>0
   ) select coalesce(jsonb_agg(to_jsonb(r) order by pos),'[]') into result from ranked r where pos<=10;
 elsif op in ('students','export','compare') then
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
     from cs_console.activity where activity_date<=first_day+days_back-1 and
       greatest(problem_count,contribution_count,submission_count,contest_count)>0 group by user_id
   ), filtered as (
     select u.id,u.username,u.created_at,a.last_day,coalesce(a.active_days,0) active_days,
       coalesce(a.dev_days,0) dev_days,coalesce(a.cp_days,0) cp_days,coalesce(a.dsa_days,0) dsa_days
     from cs_console.students u left join activity a on u.id=a.user_id
     where (op<>'compare' or u.id::text in (select jsonb_array_elements_text(args->'ids'))) and (term='' or strpos(lower(u.username),term)>0 or u.id::text=term)
       and case args->>'filter' when 'inactive' then a.last_day<first_day when 'unknown' then a.last_day is null
         when 'active' then a.last_day>=first_day else true end
   ), chunk as (select * from filtered order by active_days desc,id limit 25 offset (page_no-1)*25)
   select jsonb_build_object('scope','auth-v3','total',(select count(*) from filtered),'rows',
     coalesce((select jsonb_agg(to_jsonb(c) order by active_days desc,id) from chunk c),'[]')) into result;
 elsif op='contests' then
   select coalesce(jsonb_agg(to_jsonb(t) order by start_time desc,id),'[]') into result from (
    select c.id,c.name,c.platform,c.start_time,count(distinct p.user_id) participants,
     min(p.rank) best_rank,round(avg(p.rating_change),1) avg_change
    from public.contests c join cs_console.entries p on p.contest_id=c.id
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
