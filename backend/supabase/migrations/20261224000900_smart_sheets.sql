-- Smart Sheets V1.0. Independent practice state; never writes coding activity or revisions implicitly.
begin;
create schema if not exists cs_sheets;
revoke all on schema cs_sheets from public,anon,authenticated,service_role;
create table if not exists cs_sheets.bank (
 id text primary key, platform text not null, external_key text not null,
 title text not null check(length(title) between 1 and 160), url text not null unique,
 topic text not null check(length(topic) between 1 and 60),
 difficulty text not null check(difficulty in ('Easy','Medium','Hard','Unrated')),
 unique(platform,external_key),
 check((platform='LeetCode' and external_key ~ '^[a-z0-9-]{1,120}$' and id='lc:'||external_key and url='https://leetcode.com/problems/'||external_key||'/')
 or (platform='Codeforces' and external_key ~ '^[0-9]{1,8}-[A-Z][A-Z0-9]{0,4}$' and id='cf:'||external_key and url='https://codeforces.com/problemset/problem/'||replace(external_key,'-','/'))
 or (platform='CSES' and external_key ~ '^[0-9]{1,8}$' and id='cses:'||external_key and url='https://cses.fi/problemset/task/'||external_key||'/'))
);
create table if not exists cs_sheets.sheets (
 id uuid primary key default gen_random_uuid(), owner uuid references public.users(id) on delete cascade,
 title text not null check(length(title) between 1 and 100),
 description text not null default '' check(length(description)<=300),
 published boolean not null default false, revision bigint not null default 0,
 check(owner is null or not published)
);
create table if not exists cs_sheets.members (
 sheet_id uuid not null references cs_sheets.sheets(id) on delete cascade,
 problem_id text not null references cs_sheets.bank(id),
 position int not null check(position between 1 and 500),
 primary key(sheet_id,problem_id),unique(sheet_id,position)
);
create table if not exists cs_sheets.progress (
 uid uuid not null references public.users(id) on delete cascade,
 problem_id text not null references cs_sheets.bank(id), manual boolean not null default false,
 bookmarked boolean not null default false, notes text not null default '' check(length(notes)<=10000),
 primary key(uid,problem_id)
);
alter table cs_sheets.bank enable row level security;
alter table cs_sheets.sheets enable row level security;
alter table cs_sheets.members enable row level security;
alter table cs_sheets.progress enable row level security;
revoke all on all tables in schema cs_sheets from public,anon,authenticated,service_role;

