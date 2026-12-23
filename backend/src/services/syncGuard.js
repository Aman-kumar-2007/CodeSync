const { randomUUID } = require("node:crypto")
const db = require("../config/supabase")
const {studentAllowed}=require("./studentAccess")
const { syncUserPlatforms } = require("./platformSync.service")
const { runWithSignal } = require("./syncTransport")

// Same hard cap as the SQL admission function. The scheduler normally runs at most three jobs concurrently.
const MAX_ACTIVE = 5
const active = new Map()
const HEARTBEAT_MS = 60000
const JOB_TIMEOUT_MS = 90000
const MANUAL_WAIT_MS = 45000

async function manualSyncStatus(userId) {
    const { data, error } = await db.rpc("cs_site_sync_status", { p_user: userId })
    if (error || !data || !Number.isInteger(data.remaining)) throw new Error("Sync status unavailable")
    return data
}

async function busy(userId, mode) {
    if (mode === "background") return null
    return { admission: { ...(await manualSyncStatus(userId)), accepted: false, reason: "busy" }, result: null }
}

async function guardedSync(userId, onStart = () => {}, mode = "background") {
    const userInitiated = mode !== "background"
    if (!(await studentAllowed(userId))) return userInitiated ? {admission:{accepted:false,reason:"suspended"},result:null}:null
    // Background waits for local capacity; interactive calls fail fast without consuming quota.
    while (active.size >= MAX_ACTIVE && !userInitiated && !active.has(userId)) {
        await Promise.race(active.values())
    }
    if (active.has(userId) || active.size >= MAX_ACTIVE) return busy(userId, mode)
    let free
    const slot = new Promise(resolve => { free = resolve })
    active.set(userId, slot)
    const lease = randomUUID()
    let admitted = false
    let retained = false
    const controller = new AbortController()
    let heartbeat, deadline, renewal = null
    const freeSlot = () => { active.delete(userId); free() }
    async function release() {
        clearInterval(heartbeat)
        clearTimeout(deadline)
        try {
            if (renewal) await renewal
            if (admitted) {
                const result = await db.from("cs_sync_guard")
                    .update({ running_until: "1970-01-01T00:00:00Z" })
                    .eq("user_id", userId).eq("lease_id", lease)
                if (result.error) throw new Error("lease release failed")
            }
        } catch { console.warn("[Sync] Lease cleanup failed; waiting for expiry.") }
        finally { freeSlot() }
    }
    try {
        if (!(await studentAllowed(userId))) return userInitiated ? {admission:{accepted:false,reason:"suspended"},result:null}:null
        const { data, error } = await db.rpc(
            userInitiated ? "cs_site_begin_user_sync" : "cs_begin_sync",
            { p_user: userId, p_lease: lease, ...(userInitiated ? { p_initial: mode === "initial" } : {}) }
        )
        if (error || (userInitiated ? typeof data?.accepted !== "boolean" : typeof data !== "boolean"))
            throw new Error("Sync guard unavailable")
        if (userInitiated && !data.accepted) return { admission: data, result: null }
        if (!userInitiated && !data) return null
        admitted = true
        onStart()
        heartbeat = setInterval(() => {
            if (renewal) return
            renewal = (async () => {
                try {
                    const { data, error } = await db.rpc("cs_renew_sync", { p_user: userId, p_lease: lease })
                    if (error) throw error
                    if (data !== true) controller.abort(new Error("Sync lease lost"))
                } catch {
                    console.warn("[Sync] Lease heartbeat failed; aborting provider work.")
                    controller.abort(new Error("Sync lease renewal failed"))
                }
            })().finally(() => { renewal = null })
        }, HEARTBEAT_MS)
        heartbeat.unref?.()
        deadline = setTimeout(() => controller.abort(new Error("Sync deadline exceeded")), JOB_TIMEOUT_MS)
        deadline.unref?.()

        // Keep the slot and lease until all work really settles, not just until HTTP times out.
        retained = true
        const work = Promise.resolve().then(() => runWithSignal(controller.signal, () => syncUserPlatforms(userId)))
            .finally(release)
        let waitTimer
        try {
            const result = await Promise.race([
                work,
                new Promise((_, reject) => {
                    waitTimer = setTimeout(() => reject(new Error("Sync still processing")), userInitiated ? MANUAL_WAIT_MS : JOB_TIMEOUT_MS)
                }),
            ])
            return userInitiated ? { admission: data, result } : result
        } finally { clearTimeout(waitTimer) }
    } finally {
        if (!retained) await release()
    }
}
module.exports = { guardedSync, manualSyncStatus }
