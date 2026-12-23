const db = require("../config/supabase")
const { createClient } = require("@supabase/supabase-js")

async function login(username, password) {
    if (typeof username !== "string" || typeof password !== "string" ||
        !username.trim() || username.length > 256 || !password || password.length > 4096) return null

    // PostgREST accepts * as a LIKE wildcard. Escape SQL LIKE metacharacters.
    const name = username.trim()
    if (/[*\\]/.test(name)) return null
    const pattern = name.replaceAll("_", "\\_").replaceAll("%", "\\%")
    const { data, error } = await db.from("users").select("username,email")
        .ilike("username", pattern).limit(2)
    if (error) throw new Error("Lookup unavailable")
    if (data.length !== 1 || !data[0].email ||
        data[0].username.toLowerCase() !== name.toLowerCase()) return null

    // Keep each login isolated from the shared privileged client.
    const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
    })
    const result = await client.auth.signInWithPassword({ email: data[0].email, password })
    if (result.error) {
        if (result.error.status >= 500) throw new Error("Auth unavailable")
        return null
    }
    if (!(await require("./studentAccess").studentAllowed(result.data?.user?.id))) return null
    const session = result.data?.session
    if (!session?.access_token || !session.refresh_token) return null
    return { access_token: session.access_token, refresh_token: session.refresh_token }
}
module.exports = { login }
