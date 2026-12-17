const express = require("express")

const requireAuth = require("../middleware/auth.middleware")
const {
    syncUserPlatforms,
} = require("../services/platformSync.service")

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

        // Respond immediately.
        // Sync continues in the background.
        res.status(202).json({
            success: true,
            message:
                "Initial platform sync started.",
        })

        try {
            console.log(
                `[Platform Sync] Initial sync started for user ${userId}`
            )

            const result =
                await syncUserPlatforms(userId)

            console.log(
                `[Platform Sync] Initial sync completed for user ${userId}`,
                result
            )
        } catch (error) {
            console.error(
                `[Platform Sync] Initial sync failed for user ${userId}:`,
                error
            )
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
            const result = await syncUserPlatforms(userId)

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