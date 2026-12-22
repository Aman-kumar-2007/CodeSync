const express = require("express");
const { rateLimit } = require("express-rate-limit");
const cors = require("cors");
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const catalog = require("../achievements/catalog");
const providers = ["LEETCODE", "CODEFORCES", "GITHUB", "GFG"];
const writes = ["notify", "publish", "withdraw", "review"];
const v4 = [
  ...writes,
  "leaderboard",
  "badges",
  "holders",
  "preview",
  "notifications",
  "announcements",
  "platforms",
  "sync",
  "talent",
];
const isId = (x) => typeof x === "string" && uuid.test(x);
const badge = (x) => catalog.some((b) => b.id === x);
function audience(b) {
  return (
    (b.audience === "all" && b.key === "") ||
    (b.audience === "student" && isId(b.key)) ||
    (b.audience === "platform" && providers.includes(b.key)) ||
    (b.audience === "badge" && badge(b.key))
  );
}
const ops = [
  ...v4,
  "check",
  "me",
  "students",
  "overview",
  "staff",
  "access",
  "audit",
  "export",
  "contests",
  "platforms",
  "sync",
  "talent",
  "compare",
];
function validate(op, b) {
  if (!ops.includes(op) || !b || Array.isArray(b) || typeof b !== "object")
    return false;
  const only = (...keys) => Object.keys(b).every((k) => keys.includes(k));
  const valid = (v, max) =>
    typeof v === "string" &&
    v.trim().length > 0 &&
    v.length <= max &&
    !v.includes("\0");
  if (op === "review")
    return (
      only("uid", "reason", "flagged") &&
      isId(b.uid) &&
      valid(b.reason, 180) &&
      typeof b.flagged === "boolean"
    );
  if (op === "holders") return only("key") && badge(b.key);
  if (op === "preview") return only("audience", "key") && audience(b);
  if (op === "withdraw") return only("id") && isId(b.id);
  if (op === "notify" || op === "publish") {
    const allowed = ["title", "body", "id", "audience", "key"];
    if (
      !isId(b.id) ||
      !valid(b.title, 80) ||
      !valid(b.body, 500) ||
      !audience(b)
    )
      return false;
    if (op === "notify")
      return (
        only(...allowed, "expected") &&
        Number.isSafeInteger(b.expected) &&
        b.expected > 0
      );
    const date = (v) =>
      typeof v === "string" &&
      v.length <= 32 &&
      Number.isFinite(Date.parse(v)) &&
      new Date(v).toISOString() === v;
    return (
      only(...allowed, "starts", "ends") &&
      date(b.ends) &&
      (b.starts === null || date(b.starts)) &&
      Date.parse(b.ends) > Math.max(Date.now(), Date.parse(b.starts) || 0)
    );
  }
  if (["platforms", "sync"].includes(op) && b.provider !== undefined) {
    if (!["all", ...providers].includes(b.provider)) return false;
    const { provider, ...rest } = b;
    b = rest;
  }
  if (op === "leaderboard" && b.filter === "flagged")
    b = { ...b, filter: "all" };
  if (op === "compare")
    return (
      Object.keys(b).length === 2 &&
      [7, 14, 30, 90].includes(b.days) &&
      Array.isArray(b.ids) &&
      b.ids.length > 0 &&
      b.ids.length <= 4 &&
      b.ids.every((id) => typeof id === "string" && uuid.test(id))
    );
  if (op === "access")
    return (
      Object.keys(b).length === 3 &&
      typeof b.uid === "string" &&
      uuid.test(b.uid) &&
      ["ADMIN", "MODERATOR", "DISABLED"].includes(b.role) &&
      typeof b.reason === "string" &&
      b.reason.trim().length >= 5 &&
      b.reason.length <= 200
    );
  return (
    Object.keys(b).every((k) =>
      ["page", "days", "search", "filter"].includes(k),
    ) &&
    !Object.values(b).includes(null) &&
    Number.isInteger(b.page ?? 1) &&
    (b.page ?? 1) > 0 &&
    (b.page ?? 1) <= 10000 &&
    [7, 14, 30, 90].includes(b.days ?? 30) &&
    typeof (b.search ?? "") === "string" &&
    (b.search ?? "").length <= 80 &&
    ["all", "active", "inactive", "unknown"].includes(b.filter ?? "all")
  );
}
module.exports = (db, origin) => {
  const router = express.Router();
  const limiter = (limit, byUser = false) =>
    rateLimit({
      windowMs: 60000,
      limit,
      standardHeaders: "draft-7",
      legacyHeaders: false,
      ...(byUser
        ? { keyGenerator: (req) => req.staffId }
        : { validate: { xForwardedForHeader: false } }),
      message: { error: "Slow down and retry in a minute." },
    });
  router.use(
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      if (req.get("origin") !== origin)
        return res.status(403).json({ error: "Origin denied" });
      next();
    },
    cors({
      origin,
      methods: ["POST"],
      allowedHeaders: ["Authorization", "Content-Type"],
    }),
    limiter(600),
    express.json({ limit: "6kb" }),
  );
  const writeLimit = limiter(10, true);
  router.post(
    "/:op",
    async (req, res, next) => {
      const { op } = req.params;
      if (!validate(op, req.body))
        return res.status(400).json({ error: "Invalid request" });
      const token = req
        .get("authorization")
        ?.match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/)?.[1];
      const deny = () => res.status(401).json({ error: "Sign in again" });
      if (!token) return deny();
      const { data, error } = await db.auth.getUser(token);
      if (error || !data?.user) return deny();
      // Only inspect the same token after Supabase has verified it.
      let claims;
      try {
        claims = JSON.parse(Buffer.from(token.split(".")[1], "base64url"));
      } catch {
        return deny();
      }
      if (claims?.sub !== data.user.id || !uuid.test(claims.session_id))
        return deny();
      if (op !== "check" && claims.aal !== "aal2")
        return res.status(403).json({ error: "MFA required" });
      if (
        op === "access" &&
        !claims.amr?.some(
          (x) =>
            x.method === "totp" &&
            Math.abs(Date.now() / 1000 - x.timestamp) < 300,
        )
      )
        return res.status(403).json({
          error:
            "Sign in again to confirm a staff change within five minutes of MFA.",
        });
      req.staffId = data.user.id;
      req.sid = claims.session_id;
      next();
    },
    limiter(60, true),
    (req, res, next) =>
      writes.includes(req.params.op) ? writeLimit(req, res, next) : next(),
    async (req, res) => {
      const { data, error } = await db.rpc(
        v4.includes(req.params.op) ? "cs_console_v4" : "cs_console_v1",
        {
          actor_id: req.staffId,
          sid: req.sid,
          op: req.params.op,
          args: req.body,
        },
      );
      if (error?.code === "42501")
        return res
          .status(403)
          .json({ error: "Access denied. Check membership and session." });
      if (error?.code === "22023")
        return res
          .status(409)
          .json({ error: "Check schedule or refresh the audience preview." });
      if (error) throw error;
      if (req.params.op === "badges")
        return res.json({ data: { catalog, counts: data } });
      res.json({ data });
    },
  );
  router.use((err, req, res, next) => {
    if (err.status === 400 || err.status === 413)
      return res.status(err.status).json({ error: "Invalid body" });
    console.error(
      "Admin request failed",
      req.method,
      Number(err.status) || 500,
    );
    res.status(503).json({ error: "Admin service unavailable" });
  });
  return router;
};
