-- Supabase SQL Editor, as owner. Preserve the deployed auth checks and grants.
begin;
do $upgrade$
declare
 original text := pg_get_functiondef('public.cs_console_v1(uuid,uuid,text,jsonb)'::regprocedure);
 anchor text := 'into result from dates left join visits using(d);';
 extra text := $body$
   -- cs_activity_summary_v2
   with events as (
     select user_id, activity_date, platform::text as provider
     from public.daily_activity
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
     select (created_at at time zone 'Asia/Kolkata')::date d,count(*) n from public.users
     where created_at >= (first_day::timestamp at time zone 'Asia/Kolkata') group by 1
   )
   select result || jsonb_build_object(
     'platforms',coalesce((select jsonb_object_agg(provider,people) from providers),'{}'::jsonb),
     'previousActive',(select count(distinct user_id) from events where activity_date<first_day),
     'previousNew',(select count(*) from public.users where created_at >= ((first_day-days_back)::timestamp at time zone 'Asia/Kolkata') and created_at < (first_day::timestamp at time zone 'Asia/Kolkata')),
     'previousContests',(select count(distinct p.contest_id) from public.contest_participation p join public.contests c on c.id=p.contest_id where c.start_time >= ((first_day-days_back)::timestamp at time zone 'Asia/Kolkata') and c.start_time < (first_day::timestamp at time zone 'Asia/Kolkata')),
     'prior',jsonb_agg(coalesce(previous.n,0) order by days.d),
     'registrations',jsonb_agg(coalesce(joins.n,0) order by days.d)
   ) into result from days left join previous using(d) left join joins using(d);
$body$;
begin
 if position('cs_activity_summary_v2' in original)>0 then return; end if;
 if array_length(string_to_array(original,anchor),1)<>2 then
   raise exception 'Unexpected console version. No changes made.';
 end if;
 execute replace(original,anchor,anchor||extra);
end $upgrade$;
commit;
