begin;
create table if not exists cs_console.special(
 id text primary key default ('custom-'||gen_random_uuid()::text),
 name text not null check(length(name) between 3 and 60),
 description text not null check(length(description) between 5 and 240),
 rarity text not null check(rarity in ('Rare','Epic','Legendary','Exclusive')),
 icon text not null check(icon in ('medal','trophy','branch','code')),
 created timestamptz not null default now());
create unique index if not exists special_name on cs_console.special(lower(name));
create table if not exists cs_console.preferences(
 singleton boolean primary key default true check(singleton),
 awards boolean not null default true, feedback boolean not null default true,
 hours integer not null default 12 check(hours in (6,12,24,48)));
insert into cs_console.preferences default values on conflict do nothing;
create table if not exists cs_console.tickets(
 id uuid primary key default gen_random_uuid(),uid uuid not null references auth.users on delete cascade,
 kind text not null check(kind in ('Bug','Feedback','Support')),
 body text not null check(length(body) between 10 and 800),
 state text not null default 'Open' check(state in ('Open','In progress','Resolved')),
 created timestamptz not null default now());
create index if not exists ticket_by_student on cs_console.tickets(uid,created desc);
alter table cs_console.tickets enable row level security;
alter table cs_console.preferences enable row level security;
alter table cs_console.special enable row level security;
revoke all on cs_console.tickets,cs_console.preferences,cs_console.special from public,anon,authenticated,service_role;
create or replace function public.cs_feedback(category text, message text) returns void language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare student uuid:=auth.uid();
begin
 if not exists(select from cs_console.students where id=student) or not (select feedback from cs_console.preferences) then raise insufficient_privilege; end if;
 perform pg_advisory_xact_lock(hashtextextended(student::text,5));
 if (select count(*) from cs_console.tickets where uid=student and created>now()-interval '1 hour')>=3 then raise exception 'Hourly limit' using errcode='P0001';end if;
 insert into cs_console.tickets(uid,kind,body) values(student,category,trim(message));
end $$;
revoke all on function public.cs_feedback(text,text) from public,anon;
grant execute on function public.cs_feedback(text,text) to authenticated;
create or replace function public.cs_special_catalog(keys_list text[]) returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'description',description,'rarity',rarity,'icon',icon,'group','Special','metric','special','goal',1,'custom',true) order by created desc),'[]')
 from cs_console.special where keys_list is null or id=any(keys_list)
$$;
revoke all on function public.cs_special_catalog(text[]) from public,anon,authenticated;
grant execute on function public.cs_special_catalog(text[]) to service_role;
create or replace function cs_console.audience(a text, k text) returns table(uid uuid)
language sql stable set search_path=pg_catalog,pg_temp as $$
 select u.id from cs_console.students u where
 a='all' or (a='student' and u.id::text=k)
 or (a='platform' and exists(select from public.platform_accounts p where p.user_id=u.id and p.verification_status::text='VERIFIED' and p.platform::text=k))
 or (a='badge' and exists(select from public.cs_merits b where b.uid=u.id and b.badge=k))
