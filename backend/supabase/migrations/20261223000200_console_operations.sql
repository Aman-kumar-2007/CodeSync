begin;
-- Requires the V3 private student views. Do not expose cs_console via Data API.
create table if not exists cs_console.broadcasts (
 id uuid primary key, kind text not null check (kind in ('notify','publish')),
 title text not null, body text not null, audience text not null, audience_key text,
 created_at timestamptz not null default now(), starts timestamptz not null default now(), ends timestamptz,
 cancelled boolean not null default false, recipient_count integer, notification_id uuid
);
create table if not exists cs_console.reviews(
 uid uuid primary key, reason text not null, flagged boolean not null, changed timestamptz not null default now()
);
alter table cs_console.broadcasts enable row level security;
alter table cs_console.reviews enable row level security;
revoke all on cs_console.broadcasts,cs_console.reviews from public,anon,authenticated,service_role;
create or replace function cs_console.audience(a text, k text) returns table(uid uuid)
language sql stable set search_path=pg_catalog,pg_temp as $$
 select u.id from cs_console.students u where
 a='all' or (a='student' and u.id::text=k)
 or (a='platform' and exists(select from public.platform_accounts p where p.user_id=u.id and p.verification_status::text='VERIFIED' and p.platform::text=k))
 or (a='badge' and exists(select from public.cs_badges b where b.uid=u.id and b.badge=k))
$$;
revoke all on function cs_console.audience(text,text) from public,anon,authenticated,service_role;
create or replace function public.cs_active_banners() returns jsonb language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select coalesce(jsonb_agg(to_jsonb(t) order by t.starts desc),'[]') from (
 select b.id,b.title,b.body,b.starts,b.ends from cs_console.broadcasts b
 where b.kind='publish' and not b.cancelled and b.starts<=now() and b.ends>now()
 and exists(select from cs_console.audience(b.audience,b.audience_key) a where a.uid=auth.uid())
 order by b.starts desc limit 10) t
$$;
revoke all on function public.cs_active_banners() from public,anon;
grant execute on function public.cs_active_banners() to authenticated;

