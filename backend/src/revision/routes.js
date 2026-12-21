const express = require("express"),
  router = express.Router();
const {
  db,
  check,
  str,
  date,
  uuid,
  question,
  settings,
  apply,
  snapshot,
  get,
} = require("./core");
const crypto = require("node:crypto");
const wrap = (fn) => async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    await fn(req, res);
  } catch (e) {
    if (e.status === 400) return res.status(400).json({ message: e.message });
    if (e.code === "23505" || e.code === "P0001")
      return res.status(409).json({
        message:
          e.code === "23505"
            ? "That name is already used."
            : "Question changed or date invalid. Refresh and retry.",
      });
    console.error("[revision]", e.code || e.name);
    res.status(503).json({
      message: "Could not complete this request. Check the migration or retry.",
    });
  }
};
router.use(require("../middleware/auth.middleware"));
router.get(
  "/",
  wrap(async (req, res) => res.json(await snapshot(req.userId, true))),
);
router.get(
  "/history/:id",
  wrap(async (req, res) => {
    const page = Number(req.query.page || 1);
    check(
      uuid(req.params.id) &&
        Number.isSafeInteger(page) &&
        page > 0 &&
        page <= 10000,
    );
    res.json(
      await get(
        db
          .from("sr_history")
          .select(
            "day,outcome,next_due,practice,at_time,automatic,previous_due",
          )
          .eq("uid", req.userId)
          .eq("qid", req.params.id)
          .order("at_time", { ascending: false })
          .range(20 * (page - 1), 20 * page - 1),
      ),
    );
  }),
);
const syncing = new Set();
router.post(
  "/:op",
  wrap(async (req, res) => {
    const u = req.userId,
      op = req.params.op,
      p = req.body;
    check(p && typeof p === "object");
    let input = {};
    if (op === "import") {
      check(
        Array.isArray(p) && p.length && p.length <= 1000,
        "Use 1–1000 rows per batch",
      );
      input = p.map(question);
    } else if (op === "sheet") {
      check(!p.id || uuid(p.id));
      input = { id: p.id, name: p.remove && p.id ? null : str(p.name, 80) };
    } else if (op === "sheet_members") {
      check(uuid(p.id) && typeof p.present === "boolean");
      check(
        Array.isArray(p.ids) &&
          p.ids.length > 0 &&
          p.ids.length <= 1000 &&
          p.ids.every(uuid),
        "Select 1–1000 questions",
      );
      input = { id: p.id, present: p.present, ids: [...new Set(p.ids)] };
    } else if (op === "settings") input = await settings(p);
    else if (op === "edit" || op === "rate") {
      check(uuid(p.id) && Number.isInteger(p.version));
      input = { id: p.id, version: p.version };
      if (op === "rate") {
        check(
          uuid(p.request) &&
            ["Forgot", "Hard", "Good", "Easy", "Move", "Skip"].includes(
              p.outcome,
            ),
        );
        Object.assign(input, {
          request: p.request,
          outcome: p.outcome,
          practice: p.practice === true,
        });
        if (p.outcome === "Move") input.date = date(p.date);
      } else {
        for (const name of ["deleted", "star", "saved"])
          if (name in p) {
            check(typeof p[name] === "boolean");
            input[name] = p[name];
          }
        if ("sheets" in p) {
          check(Array.isArray(p.sheets) && p.sheets.every(uuid));
          input.sheets = p.sheets;
        }
        if ("notes" in p) input.notes = str(p.notes, 10000, true);
        if (p.meta) {
          const row = question(p.meta);
          const original = await get(
            db
              .from("sr_questions")
              .select("platform,key")
              .eq("uid", u)
              .eq("id", p.id)
              .maybeSingle(),
          );
          check(
            original &&
              original.platform === row.platform &&
              original.key === row.key,
            "Keep the same problem link. Add a new question to change its identity.",
          );
          input.meta = row.meta;
        }
      }
    } else if (op === "practice") {
      check(
        Array.isArray(p.ids) &&
          p.ids.length &&
          p.ids.length <= 10000 &&
          p.ids.every(uuid) &&
          [3, 4, 5].includes(p.size),
      );
      // Validate the randomly selected subset without placing the entire library in a URL.
      const ids = [...new Set(p.ids)];
      const picked = [];
      while (ids.length && picked.length < p.size)
        picked.push(ids.splice(crypto.randomInt(ids.length), 1)[0]);
      const records = await get(
        db
          .from("sr_questions")
          .select("id,version")
          .eq("uid", u)
          .eq("deleted", false)
          .in("id", picked),
      );
      check(records.length === picked.length);
      input = {
        items: picked.map((id) => records.find((q) => q.id === id)),
        started: new Date().toISOString(),
      };
    } else if (op === "sync") {
      check(!syncing.has(u), "Sync in progress");
      syncing.add(u);
      try {
        const cf = await get(
          db
            .from("platform_accounts")
            .select("username")
            .eq("user_id", u)
            .eq("platform", "CODEFORCES")
            .eq("verification_status", "VERIFIED")
            .maybeSingle(),
        );
        if (cf)
          await require("../services/platforms/codeforces.service").saveCodeforcesProblemActivity(
            u,
            cf.username,
          );
      } finally {
        syncing.delete(u);
      }
    } else check(false);
    const result = await apply(u, op, input);
    if (["rate", "sheet_members", "edit"].includes(op)) require("../achievements/service").record(u);
    res.json(result);
  }),
);
module.exports = router;
