const express = require("express")
const cors = require("cors")
const helmet = require("helmet")
require("dotenv").config()

const supabase = require("./config/supabase")
const { gate } = require("./services/siteControls")

const verificationRoutes = require("./routes/verification.routes")
const analyticsRoutes = require("./routes/analytics.routes")
const leaderboardRoutes = require("./routes/leaderboard.routes")
const studentProfileRoutes = require("./routes/studentProfile.routes")
const profileRoutes = require("./routes/profile.routes")
const contestRoutes = require("./routes/contest.routes")
const preferencesRoutes = require("./routes/preferences.routes")
const notificationRoutes = require("./routes/notification.routes")
const authRoutes = require("./routes/auth.routes")
const platformSyncRoutes = require("./routes/platformSync.routes")

const {
    startPlatformSyncJob,
} = require("./jobs/platformSync.job")

const app = express()

// =====================================================
// SECURITY HEADERS
// =====================================================

app.disable("x-powered-by")

app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                imgSrc: ["'self'", "data:", "https:"],
                objectSrc: ["'none'"],
                frameAncestors: ["'none'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
            },
        },

        strictTransportSecurity: {
            maxAge: 31536000,
            includeSubDomains: true,
        },

        frameguard: {
            action: "deny",
        },

        referrerPolicy: {
            policy: "strict-origin-when-cross-origin",
        },

        crossOriginResourcePolicy: {
            policy: "cross-origin",
        },
    })
)

app.use((req, res, next) => {
    res.setHeader(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=()"
    )

    next()
})

// =====================================================
// CORS CONFIGURATION
// =====================================================

const allowedOrigins = [
    "http://localhost:5173",
    "https://code-sync-track.vercel.app",
]

const corsOptions = {
    origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true)
        }

        const error = new Error("Not allowed by CORS")
        error.code = "CORS_NOT_ALLOWED"

        return callback(error)
    },

    methods: [
        "GET",
        "POST",
        "PUT",
        "DELETE",
        "OPTIONS",
    ],

    allowedHeaders: [
        "Content-Type",
        "Authorization",
    ],
}

// Extension origins are accepted only for device operations.
app.use("/api/lc-import", cors((req, done) => {
    const origin = req.get("Origin") || ""
    if (["/pair", "/batch", "/disconnect"].includes(req.path) && /^chrome-extension:\/\/[a-p]{32}$/.test(origin)) {
        return done(null, { origin, methods: ["POST"], allowedHeaders: ["Content-Type", "Authorization"] })
    }
    return done(null, corsOptions)
}), (req,res,next)=>gate({method:req.method,path:"/lc-import"+req.path,headers:req.headers,query:req.query},res,next), express.json({ limit: "256kb" }), require("./routes/lcImport.routes"))

if (process.env.ADMIN_ORIGIN) {
    app.use("/api/admin", require("./admin/router")(supabase, process.env.ADMIN_ORIGIN))
}

app.use(cors(corsOptions))
app.use("/api", gate)

app.use("/api/sheets", express.json({limit:"96kb"}), require("./sheets/routes").liveRouter())
app.use("/api/mentor", express.json({limit:"32kb"}), require("./mentor/routes").liveRouter())
app.use("/api/roadmap", express.json({limit:"32kb"}), require("./roadmap/routes").liveRouter())
app.use("/api/revision/google",require("./revision/google").router)
app.use("/api/revision", express.json({limit:"2mb"}), require("./revision/routes"))
app.use(express.json())

// =====================================================
// HEALTH
// =====================================================

app.get("/", (req, res) => {
    res.json({
        message: "CodeSync Backend Running",
    })
})

app.get("/api/health", (req, res) => {
    res.json({
        status: "ok",
        backend: "connected",
        supabase: "configured",
    })
})

// =====================================================
// ROUTES
// =====================================================

app.use("/api/verification", verificationRoutes)
app.use("/api/analytics", analyticsRoutes)
app.use("/api/leaderboard", leaderboardRoutes)
app.use("/api/students", studentProfileRoutes)
app.use("/api/profile", profileRoutes)
app.use("/api/achievements", require("./achievements/routes"))
app.use("/api/contests", contestRoutes)
app.use("/api/preferences", preferencesRoutes)
app.use("/api/notifications", notificationRoutes)
app.use("/api/auth", authRoutes)
app.use("/api/platform-sync", platformSyncRoutes)

// =====================================================
// GLOBAL ERROR HANDLER
// =====================================================

app.use((err, req, res, next) => {
    if (res.headersSent) {
        return next(err)
    }

    if (err.code === "CORS_NOT_ALLOWED") {
        return res.status(403).json({
            success: false,
            message: "Origin not allowed.",
        })
    }

    const status = err.status || err.statusCode

    if (Number.isInteger(status) && status >= 400 && status < 500) {
        return res.status(status).json({
            success: false,
            message: "Invalid request.",
        })
    }

    console.error("Server error:", err.name)

    return res.status(500).json({
        success: false,
        message: "Internal server error.",
    })
})

// =====================================================
// SERVER
// =====================================================

const PORT = process.env.PORT || 5001

app.listen(PORT, () => {
    console.log(
        `CodeSync Backend running on port ${PORT}`
    )

    // Start ONLY the 6-hour scheduler.
    // Do NOT run a global sync on server startup.
    startPlatformSyncJob()
    require("./revision/jobs").start()
    require("./jobs/notification.job").start()
})