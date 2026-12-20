import { connectedPlatforms } from "../utils/platforms"

// Only call this with confirmed server data. The first observation is a baseline.
export function progressEvent(previous, profile) {
    const solved = Number(profile?.solved)
    const streak = Number(profile?.currentStreak)
    const rank = Number(profile?.rank)
    const accounts = Object.entries(connectedPlatforms(profile?.platforms)).map(([key, account]) => key + ":" + account.username).sort()
    const current = {
        solved: Number.isFinite(solved) ? Math.max(0, solved) : 0,
        streak: Number.isFinite(streak) ? Math.max(0, streak) : 0,
        rank: rank > 0 && Number.isFinite(rank) ? rank : null,
        accounts,
        everConnected: accounts.length > 0,
    }
    if (!previous || !Array.isArray(previous.accounts)) return { current, message: null }
    const sameAccounts = accounts.join() === previous.accounts.join()
    const threshold = (steps, before, now) => steps.filter(n => before < n && now >= n).at(-1)
    const problem = sameAccounts && threshold([100, 500, 1000, 2000, 5000], previous.solved, current.solved)
    const days = sameAccounts && threshold([30, 100, 365, 730], previous.streak, current.streak)
    const first = !previous.everConnected && !previous.accounts.length && accounts.length
    const improved = sameAccounts && previous.rank && current.rank && current.rank < previous.rank
    const message = first ? "First platform connected!"
        : problem ? `${problem.toLocaleString("en-IN")} problems solved!`
        : days ? `${days}-day coding streak!`
        : improved ? `New personal best · Rank #${current.rank}` : null
    return {
        current: {
            ...current,
            everConnected: Boolean(previous.everConnected || previous.accounts.length || current.everConnected),
            // Keep high water marks so refresh, disconnect or data corrections cannot replay milestones.
            solved: Math.max(current.solved, Number(previous.solved) || 0),
            streak: Math.max(current.streak, Number(previous.streak) || 0),
            rank: current.rank && previous.rank ? Math.min(current.rank, previous.rank) : current.rank || previous.rank,
        },
        message,
    }
}

export function trackProgress(userId, profile) {
    if (!userId || !profile || profile.platforms == null || profile.solved == null || profile.currentStreak == null) return
    try {
        const key = 'codesync_motion_progress_' + userId
        const previous = JSON.parse(localStorage.getItem(key) || "null")
        const { current, message } = progressEvent(previous, profile)
        localStorage.setItem(key, JSON.stringify(current))
        if (message) feedback(message, userId, true)
    } catch {
        // Local storage is optional. Never allow a visual effect to interrupt sync.
    }
}

export function feedback(message, userId = null, celebrate = false) {
    window.dispatchEvent(new CustomEvent("codesync:motion-feedback", { detail: { message, userId, celebrate } }))
}

export function rememberSync(userId, message = "Platforms synced successfully.", type = "success") {
    try {
        sessionStorage.setItem("codesync_motion_sync", JSON.stringify({ userId, message, type, timestamp: Date.now() }))
        return true
    } catch { return false }
}
