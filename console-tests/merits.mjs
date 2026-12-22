import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const pg = new PGlite();
const [admin, live, gone, soft, quiet] = [1, 2, 3, 4, 5].map(
  (i) => "10000000-0000-4000-8000-00000000000" + i,
);
await pg.exec(`set timezone='Asia/Kolkata';create role anon;create role authenticated;create role service_role;create schema auth;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz);
create table auth.sessions(id uuid,user_id uuid,aal text,not_after timestamptz);
create table users(id uuid primary key,username text,created_at timestamptz);
create table daily_activity(user_id uuid,activity_date date,platform text,problem_count int,contribution_count int,submission_count int,contest_count int);
create table contests(id uuid,name text,platform text,start_time timestamptz);
create table contest_participation(user_id uuid,contest_id uuid,rank int,rating_change int);
create table platform_accounts(user_id uuid,id uuid,username text,platform text,verification_status text,last_synced_at timestamptz);
insert into contests values('${admin}','Test','CF',now());`);
for (const id of [admin, live, gone, soft, quiet]) {
  await pg.exec(`insert into users values('${id}','student${id.at(-1)}',now());
insert into auth.sessions values('${id}','${id}','aal2',null);
insert into platform_accounts values('${id}','${id}','handle','GITHUB','VERIFIED',null);`);
  if (id !== gone)
    await pg.exec(
      `insert into auth.users values('${id}',now(),${id === soft ? "now()" : "null"})`,
    );
  if (id !== quiet)
    await pg.exec(
      `insert into daily_activity values('${id}',current_date,'CODEFORCES',1,0,0,0);insert into contest_participation values('${id}','${admin}',3,20)`,
    );
}
const apply = (name) =>
  pg.exec(
    readFileSync(
      new URL(
        "../backend/supabase/migrations/" + name + ".sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
await apply("20261222000100_admin_console");
if (!process.env.SKIP_V2) await apply("20261222000200_console_trends");
await apply("20261223000100_console_students");
await apply("20261223000100_console_students");
await pg.exec(`
create function auth.uid() returns uuid language sql as $$select '${live}'::uuid$$;
create table cs_badges(uid uuid,badge text,recorded_at timestamptz);
insert into cs_badges values('${live}','solved-50',now());
create table notifications(id uuid primary key default gen_random_uuid(),title text,message text,type text);
create table notification_recipients(notification_id uuid,user_id uuid,is_read boolean default false);
create function public.cs_leaderboard_v3() returns table("userId" uuid,rank int,score int,solved int) language sql as $$select id,1,100,50 from public.users$$;`);
await apply("20261223000200_console_operations");
await apply("20261223000200_console_operations");
await pg.exec(
  `insert into cs_console.members values('${admin}','SUPER_ADMIN',true);set role authenticated`,
);
async function rpc(op, args = {}, id = admin) {
  return (
    await pg.query("select public.cs_console_v5($1,$1,$2,$3) as v", [
      id,
      op,
      JSON.stringify(args),
    ])
  ).rows[0].v;
}
await pg.exec(`reset role;
create table platform_stats(platform_account_id uuid,problems_solved int,hard_solved int,max_rating int,current_rating int,contest_count int,contributions int);
create table sr_history(uid uuid,at_time timestamptz,qid uuid,automatic boolean,outcome text);
create table rating_history(user_id uuid,platform text,contest_id uuid,recorded_at timestamptz);
create table cs_badge_profiles(uid uuid,featured text[]);`);
if (process.env.MERIT_SQL)
  await pg.exec(readFileSync(process.env.MERIT_SQL, "utf8"));
else
  await pg.exec(`create table cs_merit_profiles(uid uuid primary key,featured text[] default '{}',version bigint default 0);
create table cs_merits(uid uuid references cs_merit_profiles,badge text, recorded_at timestamptz default now(),primary key(uid,badge));
create function public.cs_merit_action(u uuid,op text,payload jsonb) returns void language sql as $$ insert into public.cs_merit_profiles(uid) values(u) $$;`);
for (let i = 0; i < 2; i++) await apply("20261223000300_console_merits");
await pg.exec("set role authenticated");
await assert.rejects(rpc("health"));
await assert.rejects(pg.query("select * from cs_console.special"));
await assert.rejects(pg.query("select public.cs_special_catalog(null)"));
const feedback = () =>
  pg.query("select public.cs_feedback('Bug','Test support request')");
for (let i = 0; i < 3; i++) await feedback();
await assert.rejects(feedback());
await pg.exec("reset role;set role service_role");
assert.equal((await rpc("health")).open, 3);
const ticket = (await rpc("tickets"))[0];
await rpc("triage", { id: ticket.id, state: "Resolved" });
assert.equal((await rpc("health")).open, 2);
assert.equal((await rpc("rewind")).peak, 1);
assert.equal((await rpc("badges")).counts.length, 0);
await rpc("createbadge", {
  name: "Demo day",
  description: "Prototype completed",
  icon: "code",
  rarity: "Rare",
});
const key = (await rpc("badges")).custom[0].id;
const award = {
  key,
  uid: live,
  reason: "Participation",
  catalog: { rules: [], annual: [] },
};
await assert.rejects(rpc("grant", { ...award, uid: gone }));
await assert.rejects(rpc("grant", { ...award, key: "solved-50" }));
await rpc("grant", award);
await assert.rejects(rpc("grant", award));
assert.equal((await rpc("holders", { key }))[0].id, live);
assert.equal(
  (
    await pg.query("select public.cs_console_v4($1,$1,'preview',$2) v", [
      admin,
      JSON.stringify({ audience: "badge", key }),
    ])
  ).rows[0].v.count,
  1,
);
await pg.exec(
  `reset role;update cs_merit_profiles set featured=array['${key}'];set role service_role`,
);
await rpc("revoke", award);
assert.equal((await rpc("holders", { key })).length, 0);
await rpc("configure", { hours: 24, awards: false, feedback: false });
assert.equal((await rpc("settings")).hours, 24);
assert.equal((await rpc("sync")).hours, 24);
await assert.rejects(rpc("grant", award));
assert.ok((await rpc("security")).changes.length >= 4);
await pg.exec(
  `reset role;insert into cs_console.members values('${quiet}','MODERATOR',true);set role authenticated`,
);
await assert.rejects(feedback());
await pg.exec("reset role;set role service_role");
await assert.rejects(rpc("badges", {}, quiet));
await pg.exec(
  "reset role;update cs_console.members set access_level='ADMIN';set role service_role",
);
await assert.rejects(rpc("configure", {}, quiet));
await pg.exec("reset role");
assert.equal(
  (await pg.query("select cardinality(featured) n from cs_merit_profiles"))
    .rows[0].n,
  0,
);
await pg.close();
console.log("V5 permissions, awards, support, monitoring passed");
