-- Run once as project owner after creating a dedicated, confirmed Auth account.
-- Replace the placeholder with that account's Auth user ID, never a password.
do $$
declare chosen uuid := 'REPLACE_WITH_CONFIRMED_AUTH_UUID';
begin
 lock table cs_console.members in share row exclusive mode;
 if exists(select from cs_console.members) then raise exception 'Already initialized'; end if;
 if not exists(select from auth.users where id=chosen and email_confirmed_at is not null)
 then raise exception 'Confirmed account required'; end if;
 insert into cs_console.members(uid,access_level) values(chosen,'SUPER_ADMIN');
 insert into cs_console.events(actor,action,target) values(chosen,'INITIALIZE',chosen);
end $$;
