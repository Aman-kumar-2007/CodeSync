const supabase = require("../config/supabase")
const {studentAllowed}=require("../services/studentAccess")

const requireAuth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            })
        }

        const token = authHeader.replace("Bearer ", "").trim()

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication token missing.",
            })
        }

        const {
            data,
            error,
        } = await supabase.auth.getUser(token)

        const user=data?.user
        if (error || !user) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired authentication token.",
            })
        }

        if (!(await studentAllowed(user.id))) return res.set("Cache-Control","no-store").status(403).json({success:false,code:"ACCOUNT_SUSPENDED",message:"CodeSync account access is suspended. Contact support."})

        req.user = user
        req.userId = user.id

        next()
    } catch (error) {
        console.error("Auth middleware error:", error.name)

        return res.status(503).json({
            success: false,
            message: "Authentication failed.",
        })
    }
}

module.exports = requireAuth