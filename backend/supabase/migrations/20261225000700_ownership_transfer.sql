-- Two-party ownership transfer. Requires Staff Account Guard migration.
begin;
create table if not exists cs_console.ownership_transfers (
 id uuid primary key default gen_random_uuid(),
 sender uuid not null, recipient uuid not null,
 sender_email text not null, recipient_email text not null,
 reason text not null check(length(btrim(reason)) between 5 and 200),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '24 hours',
 state text not null default 'pending' check(state in ('pending','accepted','cancelled','expired')),
 closed_at timestamptz,
 check(sender<>recipient)
);
create unique index if not exists cs_ownership_one_pending on cs_console.ownership_transfers ((true)) where state='pending';
create index if not exists cs_ownership_sender on cs_console.ownership_transfers(sender,created_at desc);
create index if not exists cs_ownership_recipient on cs_console.ownership_transfers(recipient,created_at desc);
alter table cs_console.ownership_transfers enable row level security;
revoke all on cs_console.ownership_transfers from public,anon,authenticated,service_role;

-- Guard even manual membership UPDATE/DELETE. Serializes owner removal
-- statements; after-row check sees the final state of a multi-row mutation.
create or replace function cs_console.serialize_owner_change()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 perform pg_advisory_xact_lock(612250007::bigint);
 return null;
end $$;
create or replace function cs_console.guard_last_owner()
returns trigger language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
 if old.enabled and old.access_level='SUPER_ADMIN' then
   if not exists(select from cs_console.members m join auth.users u on u.id=m.uid
     where m.enabled and m.access_level='SUPER_ADMIN' and u.deleted_at is null and u.email_confirmed_at is not null) then
     raise exception using errcode='CS002',message='Cannot remove the last active verified Super Admin.';
   end if;
 end if;
 return null;
end $$;
revoke all on function cs_console.serialize_owner_change(),cs_console.guard_last_owner() from public,anon,authenticated,service_role;
drop trigger if exists cs_owner_serialize on cs_console.members;
create trigger cs_owner_serialize before update or delete on cs_console.members for each statement execute function cs_console.serialize_owner_change();
drop trigger if exists cs_owner_last_guard on cs_console.members;
create trigger cs_owner_last_guard after update or delete on cs_console.members for each row execute function cs_console.guard_last_owner();

