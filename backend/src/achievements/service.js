const db = require("../config/supabase");
const { current: catalog, annual, resolve, collection } = require("./seasons");
const rules = catalog.map(({ id, metric, goal }) => ({ id, metric, goal }));
async function action(u, op, payload = {}) {
  const { data, error } = await db.rpc("cs_merit_action", {
    u,
    op,
    payload,
  });
  if (error) throw error;
  return data;
}
const collect = (uid) =>
  action(uid, "collect", { rules, annual }).then(collection);
async function featured(uid) {
  const ids = await action(uid, "featured", { rules, annual });
  return ids.map(resolve).filter(Boolean);
}
function record(uid) {
  collect(uid).catch((e) =>
    console.warn("[badges] deferred until next refresh", e.code || e.name),
  );
}
module.exports = { collect, action, featured, record };
