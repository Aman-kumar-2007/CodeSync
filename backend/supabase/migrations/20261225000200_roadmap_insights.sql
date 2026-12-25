-- Roadmap Insights V1.0: read-only, same student population and live MFA checks as roadmapSignals.
begin;
create or replace function public.cs_console_roadmap_insights(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare lvl text; today date:=cs_roadmap.today(); result jsonb;
  term text; wanted_track text; wanted_status text; page_no int;
begin
  select m.access_level into lvl from cs_console.members m
  join auth.sessions s on s.user_id=m.uid and s.id=sid
  join auth.users u on u.id=m.uid and u.deleted_at is null
  where m.uid=actor_id and m.enabled and s.aal::text='aal2'
  and (s.not_after is null or s.not_after>now())
  and not exists(select from cs_console.revoked_sessions r where r.sid=s.id);
  if lvl is null or lvl not in ('SUPER_ADMIN','ADMIN','MODERATOR') then raise insufficient_privilege; end if;
  if jsonb_typeof(args) is distinct from 'object' then raise invalid_parameter_value; end if;
  if op='roadmapInsightDetail' then
    if args - 'id' <> '{}'::jsonb or jsonb_typeof(args->'id') is distinct from 'string'
       or args->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then raise invalid_parameter_value; end if;
    select jsonb_build_object('version',1,'roadmap',jsonb_build_object(
      'id',p.id,'title',p.title,'track',p.track,'level',p.level,
      'created_at',p.created_at,'updated_at',p.updated_at,'target_date',p.target_date,
      'daily_goal',p.daily_goal,'weekly_goal',p.weekly_goal,
      'username',u.username,'name',sp.full_name,
      'topics',(select coalesce(jsonb_agg(jsonb_build_object(
        'title',e.value->>'title','phase',e.value->>'phase',
        'status',e.value->>'status','completed_on',e.value->>'completed_on'
      ) order by e.ordinality),'[]'::jsonb) from jsonb_array_elements(p.steps) with ordinality e)
    )) into result
    from cs_roadmap.plans p join cs_console.students u on u.id=p.uid
    left join public.student_profiles sp on sp.user_id=u.id
    where p.id=(args->>'id')::uuid;
    if result is null then raise insufficient_privilege; end if;
    return result;
  elsif op is distinct from 'roadmapInsights' then raise invalid_parameter_value;
  end if;
  if args - array['page','search','track','status'] <> '{}'::jsonb
    or jsonb_typeof(args->'page') is distinct from 'number'
    or (args->>'page') !~ '^[1-9][0-9]{0,5}$'
    or jsonb_typeof(args->'search') is distinct from 'string'
    or length(args->>'search')>80
    or jsonb_typeof(args->'track') is distinct from 'string'
    or args->>'track' not in ('all','dsa','cp','frontend','backend','fullstack','custom')
    or jsonb_typeof(args->'status') is distinct from 'string'
    or args->>'status' not in ('all','not_started','in_progress','completed')
  then raise invalid_parameter_value; end if;
  page_no:=(args->>'page')::int; term:=lower(btrim(args->>'search'));
  wanted_track:=args->>'track'; wanted_status:=args->>'status';
  with counts as materialized (
    select p.id,p.uid,p.title,p.track,p.level,p.created_at,p.target_date,
      u.username,sp.full_name as name,
      jsonb_array_length(p.steps) as topics,
      t.completed,t.started,t.last_completed,t.recent_completions
    from cs_roadmap.plans p join cs_console.students u on u.id=p.uid
    left join public.student_profiles sp on sp.user_id=u.id
    cross join lateral (
      select count(*) filter(where e->>'status'='done') as completed,
        count(*) filter(where e->>'status' in ('doing','done')) as started,
        max((e->>'completed_on')::date) as last_completed,
        count(*) filter(where (e->>'completed_on')::date between today-6 and today) as recent_completions
      from jsonb_array_elements(p.steps) e
    ) t
  ), summary as materialized (
    select c.*,case when completed=topics then 'completed'
      when started>0 then 'in_progress' else 'not_started' end as status from counts c
  ), filtered as materialized (
    select * from summary where (wanted_track='all' or track=wanted_track)
      and (wanted_status='all' or status=wanted_status)
      and (term='' or strpos(lower(coalesce(username,'')),term)>0
        or strpos(lower(coalesce(name,'')),term)>0 or strpos(lower(title),term)>0)
  )
  select jsonb_build_object('version',1,'as_of',today,'page_size',20,
    'totals',(select jsonb_build_object(
      'students',(select count(*) from cs_console.students),
      'learners',count(distinct uid),'roadmaps',count(*),
      'topics',coalesce(sum(topics),0),'completed_topics',coalesce(sum(completed),0),
      'completed_roadmaps',count(*) filter(where status='completed'),
      'in_progress',count(*) filter(where status='in_progress'),
      'not_started',count(*) filter(where status='not_started'),
      'recent_completions',coalesce(sum(recent_completions),0)
    ) from summary),
    'tracks',(select coalesce(jsonb_object_agg(track,n),'{}'::jsonb)
      from (select track,count(*) n from summary group by track) t),
    'total',(select count(*) from filtered),
    'rows',(select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at desc,r.id),'[]'::jsonb)
      from (select id,title,track,level,created_at,target_date,username,name,topics,completed,
          status,last_completed,recent_completions
        from filtered order by created_at desc,id limit 20 offset (page_no-1)*20) r)
  ) into result;
  return result;
end $$;
revoke all on function public.cs_console_roadmap_insights(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_roadmap_insights(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
