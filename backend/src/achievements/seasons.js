const { annual, current, milestones } = require("./catalog");
function resolve(id) {
  if (typeof id !== "string") return;
  const b = current.find((x) => x.id === id);
  if (b) return b;
  const year = Number(id.slice(-4));
  const a = annual.find((x) => x.id + "-" + year === id);
  if (a && Number.isInteger(year) && year >= 2026 && year <= 9999)
    return {
      ...a,
      id,
      year,
      name: a.name + " · " + year,
      description: year + " · " + a.description,
    };
}
function collection(state) {
  const highest =
    milestones.findLast((b) => state.earned[b.id]) || milestones[0];
  const ids = new Set([
    highest.id,
    ...current.filter((b) => !b.level).map((b) => b.id),
    ...annual.map((b) => b.id + "-" + state.year),
    ...Object.keys(state.earned).filter((id) => resolve(id)?.year),
  ]);
  const catalog = Array.from(ids, resolve).filter(Boolean);
  return {
    ...state,
    catalog,
    earned: Object.fromEntries(
      Object.entries(state.earned).filter(([id]) => ids.has(id)),
    ),
    featured: state.featured.filter((id) => ids.has(id)),
    pending: state.pending.filter(
      (id) =>
        ids.has(id) && (!resolve(id)?.year || resolve(id).year === state.year),
    ),
  };
}
module.exports = { resolve, collection, annual, current };
