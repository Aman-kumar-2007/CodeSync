const express = require("express")
const requireAuth = require("../middleware/auth.middleware")
const {
    getStudentProfile,
} = require("../services/studentProfile.service")

const router = express.Router()

router.get(
    "/:username",
    requireAuth,
    async (req, res) => {
        try {
            const data =
                await getStudentProfile(
                    req.params.username
                )

            try {
                data.featuredBadges = await require("../achievements/service").featured(data.profile.userId)
            } catch (e) {
                console.warn("[badges] unable to load featured badges", e.code || e.name)
                data.featuredBadges = []
            }
            res.status(200).json(data)
        } catch (error) {
            console.error(
                "Student profile error:",
                error
            )

            res.status(
                error.statusCode || 500
            ).json({
                message:
                    error.message ||
                    "Failed to load student profile.",
                })
        }
    }
)

module.exports = router