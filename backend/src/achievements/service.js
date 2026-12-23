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
async function specials(ids) {
  const keys_list = ids.filter((id) => id.startsWith("custom-"));
  if (!keys_list.length) return [];
  const { data, error } = await db.rpc("cs_special_catalog", { keys_list });
  if (error) throw error;
  return data;
}
const collect = (uid) =>
  action(uid, "collect", { rules, annual }).then(async (state) => {
    const extra = await specials(Object.keys(state.earned));
    const result = collection(state);
    for (const b of extra) {
      result.catalog.push(b);
      result.earned[b.id] = state.earned[b.id];
      if (state.pending.includes(b.id)) result.pending.push(b.id);
    }
    result.featured = state.featured.filter((id) =>
      Object.hasOwn(result.earned, id),
    );
    return result;
  });
async function featured(uid) {
  if(!(await require("../services/siteControls").controls()).achievements)return [];
  const ids = await action(uid, "featured", { rules, annual });
  const extra = await specials(ids);
  return ids
    .map((id) => resolve(id) || extra.find((b) => b.id === id))
    .filter(Boolean);
}
function record(uid) {
  require("../services/siteControls").controls().then(c=>c.achievements&&!c.maintenance?collect(uid):null).catch((e) =>
    console.warn("[badges] deferred until next refresh", e.code || e.name),
  );
}
module.exports = { collect, action, featured, record };
