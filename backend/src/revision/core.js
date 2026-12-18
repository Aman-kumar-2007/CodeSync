const db = require("../config/supabase");
const { DateTime, IANAZone } = require("luxon");
const model = import("./model.mjs");
const check = (v, message = "Invalid input") => {
  if (!v) throw Object.assign(Error(message), { status: 400 });
};
async function get(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}
const apply = (u, op, p = {}) => get(db.rpc("sr_apply", { u, op, p }));
function calendarConfigured() {
  return Boolean(
    process.env.REVISION_GOOGLE_ID &&
    process.env.REVISION_GOOGLE_SECRET &&
    process.env.REVISION_GOOGLE_CALLBACK &&
    Buffer.from(process.env.REVISION_TOKEN_KEY || "", "base64").length === 32,
  );
}
async function snapshot(u, sync = false) {
  if (sync) await apply(u, "sync");
  const data = await get(db.rpc("sr_snapshot", { u }));
  if (!data) throw Error("Unknown user");
  data.prefs = { ...(await model).defaults, ...data.prefs };
  data.today = DateTime.now().setZone(data.prefs.zone).toISODate();
  data.calendarConfigured = calendarConfigured();
  data.remindersActive = process.env.REVISION_JOBS !== "off";
  return data;
}
const uuid = (x) =>
  typeof x === "string" &&
  /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
function str(s, n, optional = false) {
  if (optional && s == null) return "";
  check(
    typeof s === "string" &&
      s.length <= n &&
      !s.includes("\0") &&
      (optional || s.trim()),
    "Missing or oversized field",
  );
  return s.trim();
}
function date(d) {
  check(
    typeof d === "string" &&
      /^\d{4}-\d\d-\d\d$/.test(d) &&
      DateTime.fromISO(d).isValid,
    "Invalid date",
  );
  return d;
}
function question(q) {
  check(q && typeof q === "object");
  const title = str(q.title, 250),
    raw = str(q.url, 1000);
  let url;
  try {
    url = new URL(raw);
  } catch {
    check(false, "Enter a full HTTPS problem link");
  }
  check(
    url.protocol === "https:" && !url.username && !url.password,
    "Use an HTTPS problem link",
  );
  url.hash = "";
  url.search = "";
  let platform = str(q.platform || "Other", 32),
    key = url.href.replace(/\/$/, "");
  const host = url.hostname.replace(/^www\./, "");
  if (host === "leetcode.com") {
    const m = url.pathname.match(/^\/problems\/([a-z0-9-]+)(?:\/|$)/i);
    check(m, "Invalid LeetCode link");
    platform = "LeetCode";
    key = m[1].toLowerCase();
  } else if (host === "codeforces.com") {
    const m = url.pathname.match(
      /^\/(?:problemset\/problem\/(\d+)\/|(?:contest|gym)\/(\d+)\/problem\/)([a-z0-9]+)/i,
    );
    check(m, "Invalid Codeforces link");
    platform = "Codeforces";
    key = (m[1] || m[2]) + "-" + m[3].toUpperCase();
  } else if (
    host === "geeksforgeeks.org" ||
    host.endsWith(".geeksforgeeks.org")
  )
    platform = "GeeksforGeeks";
  else check(platform === "Other", "Check the platform or choose Other");
  const difficulty = q.difficulty || "Unrated";
  check(
    ["Easy", "Medium", "Hard", "Unrated"].includes(difficulty),
    "Invalid difficulty",
  );
  const tags = Array.isArray(q.tags)
    ? q.tags
    : str(q.tags, 2000, true)
        .split(/[|,]/)
        .map((t) => t.trim())
        .filter(Boolean);
  check(tags.length <= 40, "Too many tags");
  const meta = {
    title,
    url: url.href,
    number: str(String(q.number ?? ""), 40, true),
    difficulty,
    tags: [...new Set(tags.map((t) => str(t, 80)))],
  };
  if (q.solved) {
    meta.solved = date(q.solved);
    check(
      meta.solved <= DateTime.utc().plus({ days: 1 }).toISODate(),
      "Invalid solved date",
    );
  }
  return {
    platform,
    key,
    meta,
    notes: str(q.notes, 10000, true),
    saved: q.saved === true,
    star: q.star === true,
    ...(q.due ? { due: date(q.due) } : {}),
  };
}
async function settings(p) {
  const { defaults } = await model;
  const out = Object.fromEntries(Object.keys(defaults).map((k) => [k, p[k]]));
  check(
    IANAZone.isValidZone(out.zone) || out.zone === "UTC",
    "Choose an IANA timezone",
  );
  for (const [k, min, max] of [
    ["daily", 1, 200],
    ["weekly", 1, 1400],
    ["size", 3, 5],
    ["duration", 5, 240],
    ["reminder", 0, 1440],
  ])
    check(
      Number.isInteger(out[k]) && out[k] >= min && out[k] <= max,
      "Invalid " + k,
    );
  for (const t of [out.time, out.notifyAt])
    check(
      typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
      "Invalid time",
    );
  for (const k of ["due", "late", "goal", "report"])
    check(typeof out[k] === "boolean");
  check(
    Array.isArray(out.intervals) &&
      out.intervals.length >= 2 &&
      out.intervals.length <= 15 &&
      out.intervals.every(
        (v, i, a) => Number.isInteger(v) && v > (a[i - 1] || 0) && v <= 730,
      ),
    "Use 2–15 increasing intervals between 1 and 730 days",
  );
  return out;
}
module.exports = {
  model,
  get,
  db,
  apply,
  snapshot,
  calendarConfigured,
  check,
  uuid,
  str,
  date,
  question,
  settings,
};
