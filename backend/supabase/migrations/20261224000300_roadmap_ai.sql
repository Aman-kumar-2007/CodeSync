-- V9.1: private, cached topic material and persistent AI budget. Requires V9.0.
begin;
create table if not exists cs_roadmap.ai_usage (
 uid uuid not null references public.users(id) on delete cascade,
 day date not null, outlines int not null default 0 check(outlines>=0),
 lessons int not null default 0 check(lessons>=0), lease uuid, lease_until timestamptz,
 primary key(uid,day)
);
create table if not exists cs_roadmap.ai_budget (
 day date primary key, calls int not null default 0 check(calls>=0)
);
create table if not exists cs_roadmap.ai_material (
 plan_id uuid not null references cs_roadmap.plans(id) on delete cascade,
 step_id text not null, content jsonb not null check(jsonb_typeof(content)='object' and octet_length(content::text)<=100000),
 created_at timestamptz not null default now(), primary key(plan_id,step_id)
);
alter table cs_roadmap.ai_usage enable row level security;
alter table cs_roadmap.ai_budget enable row level security;
alter table cs_roadmap.ai_material enable row level security;
revoke all on cs_roadmap.ai_usage,cs_roadmap.ai_budget,cs_roadmap.ai_material from public,anon,authenticated,service_role;
-- Only service-role can call. All paid commands require current student eligibility.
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
     if not exists(select from cs_roadmap.ai_usage where uid=p_uid and lease=(p_args->>'lease')::uuid and lease_until>now()) then raise insufficient_privilege;end if;
     if jsonb_typeof(p_args->'content') is distinct from 'object' then raise invalid_parameter_value;end if;
     insert into cs_roadmap.ai_material(plan_id,step_id,content) values(pid,sid,p_args->'content') on conflict do nothing;
   end if;
   select content into material from cs_roadmap.ai_material where plan_id=pid and step_id=sid;
   return jsonb_build_object('content',material);
 end if;
 if p_op='release' then
   update cs_roadmap.ai_usage set lease=null,lease_until=null where uid=p_uid and lease=(p_args->>'lease')::uuid;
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
 if global_calls>=100 or (p_args->>'kind'='outline' and usage.outlines>=2) or (p_args->>'kind'='lesson' and usage.lessons>=20)
 then return jsonb_build_object('denied','quota');end if;
 token:=gen_random_uuid();
 update cs_roadmap.ai_usage set outlines=outlines+case when p_args->>'kind'='outline' then 1 else 0 end,
 lessons=lessons+case when p_args->>'kind'='lesson' then 1 else 0 end,lease=token,lease_until=now()+interval '90 seconds'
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
