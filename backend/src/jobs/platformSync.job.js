const supabase = require("../config/supabase")

const {
    guardedSync,
} = require("../services/syncGuard")

const SYNC_INTERVAL = 6 * 60 * 60 * 1000 // 6 hours
const USERS_PER_BATCH = 3

let syncRunning = false
let schedulerStarted = false

const runPlatformSync = async () => {
    if (syncRunning) {
        console.log(
            "[Platform Sync] A sync is already running. Skipping."
        )
        return
    }

    syncRunning = true

    console.log(
        "[Platform Sync] Background sync started."
    )

    let successful = 0
    let partial = 0
    let failed = 0
    let skipped = 0

    try {
        // Keyset pagination: stable ordering, no PostgREST default row cap truncation.
        const users = new Set()
        let cursor = null
        while (true) {
            let query = supabase.from("platform_accounts")
                .select("id,user_id").eq("verification_status", "VERIFIED")
                .order("id", { ascending: true })
                .limit(500)
            if (cursor !== null) query = query.gt("id", cursor)
            const { data: accounts, error } = await query
            if (error) throw new Error("Failed to load platform accounts: " + error.message)
            if (!accounts?.length) break
            for (const account of accounts) if (account.user_id) users.add(account.user_id)
            const nextCursor = accounts[accounts.length - 1].id
            if (!nextCursor || nextCursor === cursor) throw new Error("Account pagination did not advance")
            cursor = nextCursor
        }
        const userIds = [...users]

        console.log(
            `[Platform Sync] Users queued: ${userIds.length}`
        )

        // Process a few users at a time to reduce API rate limits.
        for (
            let i = 0;
            i < userIds.length;
            i += USERS_PER_BATCH
        ) {
            const batch = userIds.slice(
                i,
                i + USERS_PER_BATCH
            )

            const results = await Promise.allSettled(
                batch.map((userId) =>
                    guardedSync(userId)
                )
            )

            results.forEach((result, index) => {
                const userId = batch[index]

                if (result.status === "rejected") {
                    failed++

                    console.error(
                        `[Platform Sync] User ${userId} failed:`,
                        result.reason
                    )

                    return
                }

                if (result.value === null) { skipped++; return }
                const syncResult = result.value
                const platformFailures =
                    syncResult.failed || []

                if (platformFailures.length > 0) {
                    partial++

                    console.warn(
                        `[Platform Sync] User ${userId} partially synced:`,
                        platformFailures
                    )
                } else {
                    successful++
                }
            })
        }

        console.log(
            `[Platform Sync] Finished. ` +
            `Successful: ${successful}, ` +
            `Partial: ${partial}, ` +
            `Failed: ${failed}, Skipped: ${skipped}`
        )
    } catch (error) {
        console.error(
            "[Platform Sync] Background job failed:",
            error
        )
    } finally {
        syncRunning = false
    }
}

const startPlatformSyncJob = () => {
    // Prevent accidental duplicate schedulers.
    if (schedulerStarted) return

    schedulerStarted = true

    console.log(
        "[Platform Sync] Scheduler started. Interval: 6 hours."
    )

    // Run once immediately after backend startup.
    void runPlatformSync()

    // Continue syncing every 6 hours.
    setInterval(() => {
        void runPlatformSync()
    }, SYNC_INTERVAL)
}

module.exports = {
    startPlatformSyncJob,
    runPlatformSync,
}