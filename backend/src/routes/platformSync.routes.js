const express = require("express")

const requireAuth = require("../middleware/auth.middleware")
const { guardedSync } = require("../services/syncGuard")

function busy(res) {
    return res.set("Retry-After", "60").status(429).json({
        success: false, message: "Sync running or recently started. Try again in a minute.",
    })
}

const router = express.Router()

// =====================================================
// FIRST SYNC FOR NEW USER
// =====================================================

router.post(
    "/first-sync",
    requireAuth,
    async (req, res) => {
        const userId = req.userId

        if (!userId) {
            return res.status(401).json({
                error: "User authentication required.",
            })
        }

        try {
            const result = await guardedSync(userId, () => {
                res.status(202).json({ success: true, message: "Initial platform sync started." })
            })
            if (result === null) return busy(res)
        } catch {
            console.error("[Platform Sync] Initial sync failed")
            if (!res.headersSent) res.status(503).json({ error: "Sync unavailable." })
        }
    }
)

// =====================================================
// MANUAL SYNC FOR EXISTING USER
// =====================================================

router.post(
    "/sync",
    requireAuth,
    async (req, res) => {
        const userId = req.userId

        if (!userId) {
            return res.status(401).json({
                error: "User authentication required.",
            })
        }

        try {
            const result = await guardedSync(userId)
            if (result === null) return busy(res)

            const failed = result.failed.map(({ platform, username }) => ({
                platform, username, error: "Platform sync failed. Check backend logs.",
            }))
            const synced = result.synced
            console.log("[Manual Sync]", { synced: synced.map(x => x.platform), failed: failed.map(x => x.platform) })
            return res.status(failed.length && !synced.length ? 502 : 200).json({
                success: failed.length === 0,
                message: failed.length ? "Some platform data could not be refreshed." : "Platform sync completed.",
                result: { synced, failed },
            })
        } catch (error) {
            console.error(
                "[Platform Sync] Manual sync failed:",
                error
            )

            return res.status(500).json({
                success: false,
                error: "Platform sync failed.",
            })
        }
    }
)

module.exports = router