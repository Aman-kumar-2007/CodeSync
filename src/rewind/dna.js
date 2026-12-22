const rarities = ["Common", "Rare", "Epic", "Legendary", "Mythic", "Exclusive"];
export function topBadges(state, year) {
  if (!state) return [];
  const priority = (id) => {
    const i = state.featured?.indexOf(id) ?? -1;
    return i < 0 ? Infinity : i;
  };
  return state.catalog
    .filter(
      (b) =>
        state.earned[b.id] &&
        (b.year
          ? b.year === Number(year)
          : new Date(
              Date.parse(state.earned[b.id]) + 19800000,
            ).getUTCFullYear() === Number(year)),
    )
    .sort(
      (a, b) =>
        priority(a.id) - priority(b.id) ||
        rarities.indexOf(b.rarity) - rarities.indexOf(a.rarity) ||
        Date.parse(state.earned[b.id]) - Date.parse(state.earned[a.id]),
    )
    .slice(0, 3);
}
export function dna(d) {
  const n = d.months.filter(Boolean).length;
  const total = d.days.reduce((sum, v) => sum + v, 0);
  const multi = d.places.length >= 2;
  const streak = d.best >= 7;
  const maker = d.github > 0 && d.github >= total / 2;
  const type =
    d.active < 5
      ? "First Spark"
      : multi && streak && d.github > 0
        ? "Full Spectrum"
        : maker
          ? "Repo Architect"
          : streak
            ? "Momentum Maker"
            : multi
              ? "Code Explorer"
              : "Deep Diver";
  const traits = [
    [
      streak ? "Endurance" : "Sprint",
      d.best + " consecutive " + (d.best === 1 ? "day" : "days"),
    ],
    [
      n >= 6 ? "Regular" : "Focused",
      n + " active " + (n === 1 ? "month" : "months"),
    ],
    [
      multi ? "Versatile" : "Specialist",
      d.places.length + " active platform" + (multi ? "s" : ""),
    ],
    [
      maker ? "Builder" : "Solver",
      maker
        ? d.github + " GitHub contributions"
        : total - d.github + " coding activities",
    ],
  ];
  return {
    type,
    traits,
    code: traits.map(([t]) => t[0]).join(" · "),
    text: {
      "First Spark":
        "Your first few active days are shaping your coding rhythm.",
      "Full Spectrum":
        "You combined a week-long streak with problem solving and GitHub work.",
      "Repo Architect":
        "At least half your recorded activity came from GitHub.",
      "Momentum Maker": "You kept a coding streak going for at least a week.",
      "Code Explorer": "You found time to practise across several platforms.",
      "Deep Diver": "You concentrated your practice on one platform.",
    }[type],
  };
}
