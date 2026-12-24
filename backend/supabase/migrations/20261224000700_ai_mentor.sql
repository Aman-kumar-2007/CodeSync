-- CodeSync AI Mentor V1. Separate private history and usage; no changes to roadmap quotas.
begin;
create schema if not exists cs_mentor;
revoke all on schema cs_mentor from public,anon,authenticated,service_role;
create table if not exists cs_mentor.settings(
 singleton boolean primary key default true check(singleton), enabled boolean not null default false,
 daily_messages int not null default 15 check(daily_messages between 1 and 50),
 daily_calls int not null default 30 check(daily_calls between 1 and 150),
 shared_calls int not null default 200 check(shared_calls between 1 and 2000),
 revision bigint not null default 0, check(daily_calls>=daily_messages)
);
insert into cs_mentor.settings(singleton) values(true) on conflict do nothing;
create table if not exists cs_mentor.conversations(
 id uuid primary key default gen_random_uuid(), uid uuid not null references public.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 80),
 updated_at timestamptz not null default now(), unique(id,uid)
);
create index if not exists mentor_conversations_uid on cs_mentor.conversations(uid,updated_at desc);
create table if not exists cs_mentor.turns(
 id uuid primary key default gen_random_uuid(), uid uuid not null references public.users(id) on delete cascade,
 conversation_id uuid not null, request_id uuid not null, day date not null,
 user_text text not null check(length(user_text) between 1 and 6000 and octet_length(user_text)<=24000),
 reply text check(length(reply) between 1 and 24000 and octet_length(reply)<=96000),
 status text not null default 'pending' check(status in ('pending','complete','failed')),
 attempts int not null default 1 check(attempts between 1 and 3),
 lease_until timestamptz not null default now()+interval '90 seconds', created_at timestamptz not null default now(),
 foreign key(conversation_id,uid) references cs_mentor.conversations(id,uid) on delete cascade,
 unique(uid,request_id), check((status='complete')=(reply is not null))
);
create index if not exists mentor_turns_conversation on cs_mentor.turns(conversation_id,created_at,id);
create index if not exists mentor_turns_uid_pending on cs_mentor.turns(uid,lease_until) where status='pending';
-- Idempotency survives conversation deletion within the existing 30-day accounting window.
create table if not exists cs_mentor.requests(
 uid uuid not null references public.users(id) on delete cascade, request_id uuid not null, day date not null,
 primary key(uid,request_id)
);
create table if not exists cs_mentor.usage(
 day date not null,uid uuid not null references public.users(id) on delete cascade,
 messages int not null default 0,calls int not null default 0,completed int not null default 0,
 primary key(day,uid)
);
create table if not exists cs_mentor.budget(day date primary key,calls int not null default 0,messages int not null default 0,completed int not null default 0);
alter table cs_mentor.settings enable row level security;
alter table cs_mentor.conversations enable row level security;
alter table cs_mentor.turns enable row level security;
alter table cs_mentor.requests enable row level security;
alter table cs_mentor.usage enable row level security;
alter table cs_mentor.budget enable row level security;
revoke all on all tables in schema cs_mentor from public,anon,authenticated,service_role;

