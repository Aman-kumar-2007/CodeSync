-- CodeSync V8.3: read-only admin performance, no changes to student scoring.
begin;

-- Use set-based aggregation over the existing auth-filtered student population.
-- GitHub snapshot totals are the rolling contribution calendar, NOT lifetime.
-- Daily problem_count is not populated by all integrations: expose recorded
-- submissions, not an invented count of unique problems solved in the period.
create or replace function cs_console.performance(p_days integer)
returns setof jsonb language sql stable security invoker
set search_path=pg_catalog,pg_temp as $$
 with boundary as (
   select (now() at time zone 'Asia/Kolkata')::date as today
 ), platform as (
   select p.user_id,
     max(s.problems_solved) filter (where p.platform::text='LEETCODE') lc_solved,
     max(s.problems_solved) filter (where p.platform::text='CODEFORCES') cf_solved,
     max(s.problems_solved) filter (where p.platform::text='GFG') gfg_solved,
     max(s.current_rating) filter (where p.platform::text='LEETCODE') lc_rating,
     max(s.current_rating) filter (where p.platform::text='CODEFORCES') cf_rating,
     max(s.max_rating) filter (where p.platform::text='LEETCODE') lc_max_rating,
     max(s.max_rating) filter (where p.platform::text='CODEFORCES') cf_max_rating,
     max(s.contest_count) filter (where p.platform::text='LEETCODE') lc_contests,
     max(s.contest_count) filter (where p.platform::text='CODEFORCES') cf_contests,
     max(s.contributions) filter (where p.platform::text='GITHUB') github_contributions,
     max(s.repository_count) filter (where p.platform::text='GITHUB') github_repositories,
     max(s.updated_at) as stats_updated_at
   from public.platform_accounts p
   join cs_console.students u on u.id=p.user_id
   join public.platform_stats s on s.platform_account_id=p.id
   where p.verification_status::text='VERIFIED'
   group by p.user_id
 ), daily as materialized (
   select a.user_id, a.activity_date,
     bool_or(greatest(a.problem_count,a.submission_count,a.contribution_count,a.contest_count)>0) active,
     bool_or(greatest(a.problem_count,a.submission_count,a.contribution_count)>0) streak_active,
     bool_or(a.platform::text='GITHUB' and greatest(a.problem_count,a.submission_count,a.contribution_count,a.contest_count)>0) dev,
     bool_or(a.platform::text='CODEFORCES' and greatest(a.problem_count,a.submission_count,a.contribution_count,a.contest_count)>0) cp,
     bool_or(a.platform::text in ('LEETCODE','GFG') and greatest(a.problem_count,a.submission_count,a.contribution_count,a.contest_count)>0) dsa,
     sum(a.submission_count) filter (where a.platform::text in ('LEETCODE','CODEFORCES','GFG')) submissions,
     sum(a.contribution_count) filter (where a.platform::text='GITHUB') contributions
   from cs_console.activity a cross join boundary b
   where a.activity_date<=b.today
   group by a.user_id,a.activity_date
 ), activity as (
   select d.user_id,
     max(activity_date) filter(where active) last_day,
     count(*) filter(where active and activity_date>b.today-p_days) active_days,
     count(*) filter(where dev and activity_date>b.today-p_days) dev_days,
     count(*) filter(where cp and activity_date>b.today-p_days) cp_days,
     count(*) filter(where dsa and activity_date>b.today-p_days) dsa_days,
     count(*) filter(where active and activity_date between b.today-2*p_days+1 and b.today-p_days) prev,
     coalesce(array_agg(activity_date order by activity_date) filter(where active and activity_date>b.today-p_days),'{}'::date[]) dates,
     sum(submissions) filter(where activity_date>b.today-p_days) period_submissions,
     sum(contributions) filter(where activity_date>b.today-p_days) period_github_contributions
   from daily d cross join boundary b group by d.user_id
 ), streak_groups as (
   select user_id,activity_date,activity_date-(row_number() over(partition by user_id order by activity_date))::int island
   from daily where streak_active
 ), runs as (
   select user_id,count(*) n,max(activity_date) ends from streak_groups group by user_id,island
 ), streak as (
   select user_id,max(n) max_streak,max(n) filter(where ends>=b.today-1) current_streak
   from runs cross join boundary b group by user_id
 ), public_rank as (
   select l."userId"::uuid uid,l.rank,l.score,l.solved from public.cs_leaderboard_v3() l
   join cs_console.students s on s.id=l."userId"::uuid
 )
 select to_jsonb(q) from (
   select u.id,u.username,u.created_at,
     b.today-p_days+1 period_start,b.today period_end,p_days period_days,
     exists(select 1 from cs_console.student_restrictions x where x.uid=u.id) suspended,
     a.last_day,coalesce(a.active_days,0) active_days,coalesce(a.dev_days,0) dev_days,
     coalesce(a.cp_days,0) cp_days,coalesce(a.dsa_days,0) dsa_days,coalesce(a.prev,0) prev,
     coalesce(a.dates,'{}'::date[]) dates,
     a.period_submissions,a.period_github_contributions,
     case when a.user_id is not null then coalesce(t.current_streak,0) end current_streak,
     case when a.user_id is not null then coalesce(t.max_streak,0) end max_streak,
     p.lc_solved,p.cf_solved,p.gfg_solved,
     case when num_nonnulls(p.lc_solved,p.cf_solved,p.gfg_solved)>0 then
       coalesce(p.lc_solved,0)::bigint+coalesce(p.cf_solved,0)+coalesce(p.gfg_solved,0) end questions,
     num_nonnulls(p.lc_solved,p.cf_solved,p.gfg_solved) solved_platforms,
     p.github_contributions,p.github_repositories,
     p.lc_rating,p.cf_rating,p.lc_max_rating,p.cf_max_rating,p.lc_contests,p.cf_contests,
     p.stats_updated_at,l.rank,l.score,l.solved
   from cs_console.students u cross join boundary b
   left join activity a on a.user_id=u.id
   left join streak t on t.user_id=u.id
   left join platform p on p.user_id=u.id
   left join public_rank l on l.uid=u.id
 ) q;
