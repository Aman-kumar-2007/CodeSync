const { randomUUID } = require("node:crypto")
const db = require("../config/supabase")
const { syncUserPlatforms } = require("./platformSync.service")

// The lease expires after a crash. Only its owner can release it.
async function guardedSync(userId, onStart = () => {}) {
    const lease = randomUUID()
    const { data, error } = await db.rpc("cs_begin_sync", {
        p_user: userId, p_lease: lease,
    })
    if (error || typeof data !== "boolean") throw new Error("Sync guard unavailable")
    if (!data) return null
    try {
        onStart()
        return await syncUserPlatforms(userId)
    } finally {
        try {
            const result = await db.from("cs_sync_guard")
                .update({ running_until: "1970-01-01T00:00:00Z" })
                .eq("user_id", userId).eq("lease_id", lease)
            if (result.error) throw new Error()
        } catch {
            console.warn("[Sync] Lease release failed. Waiting for expiry.")
        }
    }
}
module.exports = { guardedSync }
