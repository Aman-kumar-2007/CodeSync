const express = require("express")
const requireAuth = require("../middleware/auth.middleware")
const service = require("../services/notification.service")
const router = express.Router()

router.use(requireAuth, (req, res, next) => {
    res.set("Cache-Control", "no-store")
    next()
})
const handle = operation => async (req, res) => {
    try {
        return res.json({ success: true, data: await operation(req) })
    } catch (error) {
        return res.status(error.status || 503).json({
            success: false,
            message: error.status === 400 ? "Invalid notification or request."
                : error.status === 403 ? "Notifications are unavailable for this account."
                : "Notifications are temporarily unavailable. Please retry.",
        })
    }
}
router.get("/", handle(req => {
    const offset = req.query.offset === undefined ? 0 : Number(req.query.offset)
    if (!Number.isInteger(offset) || offset < 0 || offset > 100000) throw Object.assign(Error(), {status:400})
    return service.getUserNotifications(req.userId, offset)
}))
router.put("/:id/read", handle(req => service.markNotificationAsRead(req.userId, req.params.id)))
router.put("/read-all", handle(req => service.markAllNotificationsAsRead(req.userId)))
router.delete("/", handle(req => service.clearAllNotifications(req.userId)))
module.exports = router
