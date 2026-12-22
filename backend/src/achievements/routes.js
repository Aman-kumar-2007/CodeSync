const router = require("express").Router();
const { collect, action } = require("./service");
const { resolve } = require("./seasons");
const valid = (id) =>
  typeof id === "string" &&
  (Boolean(resolve(id)) ||
    /^custom-[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id));
router.use(require("../middleware/auth.middleware"));
router.use((req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (e) {
    console.warn("[badges]", e.code || e.name);
    res
      .status(503)
      .json({ message: "Achievements are unavailable. Please try again." });
  }
};
router.post(
  "/collect",
  handle(async (req, res) => {
    const state = await collect(req.userId);
    res.json(state);
  }),
);
router.post(
  "/claim",
  handle(async (req, res) => {
    const id = req.body?.id;
    if (!valid(id))
      return res.status(400).json({ message: "Unknown achievement." });
    res.json(await action(req.userId, "claim", { id }));
  }),
);
router.post(
  "/featured",
  handle(async (req, res) => {
    const { ids, version } = req.body || {};
    if (
      !Number.isSafeInteger(version) ||
      version < 0 ||
      !Array.isArray(ids) ||
      ids.length > 3 ||
      new Set(ids).size !== ids.length ||
      !ids.every(valid)
    )
      return res
        .status(400)
        .json({ message: "Select up to three different badges." });
    const result = await action(req.userId, "feature", { ids, version });
    if (result.conflict)
      return res
        .status(409)
        .json({ message: "Your selection changed. Refresh and retry." });
    if (result.invalid)
      return res
        .status(400)
        .json({ message: "Only unlocked badges can be featured." });
    res.json(result);
  }),
);
module.exports = router;
