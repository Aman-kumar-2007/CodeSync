-- V9.0: private, self-reported learning progress. No changes to scores or auth.
begin;
create schema if not exists cs_roadmap;
revoke all on schema cs_roadmap from public,anon,authenticated,service_role;
create table if not exists cs_roadmap.plans (
 id uuid primary key default gen_random_uuid(),
 uid uuid not null references public.users(id) on delete cascade,
 track text not null check(track in ('dsa','cp','frontend','backend','fullstack','custom')),
 level text not null check(level in ('beginner','intermediate','advanced')),
 title text not null check(length(title) between 1 and 80),
 target_date date,
 daily_goal int not null check(daily_goal between 1 and 5),
 weekly_goal int not null check(weekly_goal between 1 and 25),
 reminders boolean not null default false,
 steps jsonb not null check(jsonb_typeof(steps)='array' and jsonb_array_length(steps) between 1 and 40 and octet_length(steps::text)<=120000),
 version int not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists cs_roadmap_plans_uid on cs_roadmap.plans(uid,created_at);
-- Unique curated topics; custom tasks never create achievements. Reopening or deleting
-- a plan cannot farm the same topic. The ledger records self-reported learning, not verified solves.
create table if not exists cs_roadmap.learning_log (
 uid uuid not null references public.users(id) on delete cascade,
 track text not null, step_id text not null, day date not null,
 primary key(uid,track,step_id)
);
create table if not exists cs_roadmap.milestones (
 uid uuid not null references public.users(id) on delete cascade,
 badge text not null check(badge in ('ten-topics','seven-days','track-complete')),
 earned_at timestamptz not null default now(), primary key(uid,badge)
);
alter table cs_roadmap.plans enable row level security;
alter table cs_roadmap.learning_log enable row level security;
alter table cs_roadmap.milestones enable row level security;
revoke all on cs_roadmap.plans,cs_roadmap.learning_log,cs_roadmap.milestones from public,anon,authenticated,service_role;

create or replace function cs_roadmap.today() returns date
language sql stable set search_path=pg_catalog,pg_temp as $$select (now() at time zone 'Asia/Kolkata')::date$$;
create or replace function cs_roadmap.notice(p_uid uuid,p_key text,p_title text,p_body text)
returns boolean language plpgsql set search_path=pg_catalog,pg_temp as $$
declare msg uuid;
begin
 if not public.cs_student_allowed(p_uid)
 or not exists(select from cs_console.students where id=p_uid)
 or not exists(select from cs_console.site_controls where singleton and notifications and smart_revision and not maintenance)
 or exists(select from public.user_preferences where user_id=p_uid and not platform_notifications)
 then return false;end if;
 insert into cs_console.notification_events(event_key) values('roadmap:'||p_uid||':'||p_key) on conflict do nothing;
 if not found then return false;end if;
 insert into public.notifications(title,message,type) values(p_title,p_body,'PROGRESS') returning id into msg;
 insert into public.notification_recipients(notification_id,user_id) values(msg,p_uid);
 return true;
end $$;

create or replace function public.cs_roadmap_apply(p_uid uuid,p_op text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 plan cs_roadmap.plans%rowtype; step jsonb; step_index int; status text; d date:=cs_roadmap.today();
 completed int; week_count int; total int; key text; plan_id uuid; daily int; weekly int; target date;
begin
 if not public.cs_student_allowed(p_uid) or not exists(select from cs_console.students where id=p_uid)
 or not exists(select from cs_console.site_controls where singleton and smart_revision and not maintenance)
 then raise insufficient_privilege;end if;
 if p_op not in ('list','create','settings','progress','delete') or p_op is null or jsonb_typeof(p_payload) is distinct from 'object' then raise invalid_parameter_value;end if;
 if p_op<>'list' then perform pg_advisory_xact_lock(hashtextextended('roadmap:'||p_uid,0));end if;
 if p_op in ('create','settings') then
   daily:=(p_payload->>'daily_goal')::int; weekly:=(p_payload->>'weekly_goal')::int; target:=(p_payload->>'target_date')::date;
   if daily is null or daily not between 1 and 5 or weekly is null or weekly not between 1 and 25
   or coalesce(length(trim(p_payload->>'title')),0) not between 1 and 80
   or jsonb_typeof(p_payload->'reminders') is distinct from 'boolean'
   or (target is not null and (target<d or target>d+730))
   then raise invalid_parameter_value;end if;
 end if;
 if p_op='create' then
   if (select count(*) from cs_roadmap.plans where uid=p_uid)>=5 then raise invalid_parameter_value using message='Roadmap limit reached';end if;
   if jsonb_typeof(p_payload->'steps') is distinct from 'array' then raise invalid_parameter_value;end if;
   if jsonb_array_length(p_payload->'steps') not between 1 and 40 then raise invalid_parameter_value;end if;
   if exists(select from jsonb_array_elements(p_payload->'steps') e where jsonb_typeof(e) is distinct from 'object'
      or coalesce(e->>'id','') !~ '^[a-z0-9-]{1,40}$' or coalesce(length(e->>'title'),0) not between 1 and 120
      or e->>'status' is distinct from 'todo' or e?'completed_on'
      or coalesce((e->>'minutes')::int,0) not between 15 and 480)
      or (select count(distinct e->>'id') from jsonb_array_elements(p_payload->'steps') e)<>jsonb_array_length(p_payload->'steps')
   then raise invalid_parameter_value;end if;
   insert into cs_roadmap.plans(uid,track,level,title,target_date,daily_goal,weekly_goal,reminders,steps)
   values(p_uid,p_payload->>'track',p_payload->>'level',trim(p_payload->>'title'),target,daily,weekly,(p_payload->>'reminders')::boolean,p_payload->'steps')
   returning id into plan_id;
 elsif p_op<>'list' then
   plan_id:=(p_payload->>'id')::uuid;
   select * into plan from cs_roadmap.plans where uid=p_uid and id=plan_id for update;
   if not found then raise insufficient_privilege;end if;
   if plan.version is distinct from (p_payload->>'version')::int then raise serialization_failure;end if;
   if p_op='delete' then
     delete from cs_roadmap.plans where uid=p_uid and id=plan_id;
   elsif p_op='settings' then
     update cs_roadmap.plans set title=trim(p_payload->>'title'),target_date=target,daily_goal=daily,weekly_goal=weekly,
       reminders=(p_payload->>'reminders')::boolean,version=version+1,updated_at=now() where uid=p_uid and id=plan_id;
   else
     status:=p_payload->>'status';
     if status is null or status not in ('todo','doing','done') then raise invalid_parameter_value;end if;
     select e.value,(e.ordinality-1)::int into step,step_index from jsonb_array_elements(plan.steps) with ordinality e where e.value->>'id'=p_payload->>'step';
     if not found then raise invalid_parameter_value;end if;
     if step->>'status' is distinct from status then
       step:=jsonb_set(step,'{status}',to_jsonb(status));
       if status='done' and not(step?'completed_on') then
         step:=step||jsonb_build_object('completed_on',d);
         if plan.track<>'custom' then insert into cs_roadmap.learning_log(uid,track,step_id,day) values(p_uid,plan.track,step->>'id',d) on conflict do nothing;end if;
       end if;
       plan.steps:=jsonb_set(plan.steps,array[step_index::text],step);
       update cs_roadmap.plans set steps=plan.steps,version=version+1,updated_at=now() where uid=p_uid and id=plan_id;
       if status='done' then
         select count(*) filter(where e->>'status'='done'), count(*) filter(where e->>'completed_on'=d::text),
           count(*) filter(where (e->>'completed_on')::date between date_trunc('week',d)::date and d)
         into total,completed,week_count from jsonb_array_elements(plan.steps) e;
         if completed>=plan.daily_goal then perform cs_roadmap.notice(p_uid,'daily:'||plan.id||':'||d,'Roadmap daily goal reached','You completed your planned learning topics today. Keep going!');end if;
         if week_count>=plan.weekly_goal then perform cs_roadmap.notice(p_uid,'weekly:'||plan.id||':'||date_trunc('week',d)::date,'Roadmap weekly goal reached','You reached your weekly learning target. Review your next topics in Smart Learning Roadmap.');end if;
         if plan.track<>'custom' and exists(select from cs_console.site_controls where singleton and achievements) then
           for key in select badge from (values
             ('ten-topics',(select count(*)>=10 from cs_roadmap.learning_log where uid=p_uid)),
             ('seven-days',(select count(distinct day)>=7 from cs_roadmap.learning_log where uid=p_uid)),
             ('track-complete',total=jsonb_array_length(plan.steps))) b(badge,eligible) where eligible
           loop
             insert into cs_roadmap.milestones(uid,badge) values(p_uid,key) on conflict do nothing;
             if found then perform cs_roadmap.notice(p_uid,'milestone:'||key,'Learning milestone unlocked','You earned a Smart Learning Roadmap milestone. View your learning achievements.');end if;
           end loop;
         end if;
       end if;
     end if;
   end if;
 end if;
 return jsonb_build_object('today',d,'week_start',date_trunc('week',d)::date,'selected',plan_id,
 'plans',coalesce((select jsonb_agg(to_jsonb(p)-'uid' order by p.created_at,p.id) from cs_roadmap.plans p where p.uid=p_uid),'[]'::jsonb),
 'milestones',case when exists(select from cs_console.site_controls where singleton and achievements) then coalesce((select jsonb_agg(to_jsonb(m)-'uid' order by earned_at) from cs_roadmap.milestones m where m.uid=p_uid),'[]'::jsonb) else '[]'::jsonb end);
end $$;

-- Opt-in, bounded daily reminder. Existing notification scheduler calls this independently.
create or replace function public.cs_roadmap_reminders()
returns integer language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare row_data record; d date:=cs_roadmap.today(); sent int:=0;
begin
 if not pg_try_advisory_xact_lock(90240002::bigint) or (now() at time zone 'Asia/Kolkata')::time<time '19:00'
 or not exists(select from cs_console.site_controls where singleton and notifications and smart_revision and not maintenance) then return 0;end if;
 for row_data in
   select distinct p.uid from cs_roadmap.plans p
   where p.reminders and public.cs_student_allowed(p.uid)
     and not exists(select from public.user_preferences up where up.user_id=p.uid and not up.platform_notifications)
     and exists(select from jsonb_array_elements(p.steps) e where e->>'status'<>'done')
     and (select count(*) from jsonb_array_elements(p.steps) e where e->>'completed_on'=d::text)<p.daily_goal
     and not exists(select from cs_console.notification_events n where n.event_key='roadmap:'||p.uid||':reminder:'||d)
   order by p.uid limit 100
 loop
   if cs_roadmap.notice(row_data.uid,'reminder:'||d,'Your learning plan is ready','Open Smart Learning Roadmap to continue your next topic and daily goal.') then sent:=sent+1;end if;
 end loop;
 return sent;
end $$;

-- Read-only summaries for existing Student Intelligence page, never custom titles,
-- notes, resources or full private plans. Same live AAL2/member checks as V8.3.
create or replace function public.cs_console_roadmap(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare lvl text; d date:=cs_roadmap.today();
begin
 select m.access_level into lvl from cs_console.members m join auth.sessions s on s.user_id=m.uid and s.id=sid
 join auth.users u on u.id=m.uid and u.deleted_at is null
 where m.uid=actor_id and m.enabled and s.aal::text='aal2' and (s.not_after is null or s.not_after>now())
 and not exists(select from cs_console.revoked_sessions r where r.sid=s.id);
 if lvl is null or lvl not in ('SUPER_ADMIN','ADMIN','MODERATOR') then raise insufficient_privilege;end if;
 if op is distinct from 'roadmapSignals' or jsonb_typeof(args->'ids') is distinct from 'array' then raise invalid_parameter_value;end if;
 if jsonb_array_length(args->'ids') not between 1 and 25 then raise invalid_parameter_value;end if;
 return coalesce((select jsonb_agg(to_jsonb(t)) from (
   select u.id,count(distinct p.id) plans,
     coalesce(array_agg(distinct p.track) filter(where p.id is not null),'{}') tracks,
     count(e.value) topics,count(e.value) filter(where e.value->>'status'='done') completed,
     max((e.value->>'completed_on')::date) last_completed,
     count(e.value) filter(where (e.value->>'completed_on')::date>=d-6) recent_completions,
     coalesce(bool_or(p.created_at::date<d-7 and e.value->>'status'<>'done'),false) and
       (max((e.value->>'completed_on')::date) is null or max((e.value->>'completed_on')::date)<d-6) needs_attention
   from cs_console.students u
   left join cs_roadmap.plans p on p.uid=u.id
   left join lateral jsonb_array_elements(p.steps) e on true
   where u.id in (select value::uuid from jsonb_array_elements_text(args->'ids'))
   group by u.id
 ) t),'[]'::jsonb);
end $$;

revoke all on all functions in schema cs_roadmap from public,anon,authenticated,service_role;
revoke all on function public.cs_roadmap_apply(uuid,text,jsonb),public.cs_roadmap_reminders(),public.cs_console_roadmap(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_roadmap_apply(uuid,text,jsonb),public.cs_roadmap_reminders(),public.cs_console_roadmap(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
