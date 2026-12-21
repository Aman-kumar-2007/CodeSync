const express = require("express")
const requireAuth = require("../middleware/auth.middleware")
const {
    getLeaderboard,
} = require("../services/leaderboard.service")

const router = express.Router()

router.get("/", requireAuth, async (req, res) => {
    try {
        const data = await getLeaderboard(req.userId)

        if (req.query.rankOnly === "1") {
            res.set("Cache-Control", "private, no-store")
            return res.json({
                success: true,
                currentUserRank: data.currentUserRank ?? null,
            })
        }

        return res.json({
            success: true,
            leaderboard: data.leaderboard || [],
            currentUserRank: data.currentUserRank || null,
        })
    } catch (error) {
        console.error("Leaderboard error:", error)

        return res.status(500).json({
            success: false,
            message: error.message,
            leaderboard: [],
            currentUserRank: null,
        })
    }
})

module.exports = router