create or replace function public.cs_console_v4(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 lvl text; result jsonb; target_id uuid; msg_id uuid; qty int;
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
 if op='leaderboard' then
  with ranked as (
    select u.id,u.username,l.rank,l.score,l.solved,r.flagged,r.reason
    from public.cs_leaderboard_v3() l join cs_console.students u on u.id=l."userId"::uuid
    left join cs_console.reviews r on u.id=r.uid
    where (term='' or strpos(lower(u.username),term)>0) and (args->>'filter'<>'flagged' or r.flagged)
  ), chunk as (select * from ranked order by rank,id limit 25 offset (page_no-1)*25)
  select jsonb_build_object('total',(select count(*) from ranked),'rows',coalesce((select jsonb_agg(to_jsonb(c) order by rank,id) from chunk c),'[]')) into result;
 elsif op='review' then
  target_id:=(args->>'uid')::uuid;
  if not exists(select from cs_console.students where id=target_id) then raise insufficient_privilege;end if;
  insert into cs_console.reviews values(target_id,args->>'reason',(args->>'flagged')::boolean,now())
  on conflict(uid) do update set flagged=excluded.flagged,reason=excluded.reason,changed=now();
  insert into cs_console.events(actor,action,target,details) values(actor_id,'RANK_REVIEW',target_id,args-'uid');
  result:='true';
 elsif op='badges' then
  select coalesce(jsonb_agg(to_jsonb(t)),'[]') into result from (
  select b.badge,count(distinct b.uid) holders,max(b.recorded_at) latest from public.cs_badges b
  join cs_console.students u on u.id=b.uid group by b.badge) t;
 elsif op='holders' then
  select coalesce(jsonb_agg(to_jsonb(t) order by recorded_at desc),'[]') into result from (
   select u.username,b.recorded_at from public.cs_badges b join cs_console.students u on u.id=b.uid
   where b.badge=k order by recorded_at desc limit 25) t;
 elsif op in ('notifications','announcements') then
  select coalesce(jsonb_agg(to_jsonb(t) order by created_at desc),'[]') into result from (
   select b.*,case when b.kind='notify' then (select count(*) from public.notification_recipients n where n.notification_id=b.notification_id and n.is_read) end as reads
   from cs_console.broadcasts b where b.kind=case when op='notifications' then 'notify' else 'publish' end
   order by b.created_at desc limit 25 offset (page_no-1)*25) t;
 elsif op='preview' then
  select count(*) into qty from cs_console.audience(a,k);
  result:=jsonb_build_object('count',qty);
 elsif op in ('notify','publish') then
  target_id:=(args->>'id')::uuid;
  if a not in ('all','student','platform','badge') or length(trim(args->>'title')) not between 1 and 80
    or length(trim(args->>'body')) not between 1 and 500 then raise exception 'Invalid campaign' using errcode='22023';end if;
  p_start:=coalesce((args->>'starts')::timestamptz,now());p_end:=(args->>'ends')::timestamptz;
  if op='publish' and (p_end is null or p_end<=greatest(p_start,now())) then raise exception 'Invalid dates' using errcode='22023';end if;
  insert into cs_console.broadcasts(id,kind,title,body,audience,audience_key,starts,ends)
  values(target_id,op,args->>'title',args->>'body',a,k,p_start,p_end) on conflict(id) do nothing;
  if not found then return jsonb_build_object('duplicate',true);end if;
  if op='notify' then
   insert into public.notifications(title,message,type) values(args->>'title',args->>'body','SYSTEM') returning id into msg_id;
   insert into public.notification_recipients(notification_id,user_id) select msg_id,uid from cs_console.audience(a,k);
   get diagnostics qty=row_count;
   if qty=0 or qty is distinct from (args->>'expected')::int then raise exception 'Audience changed' using errcode='22023';end if;
   update cs_console.broadcasts set notification_id=msg_id,recipient_count=qty where id=target_id;
  end if;
  insert into cs_console.events(actor,action,details) values(actor_id,upper(op),jsonb_build_object('id',target_id,'audience',a,'count',qty));
  result:=jsonb_build_object('count',qty);
 elsif op='withdraw' then
  target_id:=(args->>'id')::uuid;
  update cs_console.broadcasts set cancelled=true where id=target_id and kind='publish' and not cancelled;
  if not found then raise insufficient_privilege;end if;
  insert into cs_console.events(actor,action,details) values(actor_id,'WITHDRAW_BANNER',args);result:='true';
 elsif op in ('platforms','sync') then
   if lvl='MODERATOR' then raise insufficient_privilege; end if;
   with links as (
    select u.username, p.id,p.platform::text provider,p.username handle,p.verification_status::text status,
      p.last_synced_at,
      case when p.last_synced_at is null then 'Never synced'
       when p.last_synced_at<now()-interval '12 hours' then 'Over 12h'
       else 'Within 12h' end freshness
    from public.platform_accounts p join cs_console.students u on u.id=p.user_id
    where (op='platforms' or p.verification_status::text='VERIFIED')
    and (coalesce(args->>'provider','all')='all' or p.platform::text=args->>'provider')
    and (term='' or strpos(lower(concat_ws(' ',u.username,p.username,p.platform::text)),term)>0)
   ), page_rows as (
    select * from links order by last_synced_at asc nulls first,id limit 25 offset (page_no-1)*25
   )
   select jsonb_build_object('total',(select count(*) from links),
    'verified',(select count(*) from links where status='VERIFIED'),
    'never',(select count(*) from links where last_synced_at is null),
    'late',(select count(*) from links where freshness='Over 12h'),
    'rows',coalesce((select jsonb_agg(to_jsonb(r) order by last_synced_at asc nulls first,id) from page_rows r),'[]'))
   into result;
 elsif op='talent' then
   with activity as (
    select a.user_id,u.username,count(distinct activity_date) filter(where activity_date>=first_day) active_days,
    count(distinct activity_date) filter(where activity_date<first_day) prev,
    max(activity_date) as last_day,
    sum(contribution_count) filter(where activity_date>=first_day and platform::text='GITHUB') as contributions,
    sum(submission_count) filter(where activity_date>=first_day and platform::text='CODEFORCES') as cf_submissions,
    sum(submission_count) filter(where activity_date>=first_day and platform::text in ('LEETCODE','GFG')) as dsa_submissions,
    array_agg(distinct activity_date order by activity_date) filter(where activity_date>=first_day) dates,
    count(distinct activity_date) filter(where activity_date>=first_day and platform::text='GITHUB') dev_days,
    count(distinct activity_date) filter(where activity_date>=first_day and platform::text='CODEFORCES') cp_days,
    count(distinct activity_date) filter(where activity_date>=first_day and platform::text in ('LEETCODE','GFG')) dsa_days
    from cs_console.activity a join cs_console.students u on u.id=a.user_id
    where activity_date between first_day-days_back and first_day+days_back-1
    and greatest(problem_count,submission_count,contest_count,contribution_count)>0 group by 1,2
   ), ranked as (
    select a.user_id id,a.*,k.track,k.n,rank() over(partition by k.track order by k.n desc) pos,row_number() over(partition by k.track order by k.n desc,a.user_id) seq
    from activity a cross join lateral (values ('Development',dev_days),('CP',cp_days),('DSA',dsa_days),('Consistency',active_days)) k(track,n)
    where k.n>0
   ) select coalesce(jsonb_agg(to_jsonb(r) order by seq),'[]') into result from ranked r where seq<=10;
 else raise insufficient_privilege;
 end if;
 return result;
end $$;
revoke all on function public.cs_console_v4(uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.cs_console_v4(uuid,uuid,text,jsonb) to service_role;
commit;
