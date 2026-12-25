const express = require("express");
const { rateLimit } = require("express-rate-limit");
const cors = require("cors");
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const { current, annual, resolve } = require("../achievements/seasons");
const year = () =>
  Number(
    new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
    }).format(new Date()),
  );
const v5 = [
  "platforms",
  "sync",
  "badges",
  "holders",
  "health",
  "rewind",
  "tickets",
  "settings",
  "security",
  "configure",
  "createbadge",
  "grant",
  "revoke",
  "triage",
];
const custom = (x) =>
  typeof x === "string" && x.startsWith("custom-") && uuid.test(x.slice(7));
const providers = ["LEETCODE", "CODEFORCES", "GITHUB", "GFG"];
const performanceMetrics = ["all", "questions", "github_contributions", "current_streak", "max_streak", "lc_rating", "cf_rating", "score", "active_days", "period_submissions", "period_github_contributions", "lc_solved", "cf_solved", "gfg_solved", "dev_days", "cp_days", "dsa_days"];
const performanceOps = ["students", "export", "compare", "leaderboard", "talent"];
const v7Ops = ["studentDeletionReview", "studentDetails", "studentRestrict", "studentSync", "integrity", "quarantineActivity", "backupHistory", "snapshot", "writeRecovery", "accountSettings", "saveAdminName", "revokeOwnSessions", "passwordAuthorize", "mfaAuthorize"];
const previewOps=["previewAccess","previewUsers","grantPreviewAccess","revokePreviewAccess"];
const ownershipOps=["ownershipStatus","ownershipRequest","ownershipAccept","ownershipCancel"];
const ownershipWrites=ownershipOps.slice(1);
const MFA_WINDOW_SECONDS = 4 * 60 * 60;
const freshOps = ["grantPreviewAccess","revokePreviewAccess","savePageMaintenance", "savePublicSheet", "addSheetProblem", "saveMentorSettings", "studentDeletionReview", "studentRestrict", "studentSync", "quarantineActivity", "snapshot", "writeRecovery", "revokeOwnSessions", "passwordAuthorize", "mfaAuthorize"];
const configOps = ["siteSettings", "saveSite", "stafflookup", "revokeSessions"];
const configFlags = ["maintenance", "registration", "smart_revision", "achievements", "leaderboard", "public_profiles", "notifications", "rewind", "leetcode", "codeforces", "github", "gfg", "auto_sync", "feedback", "awards"];
const writes = [...ownershipWrites,...freshOps, "saveAdminName", "access", "saveSite", "revokeSessions",
  "createbadge",
  "grant",
  "revoke",
  "configure",
  "triage",
  "notify",
  "publish",
  "withdraw",
  "review",
];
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
const badge = (x) =>
  custom(x) ||
  Boolean(resolve(x) && (!resolve(x).year || resolve(x).year <= year()));
