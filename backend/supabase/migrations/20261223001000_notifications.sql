-- V8.6: reuse the existing inbox; no changes to authentication or admin roles.
begin;
alter table public.user_preferences add column if not exists platform_notifications boolean not null default true;
alter table public.notification_recipients add column if not exists hidden boolean not null default false;
grant select,insert,update on public.user_preferences to service_role;
-- All inbox mutations now go via authenticated server routes or existing admin RPC.
revoke insert,update,delete,truncate on public.notifications,public.notification_recipients from public,anon,authenticated;
create index if not exists cs_notification_rating_recent on public.rating_history(created_at,user_id,contest_id);
-- Existing Smart Revision scheduler has its own uid/key dedupe. Enforce delivery
-- preference at INSERT time as well, including a change during a claimed job.
create or replace function cs_console.guard_revision_notice() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if not public.cs_student_allowed(new.uid)
 or not exists(select from cs_console.site_controls where singleton and notifications and smart_revision and not maintenance)
 or exists(select from public.user_preferences where user_id=new.uid and platform_notifications=false)
 then return null;end if;
 return new;
end $$;
revoke all on function cs_console.guard_revision_notice() from public,anon,authenticated,service_role;
do $$begin
 if to_regclass('public.sr_notices') is not null then
  execute 'drop trigger if exists cs_guard_revision_notice on public.sr_notices';
  execute 'create trigger cs_guard_revision_notice before insert on public.sr_notices for each row execute function cs_console.guard_revision_notice()';
 end if;
end$$;
create index if not exists cs_inbox_visible on public.notification_recipients(user_id,created_at desc,id) where not hidden;
create index if not exists cs_inbox_unread on public.notification_recipients(user_id) where not hidden and not is_read;
-- Private delivery keys persist even if a student clears their inbox.
create table if not exists cs_console.notification_events (
 event_key text primary key, created_at timestamptz not null default now()
);
create table if not exists cs_console.notification_rank (
 uid uuid primary key references public.users(id) on delete cascade, rank bigint not null
);
create table if not exists cs_console.notification_schedule (
 singleton boolean primary key default true check(singleton),
 installed timestamptz not null default now(),
 next_rank timestamptz not null default now()
);
insert into cs_console.notification_schedule default values on conflict do nothing;
alter table cs_console.notification_events enable row level security;
alter table cs_console.notification_rank enable row level security;
alter table cs_console.notification_schedule enable row level security;
revoke all on cs_console.notification_events,cs_console.notification_rank,cs_console.notification_schedule from public,anon,authenticated,service_role;

-- Shared audience used by existing AAL2-protected admin preview, notify and banners.
-- Never expose opted-out or suspended users to a platform campaign.
create or replace function cs_console.audience(a text,k text) returns table(uid uuid)
language sql stable set search_path=pg_catalog,pg_temp as $$
 select u.id from cs_console.students u left join public.user_preferences p on p.user_id=u.id
 where public.cs_student_allowed(u.id) and coalesce(p.platform_notifications,true)
 and (a='all' or (a='student' and u.id::text=k)
 or (a='platform' and exists(select from public.platform_accounts pa where pa.user_id=u.id and pa.verification_status::text='VERIFIED' and pa.platform::text=k))
 or (a='badge' and exists(select from public.cs_merits b where b.uid=u.id and b.badge=k)))
$$;
revoke all on function cs_console.audience(text,text) from public,anon,authenticated,service_role;

-- A transaction claims the event before writing any inbox rows. A failure rolls both back.
-- Null recipient means all eligible students. Type is the existing enum.
create or replace function cs_console.emit_notification(event_key text, kind public.notification_type, heading text, body text, recipient uuid default null)
returns integer language plpgsql set search_path=pg_catalog,pg_temp as $$
declare msg uuid; qty integer;
begin
 if kind::text not in ('CONTEST','LEADERBOARD') or length(heading) not between 1 and 160 or length(body) not between 1 and 1000 then raise invalid_parameter_value; end if;
 insert into cs_console.notification_events values(event_key,now()) on conflict do nothing;
 if not found then return 0;end if;
 insert into public.notifications(title,message,type) values(heading,body,kind) returning id into msg;
 insert into public.notification_recipients(notification_id,user_id)
 select msg,u.id from cs_console.students u left join public.user_preferences p on p.user_id=u.id
 where (recipient is null or u.id=recipient) and public.cs_student_allowed(u.id)
 and case when kind::text='CONTEST' then coalesce(p.contest_notifications,true) else coalesce(p.leaderboard_notifications,true) end;
 get diagnostics qty=row_count;
 if qty=0 then delete from public.notifications where id=msg;end if;
 return qty;
