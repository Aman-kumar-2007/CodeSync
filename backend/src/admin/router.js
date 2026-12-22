const express = require("express");
const { rateLimit } = require("express-rate-limit");
const cors = require("cors");
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ops = [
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
    express.json({ limit: "3kb" }),
  );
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
    async (req, res) => {
      const { data, error } = await db.rpc("cs_console_v1", {
        actor_id: req.staffId,
        sid: req.sid,
        op: req.params.op,
        args: req.body,
      });
      if (error?.code === "42501")
        return res
          .status(403)
          .json({ error: "Access denied. Check membership and session." });
      if (error) throw error;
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