create or replace function public.cs_mentor_student(p_uid uuid,p_op text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $mentor$
declare d date:=(now() at time zone 'Asia/Kolkata')::date; cfg cs_mentor.settings%rowtype; u cs_mentor.usage%rowtype; t cs_mentor.turns%rowtype; b cs_mentor.budget%rowtype;
 cid uuid; rid uuid; msg text; answer text; history jsonb; finished boolean;
begin
 if not public.cs_student_allowed(p_uid) or not exists(select from cs_console.students where id=p_uid)
 or not exists(select from cs_console.site_controls where singleton and not maintenance) then raise insufficient_privilege;end if;
 if p_op is null or p_op not in ('list','history','delete','start','retry','finish') or jsonb_typeof(p_args) is distinct from 'object' then raise invalid_parameter_value;end if;
 -- Serializes admissions, retries, settlements, deletion and config writes across backend instances.
 perform pg_advisory_xact_lock(90240007::bigint);
 select * into cfg from cs_mentor.settings where singleton;
 if p_op='list' then
   select * into u from cs_mentor.usage where day=d and uid=p_uid;
   return jsonb_build_object('enabled',cfg.enabled,'limit',cfg.daily_messages,'used',coalesce(u.messages,0),'callLimit',cfg.daily_calls,'calls',coalesce(u.calls,0),'today',d,
    'conversations',(select coalesce(jsonb_agg(x order by x.updated_at desc),'[]'::jsonb) from (select id,title,updated_at from cs_mentor.conversations where uid=p_uid order by updated_at desc limit 50)x));
 end if;
 if p_op in ('history','delete') then
   cid:=(p_args->>'id')::uuid;
   if not exists(select from cs_mentor.conversations where id=cid and uid=p_uid) then raise insufficient_privilege;end if;
   if p_op='delete' then
     if exists(select from cs_mentor.turns where conversation_id=cid and status='pending' and lease_until>now()) then return jsonb_build_object('denied','busy');end if;
     delete from cs_mentor.conversations where id=cid and uid=p_uid;
     return '{}'::jsonb;
   end if;
   return jsonb_build_object('turns',(select coalesce(jsonb_agg(x order by x.created_at,x.id),'[]'::jsonb) from
     (select id,request_id,user_text,reply,case when status='pending' and lease_until<=now() then 'failed' else status end status,created_at from cs_mentor.turns where conversation_id=cid and uid=p_uid order by created_at,id limit 100)x));
 end if;
 if p_op in ('retry','finish') then
   select * into t from cs_mentor.turns where id=(p_args->>'turn')::uuid and uid=p_uid for update;
   if not found or t.status<>'pending' or t.lease_until<=now() then return jsonb_build_object('denied','expired');end if;
   if p_op='finish' then
     if jsonb_typeof(p_args->'success') is distinct from 'boolean' then raise invalid_parameter_value;end if;
     finished:=(p_args->>'success')::boolean;
     answer:=p_args->>'reply';
     if finished and (jsonb_typeof(p_args->'reply') is distinct from 'string' or answer is null or length(trim(answer))=0 or length(answer)>24000 or octet_length(answer)>96000) then raise invalid_parameter_value;end if;
     update cs_mentor.turns set status=case when finished then 'complete' else 'failed' end,reply=case when finished then answer else null end where id=t.id and uid=p_uid;
     update cs_mentor.conversations set updated_at=now() where id=t.conversation_id and uid=p_uid;
     if finished then
       update cs_mentor.usage set completed=completed+1 where day=t.day and uid=p_uid;
       update cs_mentor.budget set completed=completed+1 where day=t.day;
     end if;
     return jsonb_build_object('saved',true);
   end if;
   if not cfg.enabled then return jsonb_build_object('denied','paused');end if;
   if t.day<>d or t.attempts>=3 or t.lease_until<=now()+interval '25 seconds' then return jsonb_build_object('denied','expired');end if;
   select * into u from cs_mentor.usage where day=d and uid=p_uid;
   select * into b from cs_mentor.budget where day=d;
   if u.calls is null or u.calls>=cfg.daily_calls then return jsonb_build_object('denied','calls');end if;
   if b.calls is null or b.calls>=cfg.shared_calls then return jsonb_build_object('denied','shared');end if;
   update cs_mentor.turns set attempts=attempts+1 where id=t.id and uid=p_uid;
   update cs_mentor.usage set calls=calls+1 where day=d and uid=p_uid;
   update cs_mentor.budget set calls=calls+1 where day=d;
   return jsonb_build_object('turn',t.id);
 end if;
 -- Start: never trust client-provided history, message roles, limits or user identifiers.
 if jsonb_typeof(p_args->'message') is distinct from 'string' or jsonb_typeof(p_args->'request_id') is distinct from 'string' then raise invalid_parameter_value;end if;
 rid:=(p_args->>'request_id')::uuid; cid:=(p_args->>'conversation_id')::uuid; msg:=trim(p_args->>'message');
 if rid is null or msg is null or length(msg) not between 1 and 6000 or octet_length(msg)>24000 then raise invalid_parameter_value;end if;
 if exists(select from cs_mentor.requests where uid=p_uid and request_id=rid) then return jsonb_build_object('denied','duplicate');end if;
 if not cfg.enabled then return jsonb_build_object('denied','paused');end if;
 if exists(select from cs_mentor.turns where uid=p_uid and status='pending' and lease_until>now()) then return jsonb_build_object('denied','busy');end if;
 update cs_mentor.turns set status='failed' where uid=p_uid and status='pending' and lease_until<=now();
 if cid is not null then
   if not exists(select from cs_mentor.conversations where uid=p_uid and id=cid) then raise insufficient_privilege;end if;
   if (select count(*) from cs_mentor.turns where conversation_id=cid)>=100 then return jsonb_build_object('denied','history_limit');end if;
 elsif (select count(*) from cs_mentor.conversations where uid=p_uid)>=50 then return jsonb_build_object('denied','history_limit');end if;
 insert into cs_mentor.usage(day,uid) values(d,p_uid) on conflict do nothing;
 insert into cs_mentor.budget(day) values(d) on conflict do nothing;
 select * into u from cs_mentor.usage where day=d and uid=p_uid;
 select * into b from cs_mentor.budget where day=d;
 if u.messages>=cfg.daily_messages then return jsonb_build_object('denied','messages');end if;
 if u.calls>=cfg.daily_calls then return jsonb_build_object('denied','calls');end if;
 if b.calls>=cfg.shared_calls then return jsonb_build_object('denied','shared');end if;
 if cid is null then insert into cs_mentor.conversations(uid,title) values(p_uid,left(regexp_replace(msg,'[[:space:]]+',' ','g'),80)) returning id into cid;end if;
 select coalesce(jsonb_agg(x order by x.created_at,x.id),'[]'::jsonb) into history from
   (select id,user_text,reply,created_at from cs_mentor.turns where uid=p_uid and conversation_id=cid and status='complete' order by created_at desc,id desc limit 10)x;
 insert into cs_mentor.requests(uid,request_id,day) values(p_uid,rid,d);
 insert into cs_mentor.turns(uid,conversation_id,request_id,day,user_text) values(p_uid,cid,rid,d,msg) returning * into t;
 update cs_mentor.conversations set updated_at=now() where id=cid;
 update cs_mentor.usage set messages=messages+1,calls=calls+1 where day=d and uid=p_uid;
 update cs_mentor.budget set messages=messages+1,calls=calls+1 where day=d;
 delete from cs_mentor.usage where day<d-30;
 delete from cs_mentor.budget where day<d-30;
 delete from cs_mentor.requests where day<d-30;
 return jsonb_build_object('turn',t.id,'conversation',cid,'history',history,'used',u.messages+1,'limit',cfg.daily_messages);
end $mentor$;

create or replace function public.cs_console_mentor(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $admin$
declare cfg cs_mentor.settings%rowtype; d date:=(now() at time zone 'Asia/Kolkata')::date; old_config jsonb;
begin
 if not exists(select from cs_console.members m join auth.sessions s on s.user_id=m.uid and s.id=cs_console_mentor.sid
 join auth.users u on u.id=m.uid and u.deleted_at is null where m.uid=actor_id and m.enabled and m.access_level='SUPER_ADMIN'
 and s.aal::text='aal2' and (s.not_after is null or s.not_after>now()) and not exists(select from cs_console.revoked_sessions r where r.sid=s.id)) then raise insufficient_privilege;end if;
 if op is null or op not in ('mentorSettings','saveMentorSettings') or jsonb_typeof(args) is distinct from 'object' then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(90240007::bigint);
 select * into cfg from cs_mentor.settings where singleton;
 if op='saveMentorSettings' then
   if (args->>'revision')::bigint is distinct from cfg.revision then raise exception 'Settings changed' using errcode='40001';end if;
   if jsonb_typeof(args->'enabled') is distinct from 'boolean' or coalesce(length(trim(args->>'reason')),0) not between 5 and 180 then raise invalid_parameter_value;end if;
   if coalesce((args->>'daily_messages')::int,0) not between 1 and 50 or coalesce((args->>'daily_calls')::int,0) not between 1 and 150 or coalesce((args->>'shared_calls')::int,0) not between 1 and 2000 or (args->>'daily_calls')::int<(args->>'daily_messages')::int then raise invalid_parameter_value;end if;
   old_config:=to_jsonb(cfg)-'singleton';
   update cs_mentor.settings set enabled=(args->>'enabled')::boolean,daily_messages=(args->>'daily_messages')::int,daily_calls=(args->>'daily_calls')::int,shared_calls=(args->>'shared_calls')::int,revision=cfg.revision+1 where singleton returning * into cfg;
   insert into cs_console.events(actor,action,details) values(actor_id,'MENTOR_SETTINGS',jsonb_build_object('before',old_config,'after',to_jsonb(cfg)-'singleton','reason',args->>'reason'));
 end if;
 return (to_jsonb(cfg)-'singleton')||jsonb_build_object('today',d,'activeStudents',(select count(*) from cs_mentor.usage where day=d and messages>0),
 'days',(select coalesce(jsonb_agg(x order by x.day),'[]'::jsonb) from (select day,messages,calls,completed from cs_mentor.budget where day between d-6 and d)x));
end $admin$;
revoke all on function public.cs_mentor_student(uuid,text,jsonb),public.cs_console_mentor(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_mentor_student(uuid,text,jsonb),public.cs_console_mentor(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