function audience(b) {
  return (
    (b.audience === "all" && b.key === "") ||
    (b.audience === "student" && isId(b.key)) ||
    (b.audience === "platform" && providers.includes(b.key)) ||
    (b.audience === "badge" && badge(b.key))
  );
}
const ops = [...ownershipOps,...previewOps,"pageMaintenance", "savePageMaintenance", "topPerformers", "sheetsAdmin", "savePublicSheet", "addSheetProblem", "mentorSettings", "saveMentorSettings", "roadmapSignals", "roadmapInsights", "roadmapInsightDetail", ...v7Ops, ...configOps,
...v5,
...v4,
  "check",
  "sessionStatus",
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
  const reason = (v) => valid(v, 200) && v.trim().length >= 5;
  if(op==="ownershipStatus")return only();
  if(op==="ownershipRequest")return only("email","reason")&&valid(b.email,254)&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email.trim())&&reason(b.reason);
  if(ownershipWrites.includes(op))return only("id")&&isId(b.id);
  if (op === "sessionStatus") return only();
  if (["integrity", "backupHistory", "accountSettings", "snapshot", "revokeOwnSessions", "passwordAuthorize", "mfaAuthorize"].includes(op)) return only();
  if (["sheetsAdmin","savePublicSheet","addSheetProblem"].includes(op)) return require("../sheets/validation").admin(op,b);
  if (previewOps.includes(op)) return require("../services/maintenancePreview").validate(op,b);
  if (["pageMaintenance","savePageMaintenance"].includes(op)) return require("../services/pageMaintenance").validate(op,b);
  if (op === "topPerformers") {
    const validDate=typeof b.anchor==="string" && /^\d{4}-\d{2}-\d{2}$/.test(b.anchor) && Number.isFinite(Date.parse(b.anchor)) && new Date(b.anchor).toISOString().slice(0,10)===b.anchor;
    return only("period","anchor") && ["week","month","year"].includes(b.period) && validDate && b.anchor>="2000-01-01";
  }
  if (op === "mentorSettings") return only();
  if (op === "saveMentorSettings") return only("enabled","daily_messages","daily_calls","shared_calls","revision","reason") && typeof b.enabled==="boolean" && Number.isInteger(b.daily_messages)&&b.daily_messages>=1&&b.daily_messages<=50&&Number.isInteger(b.daily_calls)&&b.daily_calls>=b.daily_messages&&b.daily_calls<=150&&Number.isInteger(b.shared_calls)&&b.shared_calls>=1&&b.shared_calls<=2000&&Number.isSafeInteger(b.revision)&&b.revision>=0&&valid(b.reason,180)&&b.reason.trim().length>=5;
  if (op === "roadmapInsights") return only("page","search","track","status") &&
    Number.isInteger(b.page) && b.page>=1 && b.page<=999999 &&
    typeof b.search==="string" && b.search.length<=80 && !b.search.includes("\0") &&
    ["all","dsa","cp","frontend","backend","fullstack","custom"].includes(b.track) &&
    ["all","not_started","in_progress","completed"].includes(b.status);
  if (op === "roadmapInsightDetail") return only("id") && isId(b.id);
  if (op === "roadmapSignals") return only("ids") && Array.isArray(b.ids) && b.ids.length >= 1 && b.ids.length <= 25 && b.ids.every(isId) && new Set(b.ids).size === b.ids.length;
  if (op === "studentDetails") return only("uid") && isId(b.uid);
  if (op === "studentRestrict") return only("ids", "suspended", "reason") && Array.isArray(b.ids) && b.ids.length >= 1 && b.ids.length <= 25 && new Set(b.ids).size === b.ids.length && b.ids.every(isId) && typeof b.suspended === "boolean" && reason(b.reason);
  if (op === "studentDeletionReview") return only("uid", "confirm", "reason") && isId(b.uid) && b.confirm === b.uid && reason(b.reason);
  if (op === "studentSync") return only("uid", "reason") && isId(b.uid) && reason(b.reason);
  if (op === "quarantineActivity") return only("expected", "confirm", "reason") && Number.isInteger(b.expected) && b.expected >= 1 && b.expected <= 500 && b.confirm === "QUARANTINE" && reason(b.reason);
  if (op === "writeRecovery") return only("kind", "label", "note", "digest") && ["external_backup", "restore_drill"].includes(b.kind) && valid(b.label, 120) && b.label.trim().length >= 3 && valid(b.note, 240) && b.note.trim().length >= 5 && (b.digest === null || typeof b.digest === "string" && /^[a-f0-9]{64}$/.test(b.digest));
  if (op === "saveAdminName") return only("name") && valid(b.name, 45) && b.name.trim().length >= 2;
  if (op === "saveSite") return only(...configFlags, "revision", "message", "sync_hours", "manual_daily", "cache_seconds", "run_retention", "hours", "reason") && configFlags.every(k => typeof b[k] === "boolean") && Number.isSafeInteger(b.revision) && b.revision >= 0 && valid(b.message, 240) && b.message.trim().length >= 5 && valid(b.reason, 180) && b.reason.trim().length >= 5 && [6, 8, 12, 24].includes(b.sync_hours) && [2, 4, 8, 12, 24, 48].includes(b.manual_daily) && [15, 30, 60, 120].includes(b.cache_seconds) && [7, 30, 90].includes(b.run_retention) && [6, 12, 24, 48].includes(b.hours);
  if (op === "stafflookup") return only("email") && valid(b.email, 254) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email);
  if (op === "revokeSessions") return only("uid", "reason") && isId(b.uid) && valid(b.reason, 200) && b.reason.trim().length >= 5;
  if (op === "configure")
    return (
      only("hours", "feedback", "awards") &&
      [6, 12, 24, 48].includes(b.hours) &&
      typeof b.feedback === "boolean" &&
      typeof b.awards === "boolean"
    );
  if (op === "triage")
    return (
      only("id", "state") &&
      isId(b.id) &&
      ["Open", "In progress", "Resolved"].includes(b.state)
    );
  if (op === "createbadge")
    return (
      only("name", "description", "rarity", "icon") &&
      valid(b.name, 60) &&
      b.name.trim().length >= 3 &&
      ![...current, ...annual].some(
        (x) => x.name.toLowerCase() === b.name.trim().toLowerCase(),
      ) &&
      valid(b.description, 240) &&
      b.description.trim().length >= 5 &&
      ["Rare", "Epic", "Legendary", "Exclusive"].includes(b.rarity) &&
      ["medal", "code", "trophy", "branch"].includes(b.icon)
    );
  if (["grant", "revoke"].includes(op))
    return (
      only("key", "uid", "reason") &&
      custom(b.key) &&
      isId(b.uid) &&
      valid(b.reason, 180) &&
      b.reason.trim().length >= 5
    );
  if (op === "review")
    return (
      only("uid", "reason", "flagged") &&
      isId(b.uid) &&
      valid(b.reason, 180) &&
      typeof b.flagged === "boolean"
    );
  if (op === "holders")
    return (
      only("key", "page") &&
      badge(b.key) &&
      Number.isInteger(b.page ?? 1) &&
      (b.page ?? 1) > 0 &&
      (b.page ?? 1) <= 10000
    );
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
  if (b.metric !== undefined) {
    if (!performanceOps.includes(op) || op === "compare" || !performanceMetrics.includes(b.metric)) return false;
    const { metric, ...rest } = b;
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
    (req,res,next)=>express.json({limit:req.path==="/savePublicSheet"?"96kb":"6kb"})(req,res,next),
  );
  const writeLimit = limiter(10, true);
  const scanLimit = limiter(4, true);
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
      if (op !== "check") {
        if (claims.aal !== "aal2")
          return res.status(403).json({ code: "MFA_REQUIRED", error: "MFA required" });
        const now = Math.floor(Date.now() / 1000);
        // Timestamp originates from Supabase's verified TOTP authentication,
        // not token issue/refresh time. Refresh cannot extend the window.
        const valid = Array.isArray(claims.amr) && claims.amr.some(x =>
          x?.method === "totp" && Number.isInteger(x.timestamp) &&
          x.timestamp <= now && now - x.timestamp < MFA_WINDOW_SECONDS);
        if (!valid)
          return res.status(403).json({ code: "MFA_EXPIRED",
            error: "Your 4-hour admin verification has ended. Verify your authenticator to continue." });
      }
      if(ownershipWrites.includes(op)){
        const now=Math.floor(Date.now()/1000);
        const timestamps=(claims.amr||[]).filter(x=>x?.method==="totp"&&Number.isInteger(x.timestamp)&&x.timestamp<=now&&now-x.timestamp<300).map(x=>x.timestamp);
        if(!timestamps.length)return res.status(403).json({code:"OWNERSHIP_MFA_REQUIRED",error:"Verify your authenticator within five minutes before this ownership action."});
        req.ownershipFreshAt=Math.max(...timestamps);
      }
      req.staffId = data.user.id;
      req.sid = claims.session_id;
      next();
    },
    limiter(60, true),
    (req, res, next) =>
      writes.includes(req.params.op) ? writeLimit(req, res, next) : next(),
    (req, res, next) => ["integrity", "snapshot"].includes(req.params.op) ? scanLimit(req, res, next) : next(),
    async (req, res) => {
      const start = Date.now();
      // Legacy leaderboard/talent clients retain their original response shape.
      const performance = req.params.op === "compare" ||
        (["students", "export", "leaderboard", "talent"].includes(req.params.op) && req.body.metric !== undefined);
      const { data, error } = await db.rpc(
        ownershipOps.includes(req.params.op) ? "cs_console_ownership" : ["staff","stafflookup","access"].includes(req.params.op) ? "cs_console_staff_directory" : previewOps.includes(req.params.op) ? "cs_console_maintenance_preview" : req.params.op === "studentDetails" ? "cs_console_student_profile_details" : ["pageMaintenance","savePageMaintenance"].includes(req.params.op) ? "cs_console_page_maintenance" : req.params.op === "topPerformers" ? "cs_console_top_performers" : ["sheetsAdmin","savePublicSheet","addSheetProblem"].includes(req.params.op) ? "cs_console_sheets" : ["mentorSettings","saveMentorSettings"].includes(req.params.op) ? "cs_console_mentor" : ["roadmapInsights","roadmapInsightDetail"].includes(req.params.op) ? "cs_console_roadmap_insights" : req.params.op === "roadmapSignals" ? "cs_console_roadmap" : performance ? "cs_console_performance" : "cs_console_v7",
        {
          actor_id: req.staffId,
          sid: req.sid,
          op: req.params.op === "sessionStatus" ? "check" : req.params.op,
          args:
            ownershipWrites.includes(req.params.op) ? {...req.body,freshAt:req.ownershipFreshAt} : req.params.op === "grant"
              ? {
                ...req.body,
                catalog: {
                  rules: current.map(({ id, metric, goal }) => ({
                    id,
                    metric,
                    goal,
                  })),
                  annual,
                },
              }
              : req.body,
        },
      );
      if(ownershipOps.includes(req.params.op)&&error){
        if(["PGRST202","42883"].includes(error.code))return res.status(503).json({error:"Apply the Ownership Transfer SQL migration first."});
        if(error.code==="CS003")return res.status(403).json({code:"OWNERSHIP_MFA_REQUIRED",error:"Fresh authenticator verification required."});
        if(error.code==="CS004"||error.code==="CS001")return res.status(409).json({error:"Recipient eligibility is invalid or has changed. Use an enabled, verified non-student staff account."});
        if(error.code==="CS005"||error.code==="23505")return res.status(409).json({error:"Transfer is already pending, expired or closed. Refresh status."});
        if(error.code==="22023"||error.code==="22P02")return res.status(400).json({error:"Invalid ownership transfer request."});
      }
      if(error?.code==="CS002")return res.status(409).json({error:"Cannot remove the last active Super Admin."});
      if(req.params.op==="access" && error?.code==="CS001")
        return res.status(409).json({error:"This is a student account. Use a separate, unused verified account for staff access."});
      if(["staff","stafflookup","access"].includes(req.params.op) && ["PGRST202","42883"].includes(error?.code))
        return res.status(503).json({error:"Apply the Staff Account Guard SQL migration first."});
      if(previewOps.includes(req.params.op)&&error&&["22023","22P02","23514"].includes(error.code))return res.status(400).json({error:"Invalid preview selection or grant. Refresh and try again."});
      if(previewOps.includes(req.params.op)&&error&&["PGRST202","42883"].includes(error.code))return res.status(503).json({error:"Apply the Maintenance Preview SQL migration first."});
      if(req.params.op==="studentDetails" && error && ["PGRST202","42883"].includes(error.code)) return res.status(503).json({error:"Apply the Profile and Rewind Polish SQL migration first."});
      if(["pageMaintenance","savePageMaintenance"].includes(req.params.op)&&error&&["22023","22P02","22007","22008","23514"].includes(error.code)) return res.status(400).json({error:"Invalid page maintenance settings."});
      if(["pageMaintenance","savePageMaintenance"].includes(req.params.op)&&error&&["PGRST202","42883"].includes(error.code)) return res.status(503).json({error:"Apply the Page Maintenance SQL migration first."});
      if(req.params.op==="topPerformers" && error && ["22023","22P02","22007","22008"].includes(error.code)) return res.status(400).json({error:"Select a valid current or historical period."});
      if(req.params.op==="topPerformers" && error && ["PGRST202","42883"].includes(error.code)) return res.status(503).json({error:"Apply the Top Performers SQL migration first."});
      if (["roadmapInsights","roadmapInsightDetail"].includes(req.params.op) && error) {
        if (["PGRST202","42883"].includes(error.code)) return res.status(503).json({error:"Apply the Roadmap Insights SQL migration first."});
        if (["22023","22P02"].includes(error.code)) return res.status(400).json({error:"Invalid roadmap filters or identifier."});
      }
      if (error?.code === "40001") return res.status(409).json({ error: "Settings changed. Refresh before saving." });
      if (error?.code === "42501")
        return res
          .status(403)
          .json({ error: "Access denied. Check membership and session." });
      if (["savePublicSheet","addSheetProblem"].includes(req.params.op) && ["22023","23514","23505","23502","22P02"].includes(error?.code)) return res.status(error.code==="23505"?409:400).json({error:error.code==="23505"?"Problem already exists in the bank.":"Invalid sheet or problem reference, or storage limit reached."});
      if (error?.code === "23505")
        return res
          .status(409)
          .json({ error: "Badge name or award already exists." });
      if (error?.code === "22023" && v7Ops.includes(req.params.op)) return res.status(409).json({ error: "Action unavailable. Refresh status, check maintenance, selection and confirmation." });
      if (error?.code === "22023" && v5.includes(req.params.op))
        return res
          .status(409)
          .json({ error: "Check student, badge and reason, then refresh." });
      if (error && performance && ["22023", "22P02"].includes(error.code))
        return res.status(400).json({ error: "Invalid performance filters." });
      if (error && performance && ["PGRST202", "42883"].includes(error.code))
        return res.status(503).json({ error: "Apply the V8.3 admin performance SQL migration first." });
      if (error?.code === "22023")
        return res
          .status(409)
          .json({ error: "Check schedule or refresh the audience preview." });
      if (error && ["integrity", "snapshot"].includes(req.params.op)) {
        // Diagnose only by SQLSTATE, never log sensitive query details or response data.
        const code = /^[A-Z0-9]{5}$/.test(error.code || "") ? error.code : "unknown";
        console.error("Admin integrity/snapshot failed", code);
        return res.status(503).json({ error: code === "57014" ? "Database scan timed out. Retry shortly." : "Database scan unavailable. Check protected backend logs and the integrity migration." });
      }
      if (error) throw error;
      if (req.params.op === "studentSync") {
        // The exact existing manual sync guard retains hourly and daily limits.
        const result = await require("../services/syncGuard").guardedSync(req.body.uid, () => { }, "manual");
        return res.json({ data: { accepted: result?.admission?.accepted === true, reason: result?.admission?.reason || null, failed: result?.result?.failed?.length ?? 0, synced: result?.result?.synced?.length ?? 0 } });
      }
      if (["saveSite","savePageMaintenance"].includes(req.params.op)) require("../services/siteControls").invalidate();
      if (req.params.op === "badges") {
        const years = new Set([
          ...annual.map((x) => x.id + "-" + year()),
          ...data.counts
            .map((x) => x.badge)
            .filter((id) => resolve(id)?.year <= year()),
        ]);
        return res.json({
          data: {
            catalog: [
              ...data.custom,
              ...current,
              ...Array.from(years, resolve),
            ],
            counts: data.counts,
            awards: data.awards,
          },
        });
      }
      if (req.params.op === "health")
        return res.json({
          data: {
            ...data,
            rpcMs: Date.now() - start,
            uptime: Math.floor(process.uptime()),
            rss: Math.round(process.memoryUsage().rss / 1048576),
          },
        });
      res.json({ data });
    },
  );
  router.use((err, req, res, next) => {
    if (err.status === 400 || err.status === 413)
      return res.status(err.status).json({ error: "Invalid body" });
    console.error("Admin request failed", {
      operation: req.params?.op,
      method: req.method,
      status: Number(err.status) || 500,
      code: err.code || "UNKNOWN",
    });
    res.status(503).json({ error: "Admin service unavailable" });
  });
  return router;
};
