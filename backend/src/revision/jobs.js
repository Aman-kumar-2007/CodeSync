const { db, get, snapshot, model } = require("./core");
const { reconcile } = require("./google");
const { DateTime } = require("luxon");
async function notices(uid, data, stats, clock) {
  const { prefs: p, today } = data;
  const { analyze, monday, offset } = await model;
  const send = (key, title, message) =>
    get(
      db
        .from("sr_notices")
        .upsert(
          { uid, key, title, message },
          { onConflict: "uid,key", ignoreDuplicates: true },
        ),
    );
  if (p.goal && stats.done >= p.daily)
    await send(
      "goal" + today,
      "Daily goal reached",
      stats.done + " questions completed today.",
    );
  if (clock < p.notifyAt) return;
  if (p.due && stats.queue.length)
    await send(
      "due" + today,
      "Smart Revision",
      "Your revision plan is ready. Open Smart Revision to review today’s queue.",
    );
  if (p.late && stats.overdue)
    await send(
      "late" + today,
      "Overdue reviews",
      stats.overdue + " questions need another look.",
    );
  if (p.report) {
    const last = analyze(data, "All Platforms", offset(monday(today), -1)),
      r = last.report;
    if (r.attempts)
      await send(
        "week" + r.start,
        "Revision report · " + r.start,
        r.questions +
          " questions · " +
          r.successful +
          " solved · " +
          r.failed +
          " missed · " +
          last.weekly +
          "/" +
          p.weekly +
          " target · " +
          r.consistency +
          "/7 days. Improved: " +
          (r.improved.slice(0, 4).join(", ") || "—") +
          ". Focus: " +
          (r.weak.slice(0, 4).join(", ") || "—"),
      );
  }
}
async function processUser(uid) {
  // Release claimed lease normally, but skip suspended accounts.
  const started = new Date().toISOString();
  try {
    if (!(await require("../services/studentAccess").studentAllowed(uid))) return;
    const data = await snapshot(uid, true);
    const stats = (await model).analyze(data);
    try {
      const prefs = await get(
        db
          .from("user_preferences")
          .select("platform_notifications")
          .eq("user_id", uid)
          .maybeSingle(),
      );
      if ((await require("../services/siteControls").controls()).notifications && prefs?.platform_notifications !== false)
        await notices(
          uid,
          data,
          stats,
          DateTime.now().setZone(data.prefs.zone).toFormat("HH:mm"),
        );
    } catch (e) {
      console.warn("[Revision notifications]", e.code || e.name);
    }
    if (
      data.google &&
      data.issue !== "Authorization expired. Please reconnect."
    )
      try {
        await reconcile(uid, data, stats);
      } catch (e) {
        console.warn("[Calendar sync]", e.code || e.name);
        await get(
          db
            .from("sr_google")
            .update({
              issue:
                e.code === "expired"
                  ? "Authorization expired. Please reconnect."
                  : "Sync delayed. A retry is scheduled.",
            })
            .eq("uid", uid),
        );
      }
  } finally {
    await get(
      db
        .from("sr_settings")
        .update({ lease: null, checked: started })
        .eq("uid", uid),
    );
  }
}
let busy = false;
async function tick() {
  if (busy) return;
  busy = true;
  try {
    const c=await require("../services/siteControls").controls()
    if(c.maintenance||!c.smart_revision)return
    for (let i = 0; i < 12; i++) {
      const users = await get(db.rpc("sr_claim"));
      if (!users?.length) break;
      const results = await Promise.allSettled(users.map(processUser));
      for (const r of results)
        if (r.status === "rejected")
          console.error("[Revision reminder]", r.reason?.code || "failed");
    }
  } catch (e) {
    console.warn("[Smart Revision]", e.code || e.name);
  } finally {
    busy = false;
  }
}
function start() {
  if (process.env.REVISION_JOBS === "off") return;
  setTimeout(tick, 5000).unref();
  setInterval(tick, 60000).unref();
}
module.exports = { start, notices, tick };
