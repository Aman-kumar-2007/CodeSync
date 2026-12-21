export const PLATFORM_NAMES = {
    LEETCODE: "LeetCode",
    CODEFORCES: "Codeforces",
    GFG: "GeeksforGeeks",
    GITHUB: "GitHub",
}

export const PLATFORM_KEYS = Object.keys(PLATFORM_NAMES)

export function connectedPlatforms(platforms) {
    const result = {}

    const entries = Array.isArray(platforms)
        ? platforms.map(account => [account?.platform, account])
        : Object.entries(platforms || {})

    for (const [key, account] of entries) {
        const upper = String(key || "").toUpperCase()
        const normalized = upper === "GEEKSFORGEEKS" ? "GFG" : upper

        if (
            PLATFORM_KEYS.includes(normalized) &&
            String(account?.username || "").trim()
        ) {
            result[normalized] = account
        }
    }

    return result
}

export function platformGrid(count) {
    if (count === 2) return "lg:grid-cols-2"
    if (count === 3) return "md:grid-cols-2 xl:grid-cols-3"
    if (count >= 4) return "md:grid-cols-2"
    return ""
}

export function profileUrl(platform, account) {
    const name = encodeURIComponent(
        String(account?.username || "").trim()
    )

    if (!name) return null

    return {
        LEETCODE: `https://leetcode.com/u/${name}/`,
        CODEFORCES: `https://codeforces.com/profile/${name}`,
        GFG: `https://www.geeksforgeeks.org/user/${name}/`,
        GITHUB: `https://github.com/${name}`,
    }[platform] || null
}

export function heatmapOptions(platforms) {
    const connected = connectedPlatforms(platforms)

    const coding = PLATFORM_KEYS.filter(
        key => key !== "GITHUB" && connected[key]
    )

    const keys = [
        ...coding,
        ...(connected.GITHUB ? ["GITHUB"] : [])
    ]

    return [
        ...(coding.length > 1 ? ["All Platforms"] : []),
        ...keys.map(key => PLATFORM_NAMES[key])
    ]
}
// Summary cards follow the connected platforms, even before their first stats arrive.
export function analyticsSummaryLayout(platforms) {
    const accounts = connectedPlatforms(platforms)
    const hasCoding = Boolean(accounts.LEETCODE || accounts.CODEFORCES || accounts.GFG)
    const hasRated = Boolean(accounts.LEETCODE || accounts.CODEFORCES)
    const hasGithub = Boolean(accounts.GITHUB)
    const hasDifficulty = Boolean(accounts.LEETCODE || accounts.GFG)
    const statCount = 2 + Number(hasCoding) + Number(hasGithub) + 2 * Number(hasRated)
    return { accounts, hasCoding, hasRated, hasGithub, hasDifficulty, statCount }
}
