-- V9.1.1: count successful AI results separately from billable attempts.
-- Apply AFTER 20261224000300_roadmap_ai.sql and before deploying the backend.
begin;
-- Existing outlines/lessons remain attempt counters. Global budget is unchanged.
alter table cs_roadmap.ai_usage
 add column if not exists outline_successes int check(outline_successes>=0),
 add column if not exists lesson_successes int check(lesson_successes>=0),
 add column if not exists lease_kind text check(lease_kind in ('outline','lesson'));
-- Historical failed attempts cannot be distinguished from deleted successful plans.
-- Count surviving AI plans/material for the original IST day, capped by recorded attempts.
-- Only backfill newly added NULL columns; rerunning cannot reset any quotas.
update cs_roadmap.ai_usage u set
 outline_successes=coalesce(u.outline_successes,least(u.outlines,(
   select count(*)::int from cs_roadmap.plans p
   where p.uid=u.uid and (p.created_at at time zone 'Asia/Kolkata')::date=u.day
     and exists(select from jsonb_array_elements(p.steps) e where e->>'ai'='true')
 ))),
 lesson_successes=coalesce(u.lesson_successes,least(u.lessons,(
   select count(*)::int from cs_roadmap.ai_material m join cs_roadmap.plans p on p.id=m.plan_id
   where p.uid=u.uid and (m.created_at at time zone 'Asia/Kolkata')::date=u.day
 )))
where u.outline_successes is null or u.lesson_successes is null;
alter table cs_roadmap.ai_usage
 alter column outline_successes set default 0, alter column outline_successes set not null,
 alter column lesson_successes set default 0, alter column lesson_successes set not null;
-- Keep existing RLS and service-only grants, ownership checks and bounded leases.
create or replace function public.cs_roadmap_ai(p_uid uuid,p_op text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $ai$
declare d date:=cs_roadmap.today(); token uuid; usage cs_roadmap.ai_usage%rowtype;
        pid uuid; sid text; material jsonb; global_calls int;
begin
 if not public.cs_student_allowed(p_uid) or not exists(select from cs_console.students where id=p_uid)
 or not exists(select from cs_console.site_controls where singleton and smart_revision and not maintenance)
 then raise insufficient_privilege;end if;
 if p_op is null or p_op not in ('get','save','reserve','release') or jsonb_typeof(p_args) is distinct from 'object' then raise invalid_parameter_value;end if;
 if p_op in ('get','save') then
   pid:=(p_args->>'id')::uuid;sid:=p_args->>'step';
   if not exists(select from cs_roadmap.plans p where p.id=pid and p.uid=p_uid and exists(select from jsonb_array_elements(p.steps) e where e->>'id'=sid))
   then raise insufficient_privilege;end if;
   if p_op='save' then
     if not exists(select from cs_roadmap.ai_usage where uid=p_uid and lease=(p_args->>'lease')::uuid and lease_until>now() and (lease_kind='lesson' or lease_kind is null)) then raise insufficient_privilege;end if;
     if jsonb_typeof(p_args->'content') is distinct from 'object' then raise invalid_parameter_value;end if;
     insert into cs_roadmap.ai_material(plan_id,step_id,content) values(pid,sid,p_args->'content') on conflict do nothing;
   end if;
   select content into material from cs_roadmap.ai_material where plan_id=pid and step_id=sid;
   return jsonb_build_object('content',material);
 end if;
 if p_op='release' then
   -- Older V9.1 workers omit success; count those conservatively.
   if p_args ? 'success' and jsonb_typeof(p_args->'success') is distinct from 'boolean' then raise invalid_parameter_value;end if;
   perform pg_advisory_xact_lock(90240003::bigint);
   update cs_roadmap.ai_usage set
     outline_successes=outline_successes+case when lease_kind='outline' and coalesce((p_args->>'success')::boolean,true) then 1 else 0 end,
     lesson_successes=lesson_successes+case when lease_kind='lesson' and coalesce((p_args->>'success')::boolean,true) then 1 else 0 end,
     lease=null,lease_until=null,lease_kind=null
   where uid=p_uid and lease=(p_args->>'lease')::uuid;
   return '{}'::jsonb;
 end if;
 if p_args->>'kind' not in ('outline','lesson') or p_args->>'kind' is null then raise invalid_parameter_value;end if;
 -- One transaction serializes reservations across workers, including global budget.
 perform pg_advisory_xact_lock(90240003::bigint);
 if exists(select from cs_roadmap.ai_usage where uid=p_uid and lease_until>now()) then return jsonb_build_object('denied','busy');end if;
 if p_args->>'kind'='outline' and (select count(*) from cs_roadmap.plans where uid=p_uid)>=5 then raise invalid_parameter_value;end if;
 insert into cs_roadmap.ai_usage(uid,day) values(p_uid,d) on conflict do nothing;
 insert into cs_roadmap.ai_budget(day) values(d) on conflict do nothing;
 select * into usage from cs_roadmap.ai_usage where uid=p_uid and day=d;
 select calls into global_calls from cs_roadmap.ai_budget where day=d;
 if (p_args->>'kind'='outline' and usage.outline_successes>=2) or (p_args->>'kind'='lesson' and usage.lesson_successes>=20)
 then return jsonb_build_object('denied','quota');end if;
 if (p_args->>'kind'='outline' and usage.outlines>=6) or (p_args->>'kind'='lesson' and usage.lessons>=40)
 then return jsonb_build_object('denied','attempt_quota');end if;
 if global_calls>=100 then return jsonb_build_object('denied','global_quota');end if;
 token:=gen_random_uuid();
 update cs_roadmap.ai_usage set outlines=outlines+case when p_args->>'kind'='outline' then 1 else 0 end,
 lessons=lessons+case when p_args->>'kind'='lesson' then 1 else 0 end,lease=token,lease_kind=p_args->>'kind',lease_until=now()+interval '90 seconds'
 where uid=p_uid and day=d;
 update cs_roadmap.ai_budget set calls=calls+1 where day=d;
 -- Retain 30 days for budget audit; never retain provider prompt or key.
 delete from cs_roadmap.ai_usage where day<d-30;
 delete from cs_roadmap.ai_budget where day<d-30;
 return jsonb_build_object('lease',token);
end $ai$;
revoke all on function public.cs_roadmap_ai(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_roadmap_ai(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
