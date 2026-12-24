// Independent, bounded poll. DB owns deduplication across restarts/processes.
function createTick({controls, providers, deliver, clock = Date.now, warn = console.warn}) {
    let running = false
    return async function tick() {
        if (running) return
        running = true
        try {
            const config = await controls()
            if (config.maintenance || !config.notifications) return
            const sources = Object.entries(providers).filter(([name]) => config[name.toLowerCase()])
            const results = await Promise.allSettled(sources.map(([,load]) => load()))
            const now = clock()
            const contests = results.flatMap((result, i) => {
                if (result.status === "rejected") {
                    warn("[notifications] Contest feed unavailable:", sources[i][0])
                    return []
                }
                return Array.isArray(result.value) ? result.value.filter(item => {
                    const start = Date.parse(item.startTime)
                    return item.platform === sources[i][0] && typeof item.name === "string" &&
                        typeof item.externalContestId === "string" && item.externalContestId.length <= 200 &&
                        start > now && start <= now + 86400000
                }) : []
            }).sort((a,b) => Date.parse(a.startTime)-Date.parse(b.startTime)).slice(0,100)
            return await deliver(contests)
        } catch {
            warn("[notifications] Delivery temporarily unavailable; will retry.")
        } finally { running = false }
    }
}
let started = false
function start() {
    if (started || process.env.NOTIFICATION_JOBS === "off") return
    started = true
    const db = require("../config/supabase")
    const {controls} = require("../services/siteControls")
    const {getCodeforcesUpcomingContests, getLeetCodeUpcomingContests} = require("../services/contest.service")
    const tick = createTick({controls, providers: {CODEFORCES:getCodeforcesUpcomingContests, LEETCODE:getLeetCodeUpcomingContests},
        deliver: async contests => {
            const {data,error} = await db.rpc("cs_notification_tick", {p_contests:contests}).abortSignal(AbortSignal.timeout(30000))
            if (error) throw error
            // Roadmap delivery is independent: a missing migration must not break contest notifications.
            try {
                const result = await db.rpc("cs_roadmap_reminders").abortSignal(AbortSignal.timeout(10000))
                if (result.error) console.warn("[roadmap reminders]",result.error.code)
            } catch { console.warn("[roadmap reminders] deferred") }
            return data
        }})
    setTimeout(tick,15000).unref()
    setInterval(tick,600000).unref()
}
module.exports = {start,createTick}
