const express = require("express");
const crypto = require("node:crypto");
const db = require("../config/supabase");
const auth = require("../middleware/auth.middleware");
const router = express.Router();
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
const secret = () => crypto.randomBytes(32).toString("hex");
const valid = (value) =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const until = (ms) => new Date(Date.now() + ms).toISOString();
function check(result) {
  if (result.error) throw result.error;
  return result.data;
}
function run(fn) {
  return async (req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await fn(req, res);
    } catch (e) {
      console.error("[LC import]", e.code || "request failed");
      res
        .status(503)
        .json({ message: "Import temporarily unavailable. Retry later." });
    }
  };
}
router.get("/status", auth, run(async (req, res) => {
  const device = check(await db.from("cs_lc_devices")
    .select("handle,account_id,expires_at").eq("user_id", req.userId)
    .eq("pending", false).gt("expires_at", until(0)).maybeSingle());
  const account = device && check(await db.from("platform_accounts")
    .select("id").eq("id", device.account_id).eq("user_id", req.userId)
    .eq("platform", "LEETCODE").eq("verification_status", "VERIFIED").eq("username", device.handle).maybeSingle());
  res.json({ connected: Boolean(device && account) });
}));
router.post(
  "/code",
  auth,
  run(async (req, res) => {
    const account = check(
      await db
        .from("platform_accounts")
        .select("id,username")
        .eq("user_id", req.userId)
        .eq("platform", "LEETCODE")
        .eq("verification_status", "VERIFIED")
        .maybeSingle(),
    );
    if (!account)
      return res
        .status(409)
        .json({ message: "Verify LeetCode in Student Profile first." });
    const code = secret();
    check(
      await db
        .from("cs_lc_devices")
        .upsert({
          user_id: req.userId,
          account_id: account.id,
          handle: account.username,
          pending: true,
          secret_hash: hash(code),
          expires_at: until(300000),
        }),
    );
    res.json({ code, handle: account.username });
  }),
);
router.delete(
  "/code",
  auth,
  run(async (req, res) => {
    check(await db.from("cs_lc_devices").delete().eq("user_id", req.userId));
    res.json({ ok: true });
  }),
);
router.get(
  "/library",
  auth,
  run(async (req, res) => {
    const page = Number(req.query.page || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 10000)
      return res.sendStatus(400);
    const start = (page - 1) * 25;
    const result = await db
      .from("cs_lc_library")
      .select("slug,number,title,difficulty,tags,first_solved_at", {
        count: "exact",
      })
      .eq("user_id", req.userId)
      .is("deleted_at", null)
      .order("imported_at", { ascending: false })
      .order("slug")
      .range(start, start + 24);
    res.json({ rows: check(result), total: result.count });
  }),
);
router.post(
  "/pair",
  run(async (req, res) => {
    const code = req.body?.code;
    if (!valid(code))
      return res
        .status(400)
        .json({ message: "Paste the 64-character pairing code." });
    const token = secret();
    const row = check(
      await db
        .from("cs_lc_devices")
        .update({
          secret_hash: hash(token),
          pending: false,
          expires_at: until(30 * 86400000),
        })
        .eq("secret_hash", hash(code))
        .eq("pending", true)
        .gt("expires_at", until(0))
        .select("handle,user_id")
        .maybeSingle(),
    );
    if (!row)
      return res
        .status(401)
        .json({ message: "Code expired or used. Generate a new one." });
    if (!(await require("../services/studentAccess").studentAllowed(row.user_id))) return res.sendStatus(403);
    res.json({ token, handle: row.handle });
  }),
);
router.post(
  "/disconnect",
  run(async (req, res) => {
    const token = req.get("Authorization")?.match(/^Device ([a-f0-9]{64})$/)?.[1];
    if (!valid(token)) return res.sendStatus(401);
    // Idempotent retries must never revoke a newer pairing.
    check(await db.from("cs_lc_devices").delete()
      .eq("secret_hash", hash(token)).eq("pending", false));
    res.json({ ok: true });
  }),
);
function normalize(r) {
  const str = (v, n) =>
    typeof v === "string" &&
    v.trim().length > 0 &&
    v.length <= n &&
    !/[\x00-\x1f]/.test(v);
  if (
    !r ||
    !str(r.slug, 200) ||
    !/^[a-z0-9][a-z0-9-]*$/.test(r.slug) ||
    !str(r.title, 250) ||
    (r.number != null && !str(r.number, 40)) ||
    !["Easy", "Medium", "Hard", null].includes(r.difficulty) ||
    !Array.isArray(r.tags) ||
    r.tags.length > 40 ||
    !r.tags.every((t) => str(t, 80)) ||
    (r.solved != null &&
      (!str(r.solved, 40) ||
        !(Date.parse(r.solved) > 0 && Date.parse(r.solved) <= Date.now())))
  )
    return null;
  return {
    slug: r.slug,
    title: r.title.trim(),
    number: r.number ?? null,
    difficulty: r.difficulty,
    tags: [...new Set(r.tags)],
    solved: r.solved ? new Date(r.solved).toISOString() : null,
  };
}
router.post(
  "/batch",
  run(async (req, res) => {
    const token = req
      .get("Authorization")
      ?.match(/^Device ([a-f0-9]{64})$/)?.[1];
    if (!valid(token)) return res.sendStatus(401);
    const { handle, rows } = req.body || {};
    if (
      typeof handle !== "string" ||
      !handle ||
      handle.length > 100 ||
      !Array.isArray(rows) ||
      rows.length > 100
    )
      return res.sendStatus(400);
    const clean = rows.map(normalize);
    if (clean.includes(null))
      return res
        .status(400)
        .json({ message: "Invalid problem metadata. Check your file." });
    const device=check(await db.from("cs_lc_devices").select("user_id").eq("secret_hash",hash(token)).eq("pending",false).gt("expires_at",until(0)).maybeSingle());
    if(!device || !(await require("../services/studentAccess").studentAllowed(device.user_id))) return res.sendStatus(403);
    const result = check(
      await db.rpc("cs_lc_import", {
        p_hash: hash(token),
        p_handle: handle,
        p_rows: clean,
      }),
    );
    if (!result)
      return res
        .status(401)
        .json({
          message: "Connection expired or account changed. Pair again.",
        });
    res.json(result);
  }),
);
module.exports = router;
