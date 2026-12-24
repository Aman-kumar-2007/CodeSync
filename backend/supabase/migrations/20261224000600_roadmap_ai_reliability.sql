-- V10.2: charge retries and validation repairs to the ORIGINAL lease.
-- Apply after 20261224000500_roadmap_ai_repair.sql, before deploying V10.2.
-- At most two supplementary calls total, at most one validation repair.
-- No plan, material, success counter, quota, or lease reset.
begin;
alter table cs_roadmap.ai_usage add column if not exists retry_count smallint not null default 0 check (retry_count between 0 and 2);
create or replace function public.cs_roadmap_ai(p_uid uuid,p_op text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $ai$
declare d date:=cs_roadmap.today(); token uuid; usage cs_roadmap.ai_usage%rowtype;
        pid uuid; sid text; material jsonb; global_calls int;
begin
 if not public.cs_student_allowed(p_uid) or not exists(select from cs_console.students where id=p_uid)
 or not exists(select from cs_console.site_controls where singleton and smart_revision and not maintenance)
 then raise insufficient_privilege;end if;
 if p_op is null or p_op not in ('get','save','reserve','release','repair','retry') or jsonb_typeof(p_args) is distinct from 'object' then raise invalid_parameter_value;end if;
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
     lease=null,lease_until=null,lease_kind=null,repair_used=false,retry_count=0
   where uid=p_uid and lease=(p_args->>'lease')::uuid;
   return '{}'::jsonb;
 end if;
 if p_args->>'kind' not in ('outline','lesson') or p_args->>'kind' is null then raise invalid_parameter_value;end if;
 -- One transaction serializes reservations across workers, including global budget.
 perform pg_advisory_xact_lock(90240003::bigint);
 if p_op in ('repair','retry') then
   -- The same account, IST day, kind, and still-active lease are mandatory.
   select * into usage from cs_roadmap.ai_usage where uid=p_uid and day=d
     and lease=(p_args->>'lease')::uuid and lease_kind=p_args->>'kind';
   if not found or usage.lease_until is null or usage.lease_until<=now()+interval '28 seconds'
     then return jsonb_build_object('denied','lease_expired');end if;
   if p_op='repair' and usage.repair_used then return jsonb_build_object('denied','repair_used');end if;
   if usage.retry_count+(case when usage.repair_used then 1 else 0 end)>=2 then return jsonb_build_object('denied','retry_used');end if;
   select calls into global_calls from cs_roadmap.ai_budget where day=d;
   if global_calls is null then return jsonb_build_object('denied','global_quota');end if;
   if (p_args->>'kind'='outline' and usage.outline_successes>=2) or (p_args->>'kind'='lesson' and usage.lesson_successes>=20)
     then return jsonb_build_object('denied','quota');end if;
   if (p_args->>'kind'='outline' and usage.outlines>=6) or (p_args->>'kind'='lesson' and usage.lessons>=40)
     then return jsonb_build_object('denied','attempt_quota');end if;
   if global_calls>=100 then return jsonb_build_object('denied','global_quota');end if;
   update cs_roadmap.ai_usage set outlines=outlines+case when lease_kind='outline' then 1 else 0 end,
     lessons=lessons+case when lease_kind='lesson' then 1 else 0 end,
     repair_used=repair_used or p_op='repair',retry_count=retry_count+case when p_op='retry' then 1 else 0 end
     where uid=p_uid and day=d;
   update cs_roadmap.ai_budget set calls=calls+1 where day=d;
   -- Do not extend the lease or increment successful generation counters.
   return jsonb_build_object('lease',usage.lease);
 end if;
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
 lessons=lessons+case when p_args->>'kind'='lesson' then 1 else 0 end,lease=token,lease_kind=p_args->>'kind',repair_used=false,retry_count=0,lease_until=now()+interval '90 seconds'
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
