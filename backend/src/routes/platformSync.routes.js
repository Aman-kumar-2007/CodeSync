const express = require("express")
const db = require("../config/supabase")
const requireAuth = require("../middleware/auth.middleware")
const { guardedSync, manualSyncStatus } = require("../services/syncGuard")

const router = express.Router()
router.use(requireAuth, (req, res, next) => {
    res.set("Cache-Control", "no-store")
    if (!req.userId) return res.status(401).json({ success: false, message: "Authentication required." })
    next()
})

function rejected(res, admission) {
    const { reason, accepted, ...quota } = admission
    if (reason === "suspended") return res.status(403).json({success:false,code:"ACCOUNT_SUSPENDED",message:"CodeSync account suspended."})
    if (reason === "initial_used") {
        return res.status(409).json({ success: false, code: "INITIAL_SYNC_USED", message: "Initial sync has already been used. Use Sync on your dashboard.", quota })
    }
    if (reason === "setup_required") {
        return res.status(403).json({ success: false, message: "Complete your profile setup first." })
    }
    if (reason === "maintenance") return res.status(503).json({success:false,message:"Platform sync paused during maintenance.",quota})
    const limited = reason === "limit" || reason === "daily_limit"
    const retry = limited ? Math.max(1, quota.retryAfterSeconds || 1) : 60
    return res.set("Retry-After", String(retry)).status(429).json({
        success: false,
        code: limited ? "MANUAL_SYNC_LIMIT" : "SYNC_BUSY",
        message: reason === "daily_limit" ? "Daily manual sync limit reached. Resets at midnight IST." : limited ? "You have used both manual syncs for this hour." : "Sync running or recently started. Try again in a minute.",
        retryAfterSeconds: retry, quota,
    })
}

router.get("/status", async (req, res) => {
    try {
        return res.json({ success: true, quota: await manualSyncStatus(req.userId) })
    } catch {
        return res.status(503).json({ success: false, message: "Sync status unavailable. Please try again." })
    }
})

// Cheap authenticated readiness check; never starts a sync or consumes quota.
router.get("/readiness", async (req, res) => {
    try {
        const [accounts, guard] = await Promise.all([
            db.from("platform_accounts").select("id,platform").eq("user_id", req.userId).eq("verification_status", "VERIFIED"),
            db.from("cs_sync_guard").select("running_until").eq("user_id", req.userId).maybeSingle(),
        ])
        if (accounts.error || guard.error) throw new Error("Readiness unavailable")
        const rows = accounts.data || []
        let ready = new Set()
        if (rows.length) {
            const stats = await db.from("platform_stats").select("platform_account_id")
                .in("platform_account_id", rows.map(row => row.id))
            if (stats.error) throw new Error("Readiness unavailable")
            ready = new Set((stats.data || []).map(row => row.platform_account_id))
        }
        return res.json({ success: true,
            running: Date.parse(guard.data?.running_until || "") > Date.now(),
            platforms: rows.map(row => ({ platform: row.platform, ready: ready.has(row.id) })),
        })
    } catch {
        return res.status(503).json({ success: false, message: "Sync status unavailable." })
    }
})

router.post("/first-sync", async (req, res) => {
    try {
        const { admission } = await guardedSync(req.userId, () => {
            res.status(202).json({ success: true, message: "Initial platform sync started." })
        }, "initial")
        if (!admission.accepted) return rejected(res, admission)
    } catch {
        console.error("[Platform Sync] Initial sync failed")
        if (!res.headersSent) res.status(503).json({ success: false, message: "Sync unavailable." })
    }
})

router.post("/sync", async (req, res) => {
    try {
        const { admission, result } = await guardedSync(req.userId, () => {}, "manual")
        if (!admission.accepted) return rejected(res, admission)

        const failed = result.failed.map(({ platform, username }) => ({
            platform, username, error: "Platform sync failed. Check backend logs.",
        }))
        const synced = result.synced
        // Read after work completes, since a long sync may cross a quota boundary.
        let quota = admission
        try { quota = await manualSyncStatus(req.userId) } catch {}
        console.log("[Manual Sync]", { synced: synced.map(x => x.platform), failed: failed.map(x => x.platform) })
        return res.status(failed.length && !synced.length ? 502 : 200).json({
            success: failed.length === 0,
            message: failed.length ? "Some platform data could not be refreshed." : "Platform sync completed.",
            quota,
            result: { synced, failed },
        })
    } catch {
        console.error("[Platform Sync] Manual sync failed")
        let quota
        try { quota = await manualSyncStatus(req.userId) } catch {}
        return res.status(503).json({ success: false, message: "Platform sync unavailable. Please try again.", quota })
    }
})

module.exports = router