-- Invoked only by verified backend. freshAt is server-derived from the
-- validated JWT AMR, never a client argument. Live AAL2/session checks in SQL.
create or replace function public.cs_console_ownership(actor_id uuid,sid uuid,op text,args jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare lvl text; t cs_console.ownership_transfers%rowtype; target uuid; mail text; from_mail text; to_mail text; reason_text text; fresh_at bigint; result jsonb;
begin
 if op is null or op not in ('ownershipStatus','ownershipRequest','ownershipAccept','ownershipCancel') or jsonb_typeof(args) is distinct from 'object' then raise invalid_parameter_value;end if;
 if op<>'ownershipStatus' then
   lock table cs_console.members in share row exclusive mode;
 end if;
 select m.access_level,u.email into lvl,from_mail from cs_console.members m join auth.users u on u.id=m.uid
 join auth.sessions s on s.id=sid and s.user_id=m.uid
 where m.uid=actor_id and m.enabled and u.deleted_at is null and u.email_confirmed_at is not null
 and s.aal::text='aal2' and (s.not_after is null or s.not_after>clock_timestamp())
 and not exists(select from cs_console.revoked_sessions r where r.sid=s.id);
 if lvl is null then raise insufficient_privilege;end if;
 if op='ownershipStatus' then
   return jsonb_build_object('canRequest',lvl='SUPER_ADMIN','transfer',(
     select to_jsonb(x) from (select id,sender_email,recipient_email,reason,created_at,expires_at,
     case when state='pending' and expires_at<=clock_timestamp() then 'expired' else state end as state,
     case when sender=actor_id then 'outgoing' else 'incoming' end as direction
     from cs_console.ownership_transfers where sender=actor_id or recipient=actor_id
     order by (state='pending' and expires_at>clock_timestamp()) desc,created_at desc,id desc limit 1) x));
 end if;
 if jsonb_typeof(args->'freshAt') is distinct from 'number' then raise insufficient_privilege;end if;
 fresh_at:=(args->>'freshAt')::bigint;
 if fresh_at>extract(epoch from clock_timestamp()) or fresh_at<=extract(epoch from clock_timestamp())-300 then
   raise exception using errcode='CS003',message='Fresh MFA required.';
 end if;
 if op='ownershipRequest' then
   if lvl<>'SUPER_ADMIN' then raise insufficient_privilege;end if;
   reason_text:=btrim(args->>'reason'); mail:=lower(btrim(args->>'email'));
   if coalesce(length(reason_text),0) not between 5 and 200 or coalesce(length(mail),0) not between 3 and 254 then raise invalid_parameter_value;end if;
   select u.id,u.email into target,to_mail from auth.users u join cs_console.members m on m.uid=u.id
   where lower(u.email)=mail and u.email_confirmed_at is not null and u.deleted_at is null and m.enabled and m.access_level in ('ADMIN','MODERATOR');
   if target is null or target=actor_id or cs_console.is_student_identity(target) then
     raise exception using errcode='CS004',message='Recipient must be an enabled verified non-student staff account.';
   end if;
   update cs_console.ownership_transfers set state='expired',closed_at=clock_timestamp() where state='pending' and expires_at<=clock_timestamp();
   if exists(select from cs_console.ownership_transfers where state='pending') then raise exception using errcode='CS005',message='An ownership transfer is already pending.';end if;
   insert into cs_console.ownership_transfers(sender,recipient,sender_email,recipient_email,reason)
   values(actor_id,target,from_mail,to_mail,reason_text) returning * into t;
   insert into cs_console.events(actor,action,target,details) values(actor_id,'OWNERSHIP_TRANSFER_REQUESTED',target,jsonb_build_object('transferId',t.id,'reason',reason_text,'expiresAt',t.expires_at));
   return jsonb_build_object('id',t.id,'state','pending');
 end if;
 select * into t from cs_console.ownership_transfers where id=(args->>'id')::uuid for update;
 if not found or actor_id not in (t.sender,t.recipient) then raise insufficient_privilege;end if;
 if t.state<>'pending' or t.expires_at<=clock_timestamp() then raise exception using errcode='CS005',message='Transfer is no longer pending.';end if;
 if op='ownershipCancel' then
   update cs_console.ownership_transfers set state='cancelled',closed_at=clock_timestamp() where id=t.id;
   insert into cs_console.events(actor,action,target,details) values(actor_id,'OWNERSHIP_TRANSFER_CANCELLED',case when actor_id=t.sender then t.recipient else t.sender end,jsonb_build_object('transferId',t.id));
   return jsonb_build_object('state','cancelled');
 end if;
 if actor_id<>t.recipient or lvl not in ('ADMIN','MODERATOR') then raise insufficient_privilege;end if;
 -- Recheck both identities, roles and email bindings; lock auth identity rows
 -- plus the target student identity row to serialize against changes.
 perform 1 from auth.users where id in (t.sender,t.recipient) order by id for update;
 perform 1 from public.users where id=t.recipient for update;
 if not exists(select from cs_console.members m join auth.users u on u.id=m.uid where m.uid=t.sender and m.enabled
  and m.access_level='SUPER_ADMIN' and u.deleted_at is null and u.email_confirmed_at is not null and u.email=t.sender_email)
 or not exists(select from cs_console.members m join auth.users u on u.id=m.uid where m.uid=t.recipient and m.enabled
  and m.access_level in ('ADMIN','MODERATOR') and u.deleted_at is null and u.email_confirmed_at is not null and u.email=t.recipient_email)
 or cs_console.is_student_identity(t.recipient)
 or not exists(select from auth.sessions s where s.id=sid and s.user_id=actor_id and s.aal::text='aal2'
 and (s.not_after is null or s.not_after>clock_timestamp()) and not exists(select from cs_console.revoked_sessions r where r.sid=s.id))
 then raise exception using errcode='CS004',message='Account eligibility changed. Cancel and request again.';end if;
 if t.expires_at<=clock_timestamp() then raise exception using errcode='CS005',message='Transfer expired while waiting.';end if;
 if fresh_at<=extract(epoch from clock_timestamp())-300 then raise exception using errcode='CS003',message='Fresh MFA required.';end if;
 -- Promote first, then disable former owner. Both changes, both revocations
 -- and audit events commit together or roll back together.
 update cs_console.members set access_level='SUPER_ADMIN',enabled=true where uid=t.recipient;
 update cs_console.members set enabled=false where uid=t.sender;
 insert into cs_console.revoked_sessions(sid,uid) select s.id,s.user_id from auth.sessions s where s.user_id in (t.sender,t.recipient) on conflict do nothing;
 update cs_console.ownership_transfers set state='accepted',closed_at=clock_timestamp() where id=t.id;
 insert into cs_console.events(actor,action,target,details) values
 (actor_id,'OWNERSHIP_TRANSFER_ACCEPTED',t.sender,jsonb_build_object('transferId',t.id,'newOwner',t.recipient,'reason',t.reason)),
 (actor_id,'OWNERSHIP_SESSIONS_REVOKED',t.sender,jsonb_build_object('transferId',t.id,'newOwner',t.recipient));
 return jsonb_build_object('state','accepted','signInAgain',true);
end $$;
revoke all on function public.cs_console_ownership(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.cs_console_ownership(uuid,uuid,text,jsonb) to service_role;
notify pgrst,'reload schema';
commit;