$$;
revoke all on function cs_console.performance(integer) from public,anon,authenticated,service_role;

-- Only backend can call this. Preserve V7's live session/role checks, including
-- revocations and deleted auth users; do not modify or bypass earlier RPCs.
create or replace function public.cs_console_performance(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 lvl text; days_back int; page_no int; term text; activity_filter text;
 metric text; sort_key text; result jsonb; requested_ids uuid[];
 first_day date;
begin
 select m.access_level into lvl from cs_console.members m
 join auth.sessions s on s.user_id=m.uid and s.id=sid
 join auth.users u on u.id=m.uid and u.deleted_at is null
 where m.uid=actor_id and m.enabled and s.aal::text='aal2'
 and (s.not_after is null or s.not_after>now())
 and not exists(select from cs_console.revoked_sessions r where r.sid=s.id);
 if lvl is null or (op in ('export','leaderboard') and lvl='MODERATOR') then raise insufficient_privilege; end if;
 if op is null or op not in ('students','compare','export','leaderboard','talent')
    or jsonb_typeof(args) is distinct from 'object' then raise invalid_parameter_value; end if;
 if exists(select 1 from jsonb_object_keys(args) as k(key) where key not in ('page','days','search','filter','metric','ids')) then raise invalid_parameter_value;end if;
 days_back:=coalesce((args->>'days')::int,30);
 page_no:=coalesce((args->>'page')::int,1);
 term:=lower(coalesce(args->>'search',''));
 activity_filter:=coalesce(args->>'filter','all');
 metric:=coalesce(args->>'metric','active_days');
 if days_back not in (7,14,30,90) or page_no not between 1 and 10000 or length(term)>80 or
    activity_filter not in ('all','active','inactive','unknown','flagged') or
    (activity_filter='flagged' and op<>'leaderboard') or
    metric not in ('all','questions','github_contributions','current_streak','max_streak','lc_rating','cf_rating','score','active_days','period_submissions','period_github_contributions','lc_solved','cf_solved','gfg_solved','dev_days','cp_days','dsa_days')
 then raise invalid_parameter_value; end if;
 if op='compare' then
   if jsonb_typeof(args->'ids') is distinct from 'array' then raise invalid_parameter_value;end if;
   select array_agg(distinct value::uuid) into requested_ids from jsonb_array_elements_text(args->'ids');
   if coalesce(cardinality(requested_ids),0) not between 1 and 4 or jsonb_array_length(args->'ids')>4 then raise invalid_parameter_value;end if;
 elsif args ? 'ids' then raise invalid_parameter_value;end if;
 sort_key:=case when metric='all' then 'current_streak' else metric end;
 first_day:=(now() at time zone 'Asia/Kolkata')::date-days_back+1;
 if op='export' then
   insert into cs_console.events(actor,action,details) values(actor_id,'EXPORT_PAGE',args-'search');
 end if;
 with base as materialized (
   select p.row || case when op='leaderboard' then jsonb_build_object('flagged',coalesce(r.flagged,false),'reason',r.reason) else '{}'::jsonb end row
   from cs_console.performance(days_back) p(row)
   left join cs_console.reviews r on op='leaderboard' and r.uid=(p.row->>'id')::uuid
   where (op<>'compare' or (p.row->>'id')::uuid=any(requested_ids))
     and (term='' or strpos(lower(coalesce(p.row->>'username','')),term)>0 or p.row->>'id'=term)
     and case activity_filter when 'inactive' then (p.row->>'last_day')::date<first_day
       when 'unknown' then p.row->>'last_day' is null
       when 'active' then (p.row->>'last_day')::date>=first_day
       when 'flagged' then r.flagged is true else true end
 ), ranked as (
   select row, row_number() over(order by (row->>sort_key)::numeric desc nulls last, (row->>'id')) position
   from base
   where op<>'talent' or row->>sort_key is not null
 ), chunk as (
   select * from ranked order by position
   limit (case when op='talent' then 10 else 25 end)
   offset (case when op in ('talent','compare') then 0 else (page_no-1)*25 end)
 )
 select jsonb_build_object('scope','auth-v3','performanceVersion',1,'metric',metric,
   'total',(select count(*) from ranked),
   'rows',coalesce((select jsonb_agg(row||jsonb_build_object('position',position) order by position) from chunk),'[]'::jsonb))
 into result;
 return result;
end $$;
revoke all on function public.cs_console_performance(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_performance(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
