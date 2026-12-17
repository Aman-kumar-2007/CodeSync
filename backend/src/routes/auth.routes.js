const router = require("express").Router()
const { rateLimit } = require("express-rate-limit")
const { login } = require("../services/auth.service")

router.post("/login", (req, res, next) => {
    res.set("Cache-Control", "no-store")
    next()
}, rateLimit({
    windowMs: 60_000,
    limit: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Try again in a minute." }
}), async (req, res) => {
    try {
        const tokens = await login(req.body?.username, req.body?.password)
        if (!tokens) return res.status(401).json({ message: "Invalid username or password." })
        return res.json(tokens)
    } catch {
        return res.status(503).json({ message: "Sign-in temporarily unavailable." })
    }
})
module.exports = router
