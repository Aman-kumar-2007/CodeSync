const db = require("../config/supabase");
const catalog = require("./catalog");
const rules = catalog.map(({ id, metric, goal }) => ({ id, metric, goal }));
async function action(u, op, payload = {}) {
  const { data, error } = await db.rpc("cs_badge_action", { u, op, payload });
  if (error) throw error;
  return data;
}
const collect = (uid) => action(uid, "collect", { rules });
async function featured(uid) {
  const ids = await action(uid, "featured");
  return ids.map((id) => catalog.find((b) => b.id === id)).filter(Boolean);
}
function record(uid) {
  collect(uid).catch((e) =>
    console.warn("[badges] deferred until next refresh", e.code || e.name),
  );
}
module.exports = { collect, action, featured, record };