$$;
revoke all on function cs_console.audience(text,text) from public,anon,authenticated,service_role;
create or replace function public.cs_console_v5(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 prefs cs_console.preferences%rowtype; lvl text; result jsonb; target_id uuid; msg_id uuid; qty int;
 a text:=args->>'audience'; k text:=args->>'key'; p_start timestamptz; p_end timestamptz;
 days_back int:=coalesce((args->>'days')::int,30);
 first_day date:=(now() at time zone 'Asia/Kolkata')::date-days_back+1;
 term text:=lower(coalesce(args->>'search','')); page_no int:=coalesce((args->>'page')::int,1);
begin
 select m.access_level into lvl from cs_console.members m
 join auth.sessions s on s.user_id=m.uid and s.id=sid
 join auth.users au on au.id=m.uid and au.deleted_at is null
 where m.uid=actor_id and m.enabled and (s.not_after is null or s.not_after>now()) and s.aal::text='aal2';
 if lvl is null or (lvl='MODERATOR' and op<>'talent') then raise insufficient_privilege; end if;
 select * into prefs from cs_console.preferences;
 if op in ('settings','configure','security') and lvl<>'SUPER_ADMIN' then raise insufficient_privilege;end if;
 if op='settings' then return to_jsonb(prefs); 
 elsif op='configure' then
  update cs_console.preferences set hours=(args->>'hours')::int,feedback=(args->>'feedback')::boolean,awards=(args->>'awards')::boolean;
 elsif op='security' then
  return jsonb_build_object('roles',(select jsonb_agg(t) from (select access_level,enabled,count(*) n from cs_console.members group by 1,2) t),
  'changes',(select coalesce(jsonb_agg(t),'[]') from (select action,at_time,actor,target from cs_console.events where action in ('CHANGE_ACCESS','CONFIGURE','REVOKE','CREATEBADGE','GRANT') order by seq desc limit 12)t));
 elsif op='health' then
  return jsonb_build_object('dbTime',clock_timestamp(),'hours',prefs.hours,
   'open',(select count(*) from cs_console.tickets t join cs_console.students u on u.id=t.uid where state<>'Resolved'),
   'flagged',(select count(*) from cs_console.reviews r join cs_console.students u on u.id=r.uid where flagged),
   'providers',(select coalesce(jsonb_agg(t),'[]') from (select p.platform::text provider,count(*) total,
    count(*) filter(where last_synced_at is null or last_synced_at<now()-make_interval(hours=>prefs.hours)) late,max(last_synced_at) latest
    from public.platform_accounts p join cs_console.students u on u.id=p.user_id where p.verification_status::text='VERIFIED' group by 1 order by 1)t));
 elsif op='tickets' then
  return (select coalesce(jsonb_agg(t),'[]') from (select b.id,b.kind,b.body,b.state,b.created,u.username from cs_console.tickets b join cs_console.students u on u.id=b.uid
  where (term='' or lower(b.state)=term) order by b.created desc,b.id limit 25 offset (page_no-1)*25)t);
 elsif op='triage' then
  update cs_console.tickets set state=args->>'state' where id=(args->>'id')::uuid;
  if not found then raise invalid_parameter_value;end if;
 elsif op='rewind' then
  return (with days as (select activity_date,count(distinct user_id) n from cs_console.activity
   where activity_date between date_trunc('year',first_day+days_back-1)::date and first_day+days_back-1
   and (problem_count>0 or contribution_count>0 or submission_count>0 or contest_count>0) group by 1)
   select jsonb_build_object('year',extract(year from first_day+days_back-1),'days',count(*),'sessions',coalesce(sum(n),0),
   'best',(select activity_date from days order by n desc,activity_date limit 1),'peak',coalesce(max(n),0),
   'months',(select coalesce(jsonb_agg(t),'[]') from (select extract(month from activity_date) m,sum(n) n from days group by 1 order by 1)t)) from days);
 elsif op='createbadge' then
  if not prefs.awards then raise insufficient_privilege;end if;
  insert into cs_console.special(name,description,rarity,icon) values(trim(args->>'name'),trim(args->>'description'),args->>'rarity',args->>'icon') returning id into k;
  args:=jsonb_build_object('key',k);
 elsif op in ('grant','revoke') then
  target_id:=(args->>'uid')::uuid;
  if not exists(select from cs_console.students where id=target_id) or not exists(select from cs_console.special where id=k)
   or coalesce(length(trim(args->>'reason')),0) not between 5 and 180 then raise invalid_parameter_value;end if;
  if op='grant' then
   if not prefs.awards then raise insufficient_privilege;end if;
   if not exists(select from public.cs_merit_profiles where uid=target_id) then
    perform public.cs_merit_action(target_id,'collect',args->'catalog');
   end if;
   insert into public.cs_merits(uid,badge) values(target_id,k);
  else
   perform 1 from public.cs_merit_profiles where uid=target_id for update;
   delete from public.cs_merits where uid=target_id and badge=k;
   if not found then raise invalid_parameter_value;end if;
   update public.cs_merit_profiles set featured=array_remove(featured,k),version=version+1 where uid=target_id and k=any(featured);
  end if;
  args:=args-'catalog'-'uid';
 elsif op='badges' then
  return jsonb_build_object('custom',public.cs_special_catalog(null),'awards',prefs.awards,'counts',
    (select coalesce(jsonb_agg(t),'[]') from (select b.badge,count(*) holders,max(b.recorded_at) latest from public.cs_merits b join cs_console.students u on b.uid=u.id group by 1)t));
 elsif op='holders' then
  return (select coalesce(jsonb_agg(t),'[]') from (select u.id,u.username,b.recorded_at from public.cs_merits b join cs_console.students u on b.uid=u.id where b.badge=k order by recorded_at desc,u.id limit 25 offset (page_no-1)*25)t);
 elsif op in ('platforms','sync') then
   if lvl='MODERATOR' then raise insufficient_privilege; end if;
   with links as (
    select u.username, p.id,p.platform::text provider,p.username handle,p.verification_status::text status,
      p.last_synced_at,
      case when p.last_synced_at is null then 'Never synced'
       when p.last_synced_at<now()-make_interval(hours=>prefs.hours) then 'Over '||prefs.hours||'h'
       else 'Within '||prefs.hours||'h' end freshness
    from public.platform_accounts p join cs_console.students u on u.id=p.user_id
    where (op='platforms' or p.verification_status::text='VERIFIED')
    and (coalesce(args->>'provider','all')='all' or p.platform::text=args->>'provider')
    and (term='' or strpos(lower(concat_ws(' ',u.username,p.username,p.platform::text)),term)>0)
   ), page_rows as (
    select * from links order by last_synced_at asc nulls first,id limit 25 offset (page_no-1)*25
   )
   select jsonb_build_object('total',(select count(*) from links),
    'hours',prefs.hours,'verified',(select count(*) from links where status='VERIFIED'),
    'never',(select count(*) from links where last_synced_at is null),
    'late',(select count(*) from links where freshness='Over '||prefs.hours||'h'),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by last_synced_at asc nulls first,id) from page_rows r),'[]'))
   into result;
   return result;
 else raise insufficient_privilege;
 end if;
 insert into cs_console.events(actor,action,target,details) values(actor_id,upper(op),target_id,args);
 return 'true'::jsonb;
end $$;
revoke all on function public.cs_console_v5(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.cs_console_v5(uuid,uuid,text,jsonb) to service_role;
commit;
