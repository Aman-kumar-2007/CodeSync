-- V7.1: isolate integrity checks; a failed check never appears to have zero findings.
-- Fixed reviewed SQL only, no dynamic statements or caller-controlled identifiers.
begin;
create or replace function cs_console.integrity_report() returns jsonb
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare issues jsonb := '[]'::jsonb; finding jsonb;
begin
  begin
    select jsonb_build_object('key','orphan_users','count',(select count(*) from public.users u where not exists(select from auth.users a where a.id=u.id and a.deleted_at is null)),
 'examples',(select coalesce(jsonb_agg(id),'[]') from (select u.id from public.users u where not exists(select from auth.users a where a.id=u.id and a.deleted_at is null) order by u.id limit 10) q)) into finding;
    finding := finding || jsonb_build_object('status','complete');
  exception when others then
    raise log 'CodeSync integrity check orphan_users failed (SQLSTATE %)', SQLSTATE;
    finding := jsonb_build_object('key','orphan_users','status','unavailable','count',null,'examples','[]'::jsonb);
  end;
  issues := issues || jsonb_build_array(finding);
  begin
    select jsonb_build_object('key','orphan_activity','count',(select count(*) from public.daily_activity d where not exists(select from auth.users a where a.id=d.user_id)),
 'examples',(select coalesce(jsonb_agg(user_id),'[]') from (select distinct d.user_id from public.daily_activity d where not exists(select from auth.users a where a.id=d.user_id) order by d.user_id limit 10) q)) into finding;
    finding := finding || jsonb_build_object('status','complete');
  exception when others then
    raise log 'CodeSync integrity check orphan_activity failed (SQLSTATE %)', SQLSTATE;
    finding := jsonb_build_object('key','orphan_activity','status','unavailable','count',null,'examples','[]'::jsonb);
  end;
  issues := issues || jsonb_build_array(finding);
  begin
    select jsonb_build_object('key','orphan_platforms','count',(select count(*) from public.platform_accounts p where not exists(select from auth.users a where a.id=p.user_id and a.deleted_at is null)),
 'examples',(select coalesce(jsonb_agg(user_id),'[]') from (select distinct p.user_id from public.platform_accounts p where not exists(select from auth.users a where a.id=p.user_id and a.deleted_at is null) order by p.user_id limit 10) q)) into finding;
    finding := finding || jsonb_build_object('status','complete');
  exception when others then
    raise log 'CodeSync integrity check orphan_platforms failed (SQLSTATE %)', SQLSTATE;
    finding := jsonb_build_object('key','orphan_platforms','status','unavailable','count',null,'examples','[]'::jsonb);
  end;
  issues := issues || jsonb_build_array(finding);
  begin
    select jsonb_build_object('key','duplicate_handles','count',(select count(*) from (select platform,lower(trim(username)) from public.platform_accounts where verification_status::text='VERIFIED' group by 1,2 having count(distinct user_id)>1) q),
 'examples',(select coalesce(jsonb_agg(to_jsonb(q)),'[]') from (select platform::text as platform,lower(trim(username)) as handle,count(distinct user_id) as users from public.platform_accounts where verification_status::text='VERIFIED' group by 1,2 having count(distinct user_id)>1 order by 3 desc,1,2 limit 10) q)) into finding;
    finding := finding || jsonb_build_object('status','complete');
  exception when others then
    raise log 'CodeSync integrity check duplicate_handles failed (SQLSTATE %)', SQLSTATE;
    finding := jsonb_build_object('key','duplicate_handles','status','unavailable','count',null,'examples','[]'::jsonb);
  end;
  issues := issues || jsonb_build_array(finding);
  begin
    select jsonb_build_object('key','missing_profiles','count',(select count(*) from cs_console.students u where not exists(select from public.student_profiles p where p.user_id=u.id)),
 'examples',(select coalesce(jsonb_agg(id),'[]') from (select u.id from cs_console.students u where not exists(select from public.student_profiles p where p.user_id=u.id) order by u.id limit 10) q)) into finding;
    finding := finding || jsonb_build_object('status','complete');
  exception when others then
    raise log 'CodeSync integrity check missing_profiles failed (SQLSTATE %)', SQLSTATE;
    finding := jsonb_build_object('key','missing_profiles','status','unavailable','count',null,'examples','[]'::jsonb);
  end;
  issues := issues || jsonb_build_array(finding);
  begin
    select jsonb_build_object('key','missing_stats','count',(select count(*) from public.platform_accounts p join cs_console.students u on u.id=p.user_id where p.verification_status::text='VERIFIED' and not exists(select from public.platform_stats s where s.platform_account_id=p.id)),
 'examples',(select coalesce(jsonb_agg(id),'[]') from (select p.id from public.platform_accounts p join cs_console.students u on u.id=p.user_id where p.verification_status::text='VERIFIED' and not exists(select from public.platform_stats s where s.platform_account_id=p.id) order by p.id limit 10) q)) into finding;
    finding := finding || jsonb_build_object('status','complete');
  exception when others then
    raise log 'CodeSync integrity check missing_stats failed (SQLSTATE %)', SQLSTATE;
    finding := jsonb_build_object('key','missing_stats','status','unavailable','count',null,'examples','[]'::jsonb);
  end;
  issues := issues || jsonb_build_array(finding);
  begin
    select jsonb_build_object('key','negative_activity','count',(select count(*) from public.daily_activity d where least(d.problem_count,d.contribution_count,d.submission_count,d.contest_count)<0),
 'examples',(select coalesce(jsonb_agg(user_id),'[]') from (select distinct d.user_id from public.daily_activity d where least(d.problem_count,d.contribution_count,d.submission_count,d.contest_count)<0 order by d.user_id limit 10) q)) into finding;
    finding := finding || jsonb_build_object('status','complete');
  exception when others then
    raise log 'CodeSync integrity check negative_activity failed (SQLSTATE %)', SQLSTATE;
    finding := jsonb_build_object('key','negative_activity','status','unavailable','count',null,'examples','[]'::jsonb);
  end;
  issues := issues || jsonb_build_array(finding);
  return jsonb_build_object('scannedAt',now(),'issues',issues);
end $$;
revoke all on function cs_console.integrity_report() from public,anon,authenticated,service_role;
commit;
