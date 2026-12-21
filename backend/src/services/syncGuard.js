const { randomUUID } = require("node:crypto")
const db = require("../config/supabase")
const { syncUserPlatforms } = require("./platformSync.service")

async function manualSyncStatus(userId) {
    const { data, error } = await db.rpc("cs_manual_sync_status", { p_user: userId })
    if (error || !data || !Number.isInteger(data.remaining)) throw new Error("Sync status unavailable")
    return data
}

// The lease expires after a crash. Only its owner can release it.
// Background calls preserve the original interface; user-initiated calls
// reserve their quota atomically in the same RPC that acquires the lease.
async function guardedSync(userId, onStart = () => {}, mode = "background") {
    const lease = randomUUID()
    const userInitiated = mode !== "background"
    const { data, error } = await db.rpc(
        userInitiated ? "cs_begin_user_sync" : "cs_begin_sync",
        { p_user: userId, p_lease: lease, ...(userInitiated ? { p_initial: mode === "initial" } : {}) }
    )
    if (error || (userInitiated ? typeof data?.accepted !== "boolean" : typeof data !== "boolean"))
        throw new Error("Sync guard unavailable")
    if (userInitiated && !data.accepted) return { admission: data, result: null }
    if (!userInitiated && !data) return null
    try {
        onStart()
        const result = await syncUserPlatforms(userId)
        return userInitiated ? { admission: data, result } : result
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
module.exports = { guardedSync, manualSyncStatus }
