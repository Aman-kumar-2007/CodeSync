-- Admin-only read-only rankings, existing evidence only.
begin;
create index if not exists cs_top_activity_period on public.daily_activity(activity_date,platform,user_id);
create or replace function public.cs_console_top_performers(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $fn$
declare today date:=(now() at time zone 'Asia/Kolkata')::date; anchor date; kind text; first_day date; last_day date; through_day date; elapsed int; minimum_days int; cutoff timestamptz; result jsonb;
begin
 if not exists(select from cs_console.members m join auth.sessions s on s.user_id=m.uid and s.id=sid
 join auth.users u on u.id=m.uid and u.deleted_at is null
 where m.uid=actor_id and m.enabled and m.access_level in ('SUPER_ADMIN','ADMIN','MODERATOR') and s.aal::text='aal2'
 and (s.not_after is null or s.not_after>now()) and not exists(select from cs_console.revoked_sessions r where r.sid=s.id)) then raise insufficient_privilege;end if;
 if op is distinct from 'topPerformers' or jsonb_typeof(args) is distinct from 'object' then raise invalid_parameter_value;end if;
 if exists(select from jsonb_object_keys(args) k(key) where k.key not in ('period','anchor')) then raise invalid_parameter_value;end if;
 kind:=args->>'period';
 if kind is null or kind not in ('week','month','year') or jsonb_typeof(args->'anchor') is distinct from 'string' or (args->>'anchor') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise invalid_parameter_value;end if;
 begin anchor:=(args->>'anchor')::date;exception when datetime_field_overflow or invalid_datetime_format then raise invalid_parameter_value;end;
 if anchor<'2000-01-01'::date or anchor>today then raise invalid_parameter_value;end if;
 first_day:=date_trunc(kind,anchor::timestamp)::date;
 last_day:=case kind when 'week' then first_day+6 when 'month' then (first_day+interval '1 month')::date-1 else (first_day+interval '1 year')::date-1 end;
 through_day:=least(last_day,today); elapsed:=through_day-first_day+1;
 minimum_days:=case kind when 'week' then 2 when 'month' then 4 else 12 end;
 minimum_days:=least(minimum_days,greatest(2,ceil(elapsed::numeric/5)::int));
 -- Closed periods require a refresh after the last included day ends.
 cutoff:=(case when last_day<today then through_day+1 else through_day end)::timestamp at time zone 'Asia/Kolkata';
 with population as materialized (
   select u.id,u.username,p.full_name,p.profile_image from cs_console.students u left join public.student_profiles p on p.user_id=u.id
   where not exists(select from cs_console.student_restrictions r where r.uid=u.id)
 ), handles as materialized (
   select platform,lower(btrim(username)) handle,count(distinct user_id) n from public.platform_accounts
   where verification_status::text='VERIFIED' and platform::text in ('LEETCODE','CODEFORCES','GITHUB','GFG')
   group by platform,lower(btrim(username))
 ), accounts as materialized (
   select a.user_id,a.platform::text platform,a.verified_at,greatest(a.last_synced_at,s.updated_at) synced_at,
     h.n=1 and a.verified_at is not null and a.verified_at<=now() and length(btrim(a.username))>0 trustworthy,h.n>1 duplicate_handle
   from public.platform_accounts a join population u on u.id=a.user_id
   join handles h on h.platform=a.platform and h.handle=lower(btrim(a.username))
   left join public.platform_stats s on s.platform_account_id=a.id where a.verification_status::text='VERIFIED'
 ), recorded as materialized (
   select a.user_id,a.platform,d.activity_date,d.updated_at,case when a.platform='GITHUB' then d.contribution_count else d.submission_count end units
   from public.daily_activity d join accounts a on a.user_id=d.user_id and a.platform=d.platform::text
   where a.trustworthy and a.platform in ('LEETCODE','CODEFORCES','GITHUB')
   and d.activity_date between first_day and through_day and d.updated_at>=a.verified_at and d.updated_at<=now()
   and case when a.platform='GITHUB' then d.contribution_count>=0 else d.submission_count>=0 end
 ), source_stats as materialized (
   select a.user_id,a.platform,a.duplicate_handle,a.trustworthy,a.synced_at,
    count(r.activity_date)::int recorded_days,max(r.updated_at) refreshed_at,
    case when a.platform='GITHUB' then a.trustworthy and count(r.activity_date)=elapsed and max(r.updated_at)>=cutoff
      else a.trustworthy and a.synced_at>=cutoff and max(r.updated_at)>=cutoff end ready
   from accounts a left join recorded r on r.user_id=a.user_id and r.platform=a.platform
   where a.platform in ('LEETCODE','CODEFORCES','GITHUB')
   group by a.user_id,a.platform,a.duplicate_handle,a.trustworthy,a.synced_at
 ), category_source as materialized (
   select user_id,case when platform='GITHUB' then 'developer' else 'coder' end category,
    count(*)::int linked_sources,count(*) filter(where ready)::int ready_sources,
    count(*) filter(where duplicate_handle)::int duplicate_sources,max(refreshed_at) filter(where ready) last_refresh,
    jsonb_agg(jsonb_build_object('platform',platform,'recordedDays',recorded_days,'refreshedAt',refreshed_at,'syncAt',synced_at,
      'status',case when duplicate_handle then 'duplicate_handle' when not trustworthy then 'verification_missing' when ready then 'ready' when platform='GITHUB' and recorded_days<elapsed then 'incomplete_calendar' else 'stale_or_missing' end) order by platform) evidence
   from source_stats group by user_id,case when platform='GITHUB' then 'developer' else 'coder' end
 ), daily as materialized (
   -- MAX rather than SUM across coding platforms. One account is sufficient.
   select r.user_id,case when r.platform='GITHUB' then 'developer' else 'coder' end category,r.activity_date,max(r.units)::bigint units
   from recorded r join source_stats s on s.user_id=r.user_id and s.platform=r.platform and s.ready
   group by r.user_id,case when r.platform='GITHUB' then 'developer' else 'coder' end,r.activity_date
 ), totals as (
   select user_id,category,count(*) filter(where units>0)::int active_days,count(*)::int recorded_days,sum(units)::bigint recorded_units,
    sum(case when units<=0 then 0 when units=1 then 1 when units=2 then 1.5 when units=3 then 1.75 when units=4 then 1.875 else 2 end) depth
   from daily group by user_id,category
 ), scores as materialized (
   select p.id,p.username,p.full_name,p.profile_image,c.category,
    coalesce(s.linked_sources,0) linked_sources,coalesce(s.ready_sources,0) ready_sources,
    coalesce(s.duplicate_sources,0) duplicate_sources,s.last_refresh,coalesce(s.evidence,'[]'::jsonb) evidence,
    t.recorded_days,t.active_days,t.recorded_units,
    (c.category='coder' and exists(select from accounts a where a.user_id=p.id and a.platform='GFG')) gfg_linked,
    round((case when c.category='coder' then 80 else 70 end)*t.active_days::numeric/elapsed,2) consistency,
    round((case when c.category='coder' then 20 else 30 end)*t.depth/(2*elapsed),2) depth,
    case when coalesce(s.linked_sources,0)=0 then 'unsupported_or_unlinked'
      when coalesce(s.ready_sources,0)=0 then 'insufficient_evidence'
      when coalesce(t.active_days,0)<minimum_days then 'insufficient_activity' else 'eligible' end eligibility
   from population p cross join (values('coder'),('developer')) c(category)
   left join category_source s on s.user_id=p.id and s.category=c.category
   left join totals t on t.user_id=p.id and t.category=c.category
 ), ranked as (
   select *,consistency+depth score,rank() over(partition by category order by consistency+depth desc) position
   from scores where eligibility='eligible'
 ), coverage as (
   select category,count(*)::int considered,count(*) filter(where eligibility='eligible')::int eligible,
     count(*) filter(where eligibility='unsupported_or_unlinked')::int unsupported,
     count(*) filter(where eligibility='insufficient_evidence')::int insufficient_evidence,
     count(*) filter(where eligibility='insufficient_activity')::int insufficient_activity,
     count(*) filter(where duplicate_sources>0)::int duplicate_handles,
     count(*) filter(where gfg_linked and linked_sources=0)::int gfg_only
   from scores group by category
 )
 select jsonb_build_object('version',1,'timezone','Asia/Kolkata','period',kind,'start',first_day,'end',last_day,'through',through_day,
   'elapsedDays',elapsed,'minimumDays',minimum_days,'ongoing',last_day>=today,'calculatedAt',now(),
   'coder',jsonb_build_object('coverage',coalesce((select to_jsonb(c)-'category' from coverage c where category='coder'),'{}'::jsonb),
    'leaderCount',(select count(*) from ranked where category='coder' and position=1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r)-'category'-'eligibility' order by position,id) from (select * from ranked where category='coder' order by position,id limit 10) r),'[]'::jsonb)),
   'developer',jsonb_build_object('coverage',coalesce((select to_jsonb(c)-'category' from coverage c where category='developer'),'{}'::jsonb),
    'leaderCount',(select count(*) from ranked where category='developer' and position=1),
    'rows',coalesce((select jsonb_agg(to_jsonb(r)-'category'-'eligibility' order by position,id) from (select * from ranked where category='developer' order by position,id limit 10) r),'[]'::jsonb))
 ) into result;
 return result;
end $fn$;
revoke all on function public.cs_console_top_performers(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_top_performers(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