-- Original CodeSync selections of public problem references, not reproduced third-party sheets.
insert into cs_sheets.bank(id,platform,external_key,title,url,topic,difficulty) values
('lc:two-sum','LeetCode','two-sum','Two Sum','https://leetcode.com/problems/two-sum/','Arrays & Hashing','Easy'),
('lc:contains-duplicate','LeetCode','contains-duplicate','Contains Duplicate','https://leetcode.com/problems/contains-duplicate/','Arrays & Hashing','Easy'),
('lc:valid-anagram','LeetCode','valid-anagram','Valid Anagram','https://leetcode.com/problems/valid-anagram/','Arrays & Hashing','Easy'),
('lc:binary-search','LeetCode','binary-search','Binary Search','https://leetcode.com/problems/binary-search/','Binary Search','Easy'),
('lc:valid-parentheses','LeetCode','valid-parentheses','Valid Parentheses','https://leetcode.com/problems/valid-parentheses/','Stacks','Easy'),
('lc:reverse-linked-list','LeetCode','reverse-linked-list','Reverse Linked List','https://leetcode.com/problems/reverse-linked-list/','Linked Lists','Easy'),
('lc:linked-list-cycle','LeetCode','linked-list-cycle','Linked List Cycle','https://leetcode.com/problems/linked-list-cycle/','Linked Lists','Easy'),
('lc:maximum-depth-of-binary-tree','LeetCode','maximum-depth-of-binary-tree','Maximum Depth of Binary Tree','https://leetcode.com/problems/maximum-depth-of-binary-tree/','Trees','Easy'),
('lc:climbing-stairs','LeetCode','climbing-stairs','Climbing Stairs','https://leetcode.com/problems/climbing-stairs/','Dynamic Programming','Easy'),
('lc:merge-intervals','LeetCode','merge-intervals','Merge Intervals','https://leetcode.com/problems/merge-intervals/','Sorting & Intervals','Medium'),
('lc:longest-substring-without-repeating-characters','LeetCode','longest-substring-without-repeating-characters','Longest Substring Without Repeating Characters','https://leetcode.com/problems/longest-substring-without-repeating-characters/','Sliding Window','Medium'),
('lc:number-of-islands','LeetCode','number-of-islands','Number of Islands','https://leetcode.com/problems/number-of-islands/','Graphs','Medium'),
('lc:coin-change','LeetCode','coin-change','Coin Change','https://leetcode.com/problems/coin-change/','Dynamic Programming','Medium'),
('lc:trapping-rain-water','LeetCode','trapping-rain-water','Trapping Rain Water','https://leetcode.com/problems/trapping-rain-water/','Two Pointers','Hard'),
('cf:4-A','Codeforces','4-A','Watermelon','https://codeforces.com/problemset/problem/4/A','Math','Easy'),
('cf:71-A','Codeforces','71-A','Way Too Long Words','https://codeforces.com/problemset/problem/71/A','Strings','Easy'),
('cf:231-A','Codeforces','231-A','Team','https://codeforces.com/problemset/problem/231/A','Implementation','Easy'),
('cf:158-A','Codeforces','158-A','Next Round','https://codeforces.com/problemset/problem/158/A','Arrays & Hashing','Easy'),
('cses:1068','CSES','1068','Weird Algorithm','https://cses.fi/problemset/task/1068/','Implementation','Unrated'),
('cses:1083','CSES','1083','Missing Number','https://cses.fi/problemset/task/1083/','Arrays & Hashing','Unrated'),
('cses:1069','CSES','1069','Repetitions','https://cses.fi/problemset/task/1069/','Strings','Unrated'),
('cses:1094','CSES','1094','Increasing Array','https://cses.fi/problemset/task/1094/','Implementation','Unrated'),
('cses:1070','CSES','1070','Permutations','https://cses.fi/problemset/task/1070/','Implementation','Unrated'),
('cses:1617','CSES','1617','Bit Strings','https://cses.fi/problemset/task/1617/','Math','Unrated'),
('cses:1621','CSES','1621','Distinct Numbers','https://cses.fi/problemset/task/1621/','Arrays & Hashing','Unrated'),
('cses:1084','CSES','1084','Apartments','https://cses.fi/problemset/task/1084/','Two Pointers','Unrated'),
('cses:1090','CSES','1090','Ferris Wheel','https://cses.fi/problemset/task/1090/','Two Pointers','Unrated'),
('cses:1629','CSES','1629','Movie Festival','https://cses.fi/problemset/task/1629/','Sorting & Intervals','Unrated'),
('cses:1640','CSES','1640','Sum of Two Values','https://cses.fi/problemset/task/1640/','Arrays & Hashing','Unrated'),
('cses:1643','CSES','1643','Maximum Subarray Sum','https://cses.fi/problemset/task/1643/','Arrays & Hashing','Unrated'),
('cses:1633','CSES','1633','Dice Combinations','https://cses.fi/problemset/task/1633/','Dynamic Programming','Unrated'),
('cses:1634','CSES','1634','Minimizing Coins','https://cses.fi/problemset/task/1634/','Dynamic Programming','Unrated'),
('cses:1637','CSES','1637','Removing Digits','https://cses.fi/problemset/task/1637/','Dynamic Programming','Unrated'),
('cses:1158','CSES','1158','Book Shop','https://cses.fi/problemset/task/1158/','Dynamic Programming','Unrated')
on conflict do nothing;
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000001','DSA Foundations','Build confidence in essential data structures and problem-solving patterns.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,v.key,v.pos from inserted cross join (values ('lc:two-sum',1),('lc:contains-duplicate',2),('lc:valid-anagram',3),('lc:binary-search',4),('lc:valid-parentheses',5),('lc:reverse-linked-list',6),('lc:linked-list-cycle',7),('lc:maximum-depth-of-binary-tree',8),('lc:climbing-stairs',9)) v(key,pos);
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000002','Interview Patterns','Practice classic patterns across strings, trees, graphs and dynamic programming.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,v.key,v.pos from inserted cross join (values ('lc:two-sum',1),('lc:contains-duplicate',2),('lc:valid-anagram',3),('lc:binary-search',4),('lc:valid-parentheses',5),('lc:reverse-linked-list',6),('lc:linked-list-cycle',7),('lc:maximum-depth-of-binary-tree',8),('lc:climbing-stairs',9),('lc:merge-intervals',10),('lc:longest-substring-without-repeating-characters',11),('lc:number-of-islands',12),('lc:coin-change',13),('lc:trapping-rain-water',14)) v(key,pos);
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000003','Competitive Programming Starter','Warm up with implementation, math, arrays and searching.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,v.key,v.pos from inserted cross join (values ('cf:4-A',1),('cf:71-A',2),('cf:231-A',3),('cf:158-A',4),('cses:1068',5),('lc:binary-search',6),('lc:two-sum',7)) v(key,pos);
with inserted as (insert into cs_sheets.sheets(id,title,description,published) values('00000000-0000-4000-8000-000000000004','Algorithmic Practice','Practice sorting, two pointers and dynamic programming with public CSES tasks.',true) on conflict do nothing returning id)
insert into cs_sheets.members(sheet_id,problem_id,position) select inserted.id,v.key,v.pos from inserted cross join (values ('cses:1083',1),('cses:1069',2),('cses:1094',3),('cses:1070',4),('cses:1617',5),('cses:1621',6),('cses:1084',7),('cses:1090',8),('cses:1629',9),('cses:1640',10),('cses:1643',11),('cses:1633',12),('cses:1634',13),('cses:1637',14),('cses:1158',15)) v(key,pos);
-- Owner-bound snapshot. Platform evidence is read at view time, not copied into manual progress.
create or replace function public.cs_sheets_student(p_uid uuid,p_op text,p_args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $fn$
declare sid uuid; pid text; s cs_sheets.sheets%rowtype; imports text[]:=array[]::text[]; selected_ids text[]; result jsonb;
begin
 if not public.cs_student_allowed(p_uid) or not exists(select from cs_console.students where id=p_uid)
 or not exists(select from cs_console.site_controls where singleton and not maintenance and smart_revision) then raise insufficient_privilege;end if;
 if p_op is null or p_op not in ('list','progress','save','delete','problem') or jsonb_typeof(p_args) is distinct from 'object' then raise invalid_parameter_value;end if;
 -- Serializes this user's custom-sheet limits and revision checks.
 perform pg_advisory_xact_lock(hashtextextended('sheets:'||p_uid::text,0));
 if p_op in ('progress','problem') then
  pid:=p_args->>'id';
  if not exists(select from cs_sheets.bank where id=pid) then raise invalid_parameter_value;end if;
  if p_op='problem' then return (select to_jsonb(b) from cs_sheets.bank b where b.id=pid);end if;
  if not (p_args ? 'manual' or p_args ? 'bookmarked' or p_args ? 'notes') or (p_args ? 'manual' and jsonb_typeof(p_args->'manual') is distinct from 'boolean') or (p_args ? 'bookmarked' and jsonb_typeof(p_args->'bookmarked') is distinct from 'boolean') or (p_args ? 'notes' and (jsonb_typeof(p_args->'notes') is distinct from 'string' or length(p_args->>'notes')>10000)) then raise invalid_parameter_value;end if;
  insert into cs_sheets.progress(uid,problem_id) values(p_uid,pid) on conflict do nothing;
  update cs_sheets.progress set manual=coalesce((p_args->>'manual')::boolean,manual),bookmarked=coalesce((p_args->>'bookmarked')::boolean,bookmarked),notes=coalesce(p_args->>'notes',notes) where uid=p_uid and problem_id=pid;
 elsif p_op in ('save','delete') then
  sid:=(p_args->>'id')::uuid;
  if sid is not null then
   select * into s from cs_sheets.sheets where id=sid and owner=p_uid for update;
   if not found then raise insufficient_privilege;end if;
   if (p_args->>'revision')::bigint is distinct from s.revision then raise exception 'Sheet changed' using errcode='40001';end if;
  end if;
  if p_op='delete' then
   if sid is null then raise invalid_parameter_value;end if;
   delete from cs_sheets.sheets where id=sid and owner=p_uid;
  else
   if coalesce(length(trim(p_args->>'title')),0) not between 1 and 100 or coalesce(length(p_args->>'description'),0)>300 or jsonb_typeof(p_args->'ids') is distinct from 'array' or jsonb_array_length(p_args->'ids')>500 then raise invalid_parameter_value;end if;
   select coalesce(array_agg(value order by ord),array[]::text[]) into selected_ids from jsonb_array_elements_text(p_args->'ids') with ordinality x(value,ord);
   if cardinality(selected_ids)<>(select count(distinct id) from cs_sheets.bank where id=any(selected_ids)) then raise invalid_parameter_value;end if;
   if sid is null then
    if (select count(*) from cs_sheets.sheets where owner=p_uid)>=30 then raise exception 'Custom sheet limit reached' using errcode='22023';end if;
    insert into cs_sheets.sheets(owner,title,description) values(p_uid,trim(p_args->>'title'),coalesce(p_args->>'description','')) returning id into sid;
   else
    update cs_sheets.sheets set title=trim(p_args->>'title'),description=coalesce(p_args->>'description',''),revision=revision+1 where id=sid and owner=p_uid;
   end if;
   delete from cs_sheets.members where sheet_id=sid;
   insert into cs_sheets.members(sheet_id,problem_id,position) select sid,v,ord from unnest(selected_ids) with ordinality x(v,ord);
  end if;
 end if;
 -- Extension imports are explicitly unverified. Missing optional legacy table is supported.
 if to_regclass('public.cs_lc_library') is not null and exists(select from cs_console.site_controls where singleton and leetcode) then
  execute 'select coalesce(array_agg(distinct slug),array[]::text[]) from public.cs_lc_library where user_id=$1 and deleted_at is null and first_solved_at is not null and slug in (select external_key from cs_sheets.bank where platform=''LeetCode'')' into imports using p_uid;
 end if;
 select jsonb_build_object(
 'problems',(select coalesce(jsonb_agg(to_jsonb(b)||jsonb_build_object('manual',coalesce(p.manual,false),'bookmarked',coalesce(p.bookmarked,false),'notes',coalesce(p.notes,''),'imported',b.platform='LeetCode' and b.external_key=any(imports),'verified',b.platform='Codeforces' and exists(select from public.problem_activity a join public.problems x on x.id=a.problem_id where a.user_id=p_uid and x.platform::text='CODEFORCES' and x.external_problem_id=b.external_key and exists(select from public.platform_accounts pa where pa.user_id=p_uid and pa.platform::text='CODEFORCES' and pa.verification_status::text='VERIFIED') and exists(select from cs_console.site_controls where singleton and codeforces))) order by b.topic,b.title),'[]'::jsonb) from cs_sheets.bank b left join cs_sheets.progress p on p.problem_id=b.id and p.uid=p_uid),
 'sheets',(select coalesce(jsonb_agg(jsonb_build_object('id',v.id,'title',v.title,'description',v.description,'custom',v.owner is not null,'revision',v.revision,'ids',(select coalesce(jsonb_agg(m.problem_id order by m.position),'[]'::jsonb) from cs_sheets.members m where m.sheet_id=v.id)) order by v.owner nulls first,v.title),'[]'::jsonb) from cs_sheets.sheets v where (v.owner is null and v.published) or v.owner=p_uid)
 ) into result;
 return result;
end $fn$;

create or replace function public.cs_console_sheets(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $fn$
declare target uuid; s cs_sheets.sheets%rowtype; ids text[]; key text;
begin
 if not exists(select from cs_console.members m join auth.sessions a on a.user_id=m.uid and a.id=cs_console_sheets.sid join auth.users u on u.id=m.uid and u.deleted_at is null where m.uid=actor_id and m.enabled and m.access_level='SUPER_ADMIN' and a.aal::text='aal2' and (a.not_after is null or a.not_after>now()) and not exists(select from cs_console.revoked_sessions r where r.sid=a.id)) then raise insufficient_privilege;end if;
 if op is null or op not in ('sheetsAdmin','savePublicSheet','addSheetProblem') or jsonb_typeof(args) is distinct from 'object' then raise invalid_parameter_value;end if;
 perform pg_advisory_xact_lock(90240009::bigint);
 if op<>'sheetsAdmin' then
  if coalesce(length(trim(args->>'reason')),0) not between 5 and 180 then raise invalid_parameter_value;end if;
  if op='addSheetProblem' then
   if (select count(*) from cs_sheets.bank)>=1000 then raise invalid_parameter_value;end if;
   insert into cs_sheets.bank(id,platform,external_key,title,url,topic,difficulty) values(args->>'id',args->>'platform',args->>'external_key',trim(args->>'title'),args->>'url',trim(args->>'topic'),args->>'difficulty');
  else
   target:=(args->>'id')::uuid;
   if coalesce(length(trim(args->>'title')),0) not between 1 and 100 or coalesce(length(args->>'description'),0)>300 or jsonb_typeof(args->'published') is distinct from 'boolean' or jsonb_typeof(args->'ids') is distinct from 'array' or jsonb_array_length(args->'ids')>500 then raise invalid_parameter_value;end if;
   select coalesce(array_agg(value order by ord),array[]::text[]) into ids from jsonb_array_elements_text(args->'ids') with ordinality x(value,ord);
   if cardinality(ids)<>(select count(distinct id) from cs_sheets.bank where id=any(ids)) or ((args->>'published')::boolean and cardinality(ids)=0) then raise invalid_parameter_value;end if;
   if target is null then
    if (select count(*) from cs_sheets.sheets where owner is null)>=50 then raise invalid_parameter_value;end if;
    insert into cs_sheets.sheets(title,description,published) values(trim(args->>'title'),coalesce(args->>'description',''),(args->>'published')::boolean) returning id into target;
   else
    select * into s from cs_sheets.sheets where id=target and owner is null for update;
    if not found then raise insufficient_privilege;end if;
    if (args->>'revision')::bigint is distinct from s.revision then raise exception 'Sheet changed' using errcode='40001';end if;
    update cs_sheets.sheets set title=trim(args->>'title'),description=coalesce(args->>'description',''),published=(args->>'published')::boolean,revision=revision+1 where id=target and owner is null;
   end if;
   delete from cs_sheets.members where sheet_id=target;
   insert into cs_sheets.members(sheet_id,problem_id,position) select target,v,ord from unnest(ids) with ordinality x(v,ord);
  end if;
  insert into cs_console.events(actor,action,details) values(actor_id,'SMART_SHEETS',jsonb_build_object('operation',op,'sheet',target,'problem',args->>'id','reason',args->>'reason'));
 end if;
 return jsonb_build_object('problems',(select coalesce(jsonb_agg(to_jsonb(b) order by b.topic,b.title),'[]'::jsonb) from cs_sheets.bank b),'sheets',(select coalesce(jsonb_agg(to_jsonb(v)-'owner'||jsonb_build_object('ids',(select coalesce(jsonb_agg(m.problem_id order by m.position),'[]'::jsonb) from cs_sheets.members m where m.sheet_id=v.id)) order by v.title),'[]'::jsonb) from cs_sheets.sheets v where v.owner is null));
end $fn$;
revoke all on function public.cs_sheets_student(uuid,text,jsonb),public.cs_console_sheets(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_sheets_student(uuid,text,jsonb),public.cs_console_sheets(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
