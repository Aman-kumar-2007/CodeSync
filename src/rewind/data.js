import { connectedPlatforms, PLATFORM_NAMES } from "../utils/platforms.js";

export function season(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(
    parts.map((p) => [p.type, Number(p.value)]),
  );
  return month === 12 ? year : month === 1 && day <= 21 ? year - 1 : null;
}

export function summarize(profile, year) {
  const keys = Object.keys(connectedPlatforms(profile?.platforms));
  const totals = Object.fromEntries(keys.map((k) => [k, 0]));
  const months = Array(12).fill(0),
    week = Array(7).fill(0);
  const start = Date.UTC(year, 0, 1),
    days = Array((Date.UTC(year + 1, 0, 1) - start) / 86400000).fill(0);
  const gitDays = Array(days.length).fill(0);
  for (const row of profile?.activity || []) {
    const i = (Date.parse(row.date) - start) / 86400000;
    if (!Number.isInteger(i) || i < 0 || i >= days.length) continue;
    for (const key of keys) {
      const n = Number(row[key]);
      if (Number.isSafeInteger(n) && n > 0) {
        days[i] += n;
        totals[key] += n;
        if (key === "GITHUB") gitDays[i] += n;
      }
    }
  }
  let active = 0,
    run = 0,
    best = 0,
    peak = 0;
  days.forEach((n, i) => {
    if (!n) {
      run = 0;
      return;
    }
    const d = new Date(start + i * 86400000);
    active++;
    best = Math.max(best, ++run);
    if (n > days[peak]) peak = i;
    months[d.getUTCMonth()] += n;
    week[(d.getUTCDay() + 6) % 7]++;
  });
  const places = keys
    .filter((k) => totals[k])
    .sort((a, b) => totals[b] - totals[a])
    .map((k) => [PLATFORM_NAMES[k], totals[k]]);
  const top = (arr) => arr.indexOf(Math.max(...arr));
  return {
    gitDays,
    year,
    active,
    best,
    days,
    week,
    months,
    places,
    github: totals.GITHUB || 0,
    weekday: [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ][top(week)],
    peakDate: new Date(start + peak * 86400000).toLocaleDateString("en-GB", {
      timeZone: "UTC",
      day: "numeric",
      month: "long",
    }),
    peak: days[peak],
    month: new Date(Date.UTC(year, top(months), 1)).toLocaleDateString(
      "en-US",
      { timeZone: "UTC", month: "long" },
    ),
    name: profile?.name?.trim() || "Coder",
    avatar: profile?.avatar,
  };
}