end $$;
revoke all on function cs_console.emit_notification(text,public.notification_type,text,text,uuid) from public,anon,authenticated,service_role;

-- Only trusted backend jobs may supply a fresh contest feed. Timing is checked in DB.
create or replace function public.cs_notification_tick(p_contests jsonb default '[]'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare item jsonb; platform text; name text; external_id text; starts timestamptz; window_key text; n integer:=0; row_data record; ready timestamptz; installed_at timestamptz;
begin
 if jsonb_typeof(p_contests) is distinct from 'array' or jsonb_array_length(p_contests)>100 then raise invalid_parameter_value;end if;
 if not pg_try_advisory_xact_lock(860026::bigint) then return jsonb_build_object('busy',true);end if;
 if not exists(select from cs_console.site_controls where singleton and notifications and not maintenance) then return jsonb_build_object('paused',true);end if;
 for item in select value from jsonb_array_elements(p_contests) loop
  platform:=item->>'platform'; name:=left(trim(item->>'name'),140); external_id:=item->>'externalContestId';
  if platform is null or platform not in ('LEETCODE','CODEFORCES') or coalesce(length(name),0)=0 or coalesce(length(external_id),0) not between 1 and 200 or not exists(select from cs_console.site_controls where singleton and case when platform='LEETCODE' then leetcode else codeforces end) then continue;end if;
  starts:=(item->>'startTime')::timestamptz;
  if starts is null or starts<=now() or starts>now()+interval '24 hours' then continue;end if;
  window_key:=case when starts<=now()+interval '1 hour' then '1h' else '24h' end;
  n:=n+cs_console.emit_notification('contest:'||platform||':'||external_id||':'||extract(epoch from starts)::bigint||':'||window_key,'CONTEST',case when window_key='1h' then 'Contest starting soon' else 'Upcoming contest' end,
   name||' starts '||to_char(starts at time zone 'Asia/Kolkata','DD Mon, HH24:MI')||' IST ('||platform||').');
 end loop;
 select next_rank,installed into ready,installed_at from cs_console.notification_schedule where singleton;
 -- Use the same rank source as the student leaderboard. The first observation is a baseline.
 if ready<=now() and exists(select from cs_console.site_controls where singleton and leaderboard) then
  for row_data in select l."userId"::uuid uid,l.rank::bigint new_rank,r.rank old_rank
   from public.cs_leaderboard_v3() l join cs_console.students u on u.id=l."userId"::uuid
   left join cs_console.notification_rank r on r.uid=u.id
   where l.rank>0 and public.cs_student_allowed(u.id)
  loop
   if row_data.old_rank is not null and row_data.old_rank<>row_data.new_rank then
    n:=n+cs_console.emit_notification('rank:'||row_data.uid||':'||gen_random_uuid(),'LEADERBOARD',
     case when row_data.new_rank<row_data.old_rank then 'Your global rank improved' else 'Your global rank changed' end,
     'Your CodeSync rank moved from #'||row_data.old_rank||' to #'||row_data.new_rank||'.',row_data.uid);
   end if;
   insert into cs_console.notification_rank values(row_data.uid,row_data.new_rank) on conflict(uid) do update set rank=excluded.rank where notification_rank.rank is distinct from excluded.rank;
  end loop;
  update cs_console.notification_schedule set next_rank=now()+interval '1 hour' where singleton;
 end if;
 -- Only real, newly synced, recent rating results; never invent contest participation.
 for row_data in select distinct on (h.user_id,h.contest_id) h.user_id,h.contest_id,h.rating_after,h.rating_change,c.name
   from public.rating_history h join public.contests c on c.id=h.contest_id
   join cs_console.students u on u.id=h.user_id
   where h.created_at>=installed_at and c.start_time between now()-interval '14 days' and now()
   and public.cs_student_allowed(h.user_id)
   and exists(select from cs_console.site_controls where singleton and case c.platform::text when 'LEETCODE' then leetcode when 'CODEFORCES' then codeforces else false end)
   and not exists(select from cs_console.notification_events e where e.event_key='result:'||h.user_id||':'||h.contest_id)
   order by h.user_id,h.contest_id,h.updated_at desc limit 500
 loop
  n:=n+cs_console.emit_notification('result:'||row_data.user_id||':'||row_data.contest_id,'CONTEST','Contest result available',
    left(row_data.name,140)||': rating '||row_data.rating_after||' ('||case when row_data.rating_change>=0 then '+' else '' end||row_data.rating_change||').',row_data.user_id);
 end loop;
 return jsonb_build_object('delivered',n);
end $$;
revoke all on function public.cs_notification_tick(jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_notification_tick(jsonb) to service_role;

-- A single server-side inbox transaction gives exact unread totals, bounded recent rows,
-- ownership checks for every action and consistent Smart Revision status handling.
create or replace function public.cs_inbox(p_uid uuid,p_action text,p_id text default null,p_offset integer default 0)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare normal_rows jsonb:='[]'; revision_rows jsonb:='[]'; items jsonb; unread bigint:=0; total bigint:=0; n bigint:=0; m bigint:=0; changed integer; has_revision boolean:=to_regclass('public.sr_notices') is not null;
begin
 if p_uid is null or not public.cs_student_allowed(p_uid) or not exists(select from cs_console.site_controls where singleton and notifications and not maintenance) then raise insufficient_privilege;end if;
 if p_offset is null or p_offset<0 or p_offset>100000 then raise invalid_parameter_value;end if;
 if p_action='read' then
  if p_id is null or length(p_id)>80 then raise invalid_parameter_value;end if;
  if left(p_id,3)='sr-' and has_revision then
   update public.sr_notices set seen=true where uid=p_uid and id::text=substr(p_id,4) and not hidden;
  else
   update public.notification_recipients set is_read=true,read_at=coalesce(read_at,now()) where user_id=p_uid and id::text=p_id and not hidden;
  end if;
  get diagnostics changed=row_count;
  if changed=0 then raise invalid_parameter_value;end if;
 elsif p_action in ('read-all','clear') then
  update public.notification_recipients set is_read=case when p_action='clear' then is_read else true end,read_at=case when p_action='clear' then read_at else coalesce(read_at,now()) end,hidden=(p_action='clear' or hidden) where user_id=p_uid and not hidden;
  if has_revision then update public.sr_notices set seen=case when p_action='clear' then seen else true end,hidden=(p_action='clear' or hidden) where uid=p_uid and not hidden;end if;
 elsif p_action<>'list' or p_action is null then raise invalid_parameter_value;end if;
 select count(*),count(*) filter(where not is_read) into total,unread from public.notification_recipients where user_id=p_uid and not hidden;
 if has_revision then
  select count(*),count(*) filter(where not seen) into n,m from public.sr_notices where uid=p_uid and not hidden;
  select coalesce(jsonb_agg(to_jsonb(t)),'[]') into revision_rows from (
   select 'sr-'||id::text id,'REVISION' type,title,message description,seen "isRead",created "createdAt"
   from public.sr_notices where uid=p_uid and not hidden order by created desc,id limit p_offset+100) t;
 end if;
 select coalesce(jsonb_agg(to_jsonb(t)),'[]') into normal_rows from (
  select r.id,r.notification_id "notificationId",a.type,a.title,a.message description,r.is_read "isRead",r.read_at "readAt",r.created_at "createdAt"
  from public.notification_recipients r join public.notifications a on a.id=r.notification_id
  where r.user_id=p_uid and not r.hidden order by r.created_at desc,r.id limit p_offset+100) t;
 select coalesce(jsonb_agg(v order by (v->>'createdAt')::timestamptz desc,v->>'id'),'[]') into items from (
  select v from jsonb_array_elements(normal_rows||revision_rows) as e(v) order by (v->>'createdAt')::timestamptz desc,v->>'id' offset p_offset limit 100) q;
 return jsonb_build_object('notifications',items,'unreadCount',unread+m,'totalCount',total+n,'offset',p_offset);
end $$;
revoke all on function public.cs_inbox(uuid,text,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.cs_inbox(uuid,text,text,integer) to service_role;
notify pgrst,'reload schema';
commit;
