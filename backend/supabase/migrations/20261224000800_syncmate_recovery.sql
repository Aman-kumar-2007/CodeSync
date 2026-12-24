-- SyncMate V1.1: preserve partial replies and admit recovery as new paid turns.
-- Apply AFTER 20261224000700_ai_mentor.sql. No usage, settings, or history reset.
begin;
alter table cs_mentor.turns add column if not exists partial_reply text check(length(partial_reply) between 1 and 24000 and octet_length(partial_reply)<=96000);
alter table cs_mentor.turns add column if not exists action text not null default 'message' check(action in ('message','continue','regenerate'));
alter table cs_mentor.turns add column if not exists source_turn uuid;
create or replace function public.cs_mentor_student(p_uid uuid,p_op text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $mentor$
declare d date:=(now() at time zone 'Asia/Kolkata')::date; cfg cs_mentor.settings%rowtype; u cs_mentor.usage%rowtype; t cs_mentor.turns%rowtype; b cs_mentor.budget%rowtype;
 cid uuid; rid uuid; msg text; answer text; history jsonb; finished boolean;
 action_kind text; source cs_mentor.turns%rowtype; prompt_text text; partial_text text;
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
     (select id,request_id,user_text,coalesce(reply,partial_reply) reply,(partial_reply is not null) partial,action,source_turn,case when status='pending' and lease_until<=now() then 'failed' else status end status,created_at from cs_mentor.turns where conversation_id=cid and uid=p_uid order by created_at,id limit 100)x));
 end if;
 if p_op in ('retry','finish') then
   select * into t from cs_mentor.turns where id=(p_args->>'turn')::uuid and uid=p_uid for update;
   if not found or t.status<>'pending' or t.lease_until<=now() then return jsonb_build_object('denied','expired');end if;
   if p_op='finish' then
     if jsonb_typeof(p_args->'success') is distinct from 'boolean' then raise invalid_parameter_value;end if;
     finished:=(p_args->>'success')::boolean;
     answer:=p_args->>'reply';
     if finished and (jsonb_typeof(p_args->'reply') is distinct from 'string' or answer is null or length(trim(answer))=0 or length(answer)>24000 or octet_length(answer)>96000) then raise invalid_parameter_value;end if;
     partial_text:=null;
     if not finished and p_args ? 'partial' and jsonb_typeof(p_args->'partial')='string' then
       partial_text:=p_args->>'partial';
       if length(trim(partial_text))=0 then partial_text:=null;end if;
       if length(partial_text)>24000 or octet_length(partial_text)>96000 then raise invalid_parameter_value;end if;
     end if;
     update cs_mentor.turns set status=case when finished then 'complete' else 'failed' end,reply=case when finished then answer else null end,partial_reply=partial_text where id=t.id and uid=p_uid;
     update cs_mentor.conversations set updated_at=now() where id=t.conversation_id and uid=p_uid;
     if finished then
       update cs_mentor.usage set completed=completed+1 where day=t.day and uid=p_uid;
       update cs_mentor.budget set completed=completed+1 where day=t.day;
     end if;
     return jsonb_build_object('saved',true,'partial',partial_text is not null);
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
 action_kind:=coalesce(p_args->>'action','message');
 if action_kind not in ('message','continue','regenerate') or jsonb_typeof(p_args->'request_id') is distinct from 'string' then raise invalid_parameter_value;end if;
 rid:=(p_args->>'request_id')::uuid; cid:=(p_args->>'conversation_id')::uuid;
 if rid is null then raise invalid_parameter_value;end if;
 if action_kind='message' then
   if p_args ? 'source_turn' or jsonb_typeof(p_args->'message') is distinct from 'string' then raise invalid_parameter_value;end if;
   msg:=trim(p_args->>'message');
   if msg is null or length(msg) not between 1 and 6000 or octet_length(msg)>24000 then raise invalid_parameter_value;end if;
 else
   if cid is null or p_args ? 'message' or jsonb_typeof(p_args->'source_turn') is distinct from 'string' then raise invalid_parameter_value;end if;
 end if;
 if exists(select from cs_mentor.requests where uid=p_uid and request_id=rid) then return jsonb_build_object('denied','duplicate');end if;
 if not cfg.enabled then return jsonb_build_object('denied','paused');end if;
 if exists(select from cs_mentor.turns where uid=p_uid and status='pending' and lease_until>now()) then return jsonb_build_object('denied','busy');end if;
 update cs_mentor.turns set status='failed' where uid=p_uid and status='pending' and lease_until<=now();
 if cid is not null then
   if not exists(select from cs_mentor.conversations where uid=p_uid and id=cid) then raise insufficient_privilege;end if;
   if action_kind<>'message' then
     select * into source from cs_mentor.turns where uid=p_uid and conversation_id=cid order by created_at desc,id desc limit 1;
     if not found or source.id is distinct from (p_args->>'source_turn')::uuid or source.status='pending' then return jsonb_build_object('denied','stale');end if;
     if action_kind='continue' and (source.status<>'failed' or source.partial_reply is null) then return jsonb_build_object('denied','stale');end if;
     msg:=source.user_text;
   end if;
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
   (select id,user_text,reply,created_at from cs_mentor.turns where uid=p_uid and conversation_id=cid and status='complete' and (source.id is null or id<>source.id) order by created_at desc,id desc limit 10)x;
 prompt_text:=msg;
 if action_kind='continue' then
   history:=history||jsonb_build_array(jsonb_build_object('user_text',source.user_text,'reply',right(source.partial_reply,12000)));
   prompt_text:='Continue from the ending of your previous incomplete answer. Do not repeat it; finish the explanation and close any code blocks cleanly.';
 end if;
 insert into cs_mentor.requests(uid,request_id,day) values(p_uid,rid,d);
 insert into cs_mentor.turns(uid,conversation_id,request_id,day,user_text,action,source_turn) values(p_uid,cid,rid,d,msg,action_kind,source.id) returning * into t;
 update cs_mentor.conversations set updated_at=now() where id=cid;
 update cs_mentor.usage set messages=messages+1,calls=calls+1 where day=d and uid=p_uid;
 update cs_mentor.budget set messages=messages+1,calls=calls+1 where day=d;
 delete from cs_mentor.usage where day<d-30;
 delete from cs_mentor.budget where day<d-30;
 delete from cs_mentor.requests where day<d-30;
 return jsonb_build_object('turn',t.id,'conversation',cid,'history',history,'prompt',prompt_text,'user_text',msg,'action',action_kind,'used',u.messages+1,'limit',cfg.daily_messages);
end $mentor$;

revoke all on function public.cs_mentor_student(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_mentor_student(uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
