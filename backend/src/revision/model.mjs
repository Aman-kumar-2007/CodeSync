export const defaults = {
  zone: "Asia/Kolkata",
  daily: 15,
  weekly: 105,
  intervals: [1, 3, 7, 15, 30, 60, 90],
  size: 4,
  time: "19:00",
  duration: 45,
  reminder: 10,
  notifyAt: "09:00",
  due: true,
  late: true,
  goal: true,
  report: true,
};
export const ratings = ["Forgot", "Hard", "Good", "Easy"];
export const advance = (i, r, days) =>
  Math.min(
    days.length - 1,
    Math.max(
      0,
      r === "Forgot"
        ? 0
        : Math.min(i, days.length - 1) +
            ({ Hard: -1, Good: 1, Easy: 2 }[r] || 0),
    ),
  );
export function offset(date, n) {
  return new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
}
export function monday(date) {
  return offset(date, -((new Date(date).getUTCDay() + 6) % 7));
}
const pct = (n, d) => (d ? Math.round((n * 100) / d) : 0);
const unique = (list) => new Set(list).size;
export function analyze(data, platform = "All Platforms", day = data.today) {
  const { prefs: cfg } = data;
  const start = monday(day),
    prev = offset(start, -7);
  const rows = data.rows
    .filter(
      (q) =>
        !q.deleted && (platform === "All Platforms" || platform === q.platform),
    )
    .map((q) => ({
      ...q,
      attempts: 0,
      fail: 0,
      score: 0,
      wins: 0,
      correct: 0,
      recent: [],
    }));
  const map = new Map(rows.map((q) => [q.id, q])),
    dates = new Set(),
    topics = new Map();
  const week = [],
    today = [],
    days = Array(7).fill(0);
  for (const [id, date, rating, scheduled] of data.history) {
    const q = map.get(id);
    if (!q || date > day) continue;
    const good = rating === "Good" || rating === "Easy",
      ok = rating !== "Forgot";
    q.attempts++;
    q.fail += +!ok;
    q.correct += +ok;
    q.wins = good ? q.wins + 1 : 0;
    q.last = date;
    q.rating = rating;
    q.recent = [
      ...q.recent.slice(-4),
      [0, 0.45, 0.85, 1][ratings.indexOf(rating)],
    ];
    if (ok) dates.add(date);
    if (date === day && ok) today.push(id);
    if (date >= start) {
      week.push({ id, date, ok, scheduled });
      if (ok) days[(new Date(date).getUTCDay() + 6) % 7]++;
    }
    for (const tag of new Set(q.tags)) {
      const t = topics.get(tag) || {
        tag,
        n: 0,
        fail: 0,
        success: 0,
        now: [],
        before: [],
        mastery: [],
      };
      t.n++;
      t.fail += +!ok;
      t.success += +good;
      if (date >= start) t.now.push(+good);
      else if (date >= prev) t.before.push(+good);
      topics.set(tag, t);
    }
  }
  let current = 0,
    longest = 0,
    run = 0,
    last;
  for (const d of [...dates].sort()) {
    run = last && offset(last, 1) === d ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = d;
  }
  if (last === day || last === offset(day, -1)) current = run;
  for (const q of rows) {
    q.score = Math.round(
      (100 * q.recent.reduce((a, b) => a + b, 0)) /
        Math.max(3, q.recent.length),
    );
    q.status = !q.attempts
      ? "New"
      : q.rating === "Forgot" ||
          q.recent.slice(-3).filter((v) => v < 0.5).length >= 2
        ? "Weak"
        : q.score >= 80 && q.wins >= 3
          ? "Mastered"
          : "Learning";
    if (q.attempts)
      for (const tag of new Set(q.tags)) topics.get(tag)?.mastery.push(q.score);
  }
  const mean = (a) => a.reduce((n, x) => n + x, 0) / Math.max(1, a.length);
  const mastery = [...topics.values()]
    .map((t) => ({
      ...t,
      score: Math.round(mean(t.mastery)),
      improved: t.before.length && t.now.length && mean(t.now) > mean(t.before),
      weak: t.fail > 0 && t.success / t.n < 0.75,
      weekWeak: t.now.length && mean(t.now) < 0.6,
    }))
    .sort((a, b) => a.score - b.score || b.fail - a.fail);
  const due = rows
    .filter((q) => q.due <= day)
    .sort(
      (a, b) =>
        Number(b.due < day) - Number(a.due < day) ||
        Number(b.star) - Number(a.star) ||
        b.fail - a.fail ||
        a.due.localeCompare(b.due) ||
        a.key.localeCompare(b.key),
    );
  const done = unique(today),
    successful = week.filter((w) => w.ok),
    weekly = unique(successful.map((w) => w.date + w.id));
  const scheduledDone = unique(
    week.filter((w) => w.ok && w.scheduled <= w.date).map((w) => w.id),
  );
  const completedIds = new Set(
    week.filter((w) => w.ok && w.scheduled <= w.date).map((w) => w.id),
  );
  const open = due.filter((q) => !completedIds.has(q.id)).length;
  return {
    rows,
    topics: mastery,
    done,
    weekly,
    due,
    days,
    queue: due.slice(0, Math.max(0, cfg.daily - done)),
    current,
    longest,
    overdue: due.filter((q) => q.due < day).length,
    rate: pct(scheduledDone, scheduledDone + open),
    successRate: pct(successful.length, week.length),
    report: {
      start,
      attempts: week.length,
      successful: successful.length,
      failed: week.length - successful.length,
      questions: unique(week.map((w) => w.id)),
      consistency: days.filter(Boolean).length,
      improved: mastery.filter((t) => t.improved).map((t) => t.tag),
      weak: mastery.filter((t) => t.weekWeak).map((t) => t.tag),
    },
  };
}
