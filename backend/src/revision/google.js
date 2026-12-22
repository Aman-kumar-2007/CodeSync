const crypto = require("node:crypto");
const express = require("express");
const { DateTime } = require("luxon");
const { db, get, model, calendarConfigured, snapshot } = require("./core");
const auth = require("../middleware/auth.middleware");
const router = express.Router();
const digest = (s) => crypto.createHash("sha256").update(s).digest("hex");
const nonce = () => crypto.randomBytes(32).toString("hex");
const isNonce = (value) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const transactionHash = (state, binding) => digest(state + ":" + binding);
const base = "https://www.googleapis.com/calendar/v3";
const scope = "https://www.googleapis.com/auth/calendar.app.created";
const front = process.env.REVISION_SITE || "https://code-sync-track.vercel.app";
const config = () => ({
  client_id: process.env.REVISION_GOOGLE_ID,
  client_secret: process.env.REVISION_GOOGLE_SECRET,
  redirect_uri: process.env.REVISION_GOOGLE_CALLBACK,
});
function key() {
  const bytes = Buffer.from(process.env.REVISION_TOKEN_KEY || "", "base64");
  if (!calendarConfigured()) throw Error("Google Calendar setup required");
  return bytes;
}
function seal(uid, secret) {
  const iv = crypto.randomBytes(12),
    cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(uid));
  return Buffer.concat([
    iv,
    cipher.update(secret, "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");
}
function open(uid, value) {
  const raw = Buffer.from(value, "base64"),
    d = crypto.createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  d.setAAD(Buffer.from(uid));
  d.setAuthTag(raw.subarray(-16));
  return Buffer.concat([d.update(raw.subarray(12, -16)), d.final()]).toString();
}
async function exchange(params) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ ...config(), ...params }),
    signal: AbortSignal.timeout(12000),
  });
  const tokens = await response.json();
  if (!response.ok || !tokens.access_token)
    throw Object.assign(Error("OAuth failed"), {
      code: tokens.error === "invalid_grant" ? "expired" : "oauth",
    });
  return tokens;
}
async function api(token, path, method = "GET", data) {
  const r = await fetch(base + path, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: data && JSON.stringify(data),
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Object.assign(Error("Calendar API"), { code: r.status });
  return r.status === 204 ? {} : r.json();
}
router.post("/connect", auth, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (!calendarConfigured())
    return res.status(503).json({
      message:
        "Automatic calendar sync needs a one-time CodeSync admin setup. You can still set a daily reminder below.",
    });
  try {
    key();
    const state = nonce(), binding = nonce();
    await get(
      db.from("sr_oauth").upsert({
        uid: req.userId,
        hash: transactionHash(state, binding),
        expires: new Date(Date.now() + 600000).toISOString(),
      }),
    );
    const { client_id, redirect_uri } = config();
    res.json({
      state,
      binding,
      url:
        "https://accounts.google.com/o/oauth2/v2/auth?" +
        new URLSearchParams({
          client_id,
          redirect_uri,
          state,
          response_type: "code",
          access_type: "offline",
          scope,
          prompt: "consent",
        }),
    });
  } catch (e) {
    console.warn("[Google connect initiation]", e.code || e.name);
    res
      .status(503)
      .json({
        message:
          "Could not start Google authorization. Retry or check Render logs.",
      });
  }
});
router.get("/callback", async (req, res) => {
  res.set("Cache-Control", "no-store");
  res.set("Referrer-Policy", "no-referrer");
  const { code, state } = req.query;
  const settings = front + "/revision/settings";
  if (typeof code !== "string" || !code || !isNonce(state))
    return res.redirect(settings + "?calendar=cancelled");
  // The redirect carries only Google's response. Completion also needs
  // the binding kept by the initiating tab and a CodeSync bearer token.
  return res.redirect(
    settings + "#" + new URLSearchParams({ calendarCode: code, calendarState: state }),
  );
});
router.post("/complete", auth, express.json({ limit: "8kb" }), async (req, res) => {
  res.set("Cache-Control", "no-store");
  const retry = (status) => res.status(status).json({
    message: "Calendar connection was not completed. Please reconnect.",
  });
  try {
    const { code, state, binding } = req.body || {};
    if (
      typeof code !== "string" ||
      !code ||
      !isNonce(state) ||
      !isNonce(binding)
    )
      return retry(400);
    if (!calendarConfigured()) return retry(503);
    const uid = req.userId;
    const row = await get(
      db
        .from("sr_oauth")
        .delete()
        .eq("uid", uid)
        .eq("hash", transactionHash(state, binding))
        .gt("expires", new Date().toISOString())
        .select("uid")
        .maybeSingle(),
    );
    if (!row) return retry(400);
    const tokens = await exchange({ code, grant_type: "authorization_code" });
    if (!tokens.refresh_token) return retry(503);
    const prior = await get(
      db.from("sr_google").select("calendar").eq("uid", uid).maybeSingle(),
    );
    let calendar = prior?.calendar;
    if (calendar) {
      try {
        await api(
          tokens.access_token,
          "/calendars/" + encodeURIComponent(calendar),
        );
      } catch (e) {
        if (![403, 404, 410].includes(e.code)) throw e;
        calendar = null;
      }
    }
    if (!calendar) {
      calendar = (
        await api(tokens.access_token, "/calendars", "POST", {
          summary: "CodeSync · Smart Revision",
        })
      ).id;
      if (!calendar) throw Error("Missing calendar");
      await get(db.from("sr_events").delete().eq("uid", uid));
    }
    await get(
      db.from("sr_google").upsert({
        uid,
        calendar,
        secret: seal(uid, tokens.refresh_token),
        issue: null,
      }),
    );
    await get(
      db
        .from("sr_settings")
        .update({ checked: null, synced: null })
        .eq("uid", uid),
    );
    return res.json({ ok: true });
  } catch (e) {
    console.warn("[Google connect]", e.code || "failed");
    return retry(503);
  }
});
// One-time setup in Google Calendar's own event editor. No provider tokens needed.
function reminderLink(data, now = DateTime.now()) {
  const { prefs: p } = data;
  const clock = now.setZone(p.zone);
  let start = DateTime.fromISO(clock.toISODate() + "T" + p.time, {
    zone: p.zone,
  });
  if (start <= clock)
    start = DateTime.fromISO(
      clock.plus({ days: 1 }).toISODate() + "T" + p.time,
      { zone: p.zone },
    );
  const stamp = (d) => d.toUTC().toFormat("yyyyMMdd'T'HHmmss'Z'");
  return (
    "https://calendar.google.com/calendar/render?" +
    new URLSearchParams({
      action: "TEMPLATE",
      text: "CodeSync · Daily revision",
      dates: stamp(start) + "/" + stamp(start.plus({ minutes: p.duration })),
      ctz: p.zone,
      details: "Open your current revision queue: " + front + "/revision/queue",
    })
  );
}
router.get("/reminder", auth, async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    res.json({ url: reminderLink(await snapshot(req.userId)) });
  } catch (e) {
    console.warn("[Calendar reminder]", e.code || e.name);
    res
      .status(503)
      .json({
        message: "Could not prepare reminder. Save your schedule and retry.",
      });
  }
});
router.post("/disconnect", auth, async (req, res) => {
  try {
    const uid = req.userId;
    await get(db.from("sr_oauth").delete().eq("uid", uid));
    const prior = await get(
      db.from("sr_google").select("secret").eq("uid", uid).maybeSingle(),
    );
    await get(
      db.from("sr_google").update({ secret: null, issue: null }).eq("uid", uid),
    );
    if (prior?.secret) {
      try {
        await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST",
          body: new URLSearchParams({ token: open(uid, prior.secret) }),
          signal: AbortSignal.timeout(6000),
        });
      } catch {
        console.warn("[Calendar] remote revocation unavailable");
      }
    }
    res.json({ ok: true });
  } catch {
    res.status(503).json({ message: "Disconnect failed. Please retry." });
  }
});
function events(data, stats) {
  const { prefs: p, today } = data;
  const start = DateTime.fromISO(today, { zone: p.zone }),
    end = start.plus({ days: 30 }).toISODate();
  const groups = new Map();
  for (const q of [
    ...stats.queue,
    ...stats.rows.filter((q) => q.due > today && q.due < end),
  ]) {
    const day = q.due;
    if (!groups.has(day)) groups.set(day, []);
    groups.get(day).push(q);
  }
  const result = new Map();
  for (const [day, rows] of groups) {
    const when = DateTime.fromISO(day + "T" + p.time, { zone: p.zone });
    if (!when.isValid) throw Error("Invalid date");
    const display = (d) => ({ dateTime: d.toISO(), timeZone: p.zone });
    const description = rows
      .map((q) => q.title + "\n" + q.url)
      .join("\n\n")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
    result.set(day, {
      summary: "Smart Revision · " + rows.length + " questions",
      description,
      start: display(when),
      end: display(when.plus({ minutes: p.duration })),
      reminders: {
        useDefault: false,
        overrides: [{ method: "popup", minutes: p.reminder }],
      },
    });
  }
  return result;
}
async function reconcile(uid, data, stats) {
  const conn = await get(
    db.from("sr_google").select("*").eq("uid", uid).maybeSingle(),
  );
  if (!conn?.secret) return;
  const desired = events(data, stats);
  const old = await get(
    db.from("sr_events").select("*").eq("uid", uid).gte("day", data.today),
  );
  const prior = new Map(old.map((e) => [e.day, e]));
  let token;
  const root = "/calendars/" + encodeURIComponent(conn.calendar) + "/events";
  async function call(path, method, obj, retry = true) {
    if (!token)
      token = (
        await exchange({
          grant_type: "refresh_token",
          refresh_token: open(uid, conn.secret),
        })
      ).access_token;
    try {
      return await api(token, root + path, method, obj);
    } catch (e) {
      if (retry && e.code === 401) {
        token = null;
        return call(path, method, obj, false);
      }
      throw e;
    }
  }
  for (const [day, body] of desired) {
    const hash = digest(JSON.stringify(body)),
      mapping = prior.get(day);
    if (mapping?.hash === hash && !conn.issue) continue;
    const id = mapping?.event_id || digest(uid + conn.calendar + day);
    const insert = async () => {
      try {
        await call("", "POST", { id, ...body });
      } catch (e) {
        if (e.code !== 409) throw e;
        await call("/" + id, "PUT", body);
      }
    };
    if (mapping) {
      try {
        await call("/" + id, "PUT", body);
      } catch (e) {
        if (![404, 410].includes(e.code)) throw e;
        await insert();
      }
    } else await insert();
    await get(db.from("sr_events").upsert({ uid, day, event_id: id, hash }));
  }
  for (const row of old)
    if (!desired.has(row.day) && row.hash) {
      try {
        await call("/" + row.event_id, "DELETE");
      } catch (e) {
        if (![404, 410].includes(e.code)) throw e;
      }
      await get(
        db
          .from("sr_events")
          .update({
            event_id: crypto.randomBytes(24).toString("hex"),
            hash: null,
          })
          .eq("uid", uid)
          .eq("day", row.day),
      );
    }
  if (conn.issue)
    await get(db.from("sr_google").update({ issue: null }).eq("uid", uid));
}
module.exports = {
  router,
  reconcile,
  events,
  open,
  seal,
  exchange,
  reminderLink,
};
