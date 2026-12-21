begin;
create table if not exists public.cs_badge_profiles(
 uid uuid primary key references public.users(id) on delete cascade,
 featured text[] not null default '{}', version bigint not null default 0,
 check(cardinality(featured)<=3)
);
create table if not exists public.cs_badges(
 uid uuid not null references public.cs_badge_profiles(uid) on delete cascade,
 badge text not null, recorded_at timestamptz not null default now(), seen_at timestamptz,
 primary key(uid,badge)
);
alter table public.cs_badge_profiles enable row level security;
alter table public.cs_badges enable row level security;
revoke all on public.cs_badge_profiles, public.cs_badges from public, anon, authenticated;
grant select, insert, update on public.cs_badge_profiles, public.cs_badges to service_role;
-- Only the authenticated Express backend may run this RPC. No client-supplied totals.
create or replace function public.cs_badge_action(u uuid, op text, payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare
 initial boolean; chosen text[]; rev bigint; metrics jsonb; result jsonb;
begin
 if u is null then raise exception 'Missing user'; end if;
 if op='featured' then
   return to_jsonb(coalesce((select featured from cs_badge_profiles where uid=u),'{}'::text[]));
 end if;
 if op='collect' then
   insert into cs_badge_profiles(uid) values(u) on conflict do nothing;
   initial := found;
 end if;
 select featured,version into chosen,rev from cs_badge_profiles where uid=u for update;
 if not found then return '{"conflict":true}'::jsonb; end if;
 if op='claim' then
   update cs_badges set seen_at=now() where uid=u and badge=payload->>'id' and seen_at is null;
   return jsonb_build_object('claimed',found);
 elsif op='feature' then
   if (payload->>'version')::bigint is distinct from rev then return '{"conflict":true}'::jsonb; end if;
   if jsonb_typeof(payload->'ids') is distinct from 'array' then raise exception 'Invalid list'; end if;
   chosen:=array(select jsonb_array_elements_text(payload->'ids'));
   if cardinality(chosen)>3 or cardinality(chosen)<>(select count(*) from cs_badges where uid=u and badge=any(chosen)) then
     return '{"invalid":true}'::jsonb;
   end if;
   update cs_badge_profiles set featured=chosen,version=version+1 where uid=u;
   return jsonb_build_object('featured',chosen,'version',rev+1);
 elsif op<>'collect' then raise exception 'Unknown operation'; end if;
 with verified as (
   select a.user_id, a.platform::text as platform, s.problems_solved as solved,
     s.hard_solved as hard,s.contest_count as contests,s.contributions as contributions,
     s.current_rating as rating,greatest(s.max_rating,s.current_rating) as peak
   from platform_accounts a left join platform_stats s on a.id=s.platform_account_id
   where a.verification_status='VERIFIED'
 ), totals as (
   select user_id,coalesce(sum(solved) filter(where platform in ('GFG','LEETCODE','CODEFORCES')),0) solved,
    coalesce(sum(case platform when 'LEETCODE' then solved*2 when 'GFG' then solved*1.5
      when 'CODEFORCES' then coalesce(solved,0)+greatest(0,rating-800)*0.5 else 0 end),0) score
   from verified group by user_id
 ), ranks as (
   select t.*, row_number() over(order by score desc,solved desc,lower(coalesce(p.full_name,'Student')),user_id) as position
   from totals t left join student_profiles p using(user_id)
 ), activity as (
   select distinct d.activity_date as dt from daily_activity d
   join verified v on v.user_id=d.user_id and v.platform=d.platform::text
   where d.user_id=u and d.activity_date<=(now() at time zone 'Asia/Kolkata')::date
    and (d.submission_count>0 or d.problem_count>0 or d.contribution_count>0)
 ), days as (
   select dt,dt-lag(dt) over(order by dt) as gap,dt-row_number() over(order by dt)::int as block from activity
 ), attempts as (
   select qid,count(*) as wins from sr_history where uid=u and outcome in ('Hard','Good','Easy') group by qid
 ), sheets as (
   select l.sid from sr_links l join sr_questions q on q.uid=l.uid and q.id=l.qid
    left join attempts a on l.qid=a.qid where l.uid=u and not q.deleted group by l.sid having bool_and(a.wins is not null)
 ), recorded as (
   select b.platform::text as platform,b.external_problem_id as problem,(a.solved_at at time zone 'Asia/Kolkata')::date dt
    from problem_activity a join problems b on a.problem_id=b.id
    where a.user_id=u and b.platform='CODEFORCES'
   union all
   select 'LEETCODE',slug,(first_solved_at at time zone 'Asia/Kolkata')::date
    from cs_lc_library where user_id=u and deleted_at is null
 ), daily as (
   select count(distinct (r.platform,r.problem)) as amount from recorded r
     join verified v on v.user_id=u and v.platform=r.platform
     where dt<=(now() at time zone 'Asia/Kolkata')::date group by dt
 ), analytics as (
   select current_streak,max_streak,to_jsonb(topic_progress) as topics from student_analytics where user_id=u
 )
 select jsonb_build_object(
   'solved',coalesce((select solved from ranks where user_id=u),0),
   'streak',greatest(0,(select greatest(current_streak,max_streak) from analytics),
      (select max(len) from (select count(*) len from days group by block) groups_by_day)),
   'hard',coalesce(sum(hard) filter(where platform<>'GITHUB'),0),
   'contests',coalesce(sum(contests) filter(where platform<>'GITHUB'),0),
   'lc',coalesce(max(peak) filter(where platform='LEETCODE' and contests>0),0),
   'cf',coalesce(max(peak) filter(where platform='CODEFORCES' and contests>0),0),
   'git',coalesce(max(contributions) filter(where platform='GITHUB'),0),
   'all',count(distinct platform) filter(where platform in ('LEETCODE','GFG','CODEFORCES','GITHUB')),
   'top',exists(select from ranks where user_id=u and score>0 and position<=10)::int,
   'first',exists(select from ranks where user_id=u and score>0 and position=1)::int,
   'comeback',exists(select from days where gap>=15)::int,
   'daily',coalesce((select max(amount) from daily),0),
   'topic',coalesce((select max((t->>'solved')::int) from analytics,
     jsonb_array_elements(case when jsonb_typeof(topics)='array' then topics else '[]' end) t
     where t->>'solved' ~ '^[0-9]{1,9}$'),0),
   'reviews',coalesce((select sum(wins) from attempts),0),
   'sheet',exists(select from sheets)::int
 ) into metrics from verified where user_id=u;
 insert into cs_badges(uid,badge,seen_at)
 select u,b->>'id',case when initial then now() end from jsonb_array_elements(payload->'rules') b
 where (metrics->>(b->>'metric'))::numeric >= (b->>'goal')::numeric
 on conflict do nothing;
 select jsonb_build_object('metrics',metrics,'version',rev,'featured',chosen,
    'earned',coalesce(jsonb_object_agg(badge,recorded_at),'{}'::jsonb),
    'pending',coalesce(jsonb_agg(badge order by recorded_at,badge) filter(where seen_at is null),'[]'::jsonb))
 into result from cs_badges where uid=u;
 return result;
end $$;
revoke all on function public.cs_badge_action(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.cs_badge_action(uuid,text,jsonb) to service_role;
commit;
