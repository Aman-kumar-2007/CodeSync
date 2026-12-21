const express = require("express")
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
    if (reason === "initial_used") {
        return res.status(409).json({ success: false, code: "INITIAL_SYNC_USED", message: "Initial sync has already been used. Use Sync on your dashboard.", quota })
    }
    if (reason === "setup_required") {
        return res.status(403).json({ success: false, message: "Complete your profile setup first." })
    }
    const limited = reason === "limit"
    const retry = limited ? Math.max(1, quota.retryAfterSeconds || 1) : 60
    return res.set("Retry-After", String(retry)).status(429).json({
        success: false,
        code: limited ? "MANUAL_SYNC_LIMIT" : "SYNC_BUSY",
        message: limited ? "You have used both manual syncs for this hour." : "Sync running or recently started. Try again in a minute.",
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
