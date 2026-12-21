const { platformFetch: fetch, settleAll: waitForAllSyncTasks } = require("../syncTransport") // CodeSync sync reliability
const { saveDailyActivity } = require("../dailyActivity.service")

const GITHUB_API = "https://api.github.com"

/* =========================================================
   GitHub API Request
   ========================================================= */

async function githubRequest(endpoint, accessToken, { publicOnly = false } = {}) {
    if (!accessToken && !publicOnly) {
        throw new Error("GitHub access token is missing. Please reconnect GitHub.")
    }

    const response = await fetch(
        `${GITHUB_API}${endpoint}`,
        {
            signal: AbortSignal.timeout(20000),
            ...(publicOnly ? { cache: "no-store" } : {}),
            headers: {
                Accept:
                    "application/vnd.github+json",
                ...(publicOnly ? { "Cache-Control": "no-cache" } : {}),
                ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
                "X-GitHub-Api-Version":
                    "2022-11-28",
                "User-Agent":
                    "CodeSync/1.0",
            },
        }
    )

    if (!response.ok) {
        // Do not include upstream response bodies in errors.

        const message = response.status === 401
            ? (publicOnly ? "GitHub public API credential rejected." : "GitHub access token is invalid or expired. Please reconnect GitHub.")
            : response.status === 403 || response.status === 429
                ? "GitHub API rate limit exceeded or access denied."
                : `GitHub API error: ${response.status}`
        throw Object.assign(new Error(message), { status: response.status })
    }

    return response.json()
}


/* =========================================================
   GitHub User
   ========================================================= */

const getGithubUser = async (
    accessToken
) => {
    return await githubRequest(
        "/user",
        accessToken
    )
}


/* =========================================================
   GitHub Repositories
   ========================================================= */

const getGithubRepositories = async (
    accessToken
) => {
    const repositories = []

    let page = 1

    while (true) {
        const data =
            await githubRequest(
                `/user/repos?per_page=100&page=${page}&type=all`,
                accessToken
            )

        repositories.push(...data)

        if (data.length < 100) {
            break
        }

        page++
    }

    return repositories
}


/* =========================================================
   GitHub Pull Requests
   ========================================================= */

const getGithubPullRequests = async (
    username,
    accessToken
) => {
    const query =
        encodeURIComponent(
            `is:pr author:${username}`
        )

    const data =
        await githubRequest(
            `/search/issues?q=${query}&per_page=1`,
            accessToken
        )

    return data.total_count || 0
}


/* =========================================================
   GitHub Stats
   ========================================================= */

const getGithubStats = async (username) => {
    const endpoint = `/users/${encodeURIComponent(username)}`
    const publicToken = process.env.GITHUB_PUBLIC_GRAPHQL_TOKEN
    let user

    // Public profile stats do not require the member's OAuth token.
    // If the optional dedicated credential fails, retry anonymously.
    if (publicToken) {
        try {
            user = await githubRequest(endpoint, publicToken, { publicOnly: true })
        } catch (error) {
            if (![401, 403, 429].includes(error.status)) throw error
            console.warn("[GitHub Public] API credential rejected or limited; using anonymous REST.")
        }
    }
    if (!user) user = await githubRequest(endpoint, undefined, { publicOnly: true })

    if (user.login?.toLowerCase() !== username.toLowerCase()) {
        throw new Error("GitHub username changed. Please reconnect GitHub.")
    }

    if (!Number.isSafeInteger(user.public_repos) || user.public_repos < 0) {
        throw new Error("GitHub public repository count unavailable.")
    }

    return {
        username: user.login,
        profileUrl: user.html_url,
        name: user.name || null,
        publicRepositories: user.public_repos || 0,
        repositories: user.public_repos || 0,
        followers: user.followers || 0,
        following: user.following || 0,
    }
}

/* Public contribution counts are shared on CodeSync public profiles.
   Use a separate public-only GraphQL credential if configured.
   Never read a connected user's private calendar for public display. */
function normalizeCalendar(username, days, expectedTotal) {
    if (!Array.isArray(days) || !days.length) {
        throw new Error("GitHub returned an empty contribution calendar.")
    }
    const unique = new Map()
    for (const { date, count } of days) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
            !Number.isSafeInteger(count) || count < 0) {
            throw new Error("GitHub returned invalid contribution data.")
        }
        if (unique.has(date) && unique.get(date) !== count) {
            throw new Error("GitHub returned conflicting contribution counts.")
        }
        unique.set(date, count)
    }
    const contributions = Array.from(unique, ([date, count]) => ({ date, count }))
        .sort((a, b) => a.date.localeCompare(b.date))
    if (contributions.length < 350 || contributions.length > 375) {
        throw new Error("GitHub returned an incomplete year calendar.")
    }
    const oneDay = 86_400_000
    for (let index = 1; index < contributions.length; index++) {
        const difference = Date.parse(contributions[index].date) - Date.parse(contributions[index - 1].date)
        if (difference !== oneDay) throw new Error("GitHub contribution calendar contains missing dates.")
    }
    const yesterday = new Date(Date.now() - oneDay * 2).toISOString().slice(0, 10)
    if (contributions.at(-1).date < yesterday) throw new Error("GitHub returned an outdated contribution calendar.")
    const totalContributions = contributions.reduce((sum, day) => sum + day.count, 0)
    if (expectedTotal !== undefined && totalContributions !== expectedTotal) {
        throw new Error("GitHub contribution calendar is incomplete.")
    }
    return { username, contributions, totalContributions }
}

async function getPublicGraphQLCalendar(username, token) {
    const response = await fetch(`${GITHUB_API}/graphql`, {
        method: "POST",
        signal: AbortSignal.timeout(20000),
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            Accept: "application/json",
            "User-Agent": "CodeSync/1.0",
        },
        body: JSON.stringify({
            query: `query PublicCalendar($login: String!) {
                viewer { login }
                user(login: $login) {
                    login
                    contributionsCollection {
                        contributionCalendar {
                            totalContributions
                            weeks { contributionDays { date contributionCount } }
                        }
                    }
                }
            }`,
            variables: { login: username },
        }),
    })
    if (!response.ok) throw new Error(`GitHub GraphQL HTTP ${response.status}`)
    const result = await response.json()
    if (result.errors?.length) throw new Error("GitHub GraphQL query failed.")
    const user = result.data?.user
    if (!result.data?.viewer?.login ||
        result.data.viewer.login.toLowerCase() === username.toLowerCase()) {
        throw new Error("Use a dedicated public-only GitHub GraphQL account.")
    }
    if (user?.login?.toLowerCase() !== username.toLowerCase()) {
        throw new Error("GitHub contribution user not found.")
    }
    const calendar = user.contributionsCollection?.contributionCalendar
    if (!calendar || !Array.isArray(calendar.weeks) ||
        !Number.isSafeInteger(calendar.totalContributions)) {
        throw new Error("GitHub contribution calendar is unavailable.")
    }
    return normalizeCalendar(username, calendar.weeks.flatMap(week =>
        week.contributionDays.map(day => ({
            date: day.date,
            count: day.contributionCount,
        }))
    ), calendar.totalContributions)
}

// Public-only fallback for deployments without a dedicated GraphQL credential.
function parsePublicCalendar(username, html) {
    const tooltips = new Map()
    for (const match of html.matchAll(/<tool-tip\b([^>]*)>([\s\S]*?)<\/tool-tip>/gi)) {
        const id = match[1].match(/\bfor="([^"]+)"/i)?.[1]
        if (id) tooltips.set(id, match[2].replace(/<[^>]*>/g, "").trim())
    }
    const days = []
    for (const match of html.matchAll(/<(?:td|rect)\b([^>]*)>/gi)) {
        const attrs = match[1]
        const date = attrs.match(/\bdata-date="([^"]+)"/i)?.[1]
        if (!date) continue
        const id = attrs.match(/(?:^|\s)id="([^"]+)"/i)?.[1]
        const countAttr = attrs.match(/\bdata-count="(\d+)"/i)?.[1]
        const tooltip = (tooltips.get(id) ||
            attrs.match(/\b(?:aria-label|title)="([^"]+)"/i)?.[1] || "")
            .replace(/&nbsp;|&#160;/gi, " ")
        const countText = tooltip.match(/(\d[\d,]*)\s+contributions?\b/i)?.[1]
        const count = countAttr !== undefined ? Number(countAttr) :
            countText !== undefined ? Number(countText.replace(/,/g, "")) :
            /\bno contributions?\b/i.test(tooltip) ? 0 : null
        if (count === null) {
            throw new Error("GitHub contribution page format changed.")
        }
        days.push({ date, count })
    }
    const totalText = html.match(/(\d[\d,]*)\s+contributions?\s+in\s+the\s+last\s+year/i)?.[1]
    return normalizeCalendar(username, days, totalText === undefined ? undefined : Number(totalText.replace(/,/g, "")))
}

const getGithubContributions = async (username) => {
    const publicToken = process.env.GITHUB_PUBLIC_GRAPHQL_TOKEN
    if (publicToken) {
        try {
            return await getPublicGraphQLCalendar(username, publicToken)
        } catch (error) {
            // Public fallback also prevents a failed shared credential from
            // blocking every previously verified user. Never try member OAuth.
            console.warn("[GitHub Public] GraphQL calendar unavailable; trying public profile calendar.")
        }
    }
    const response = await fetch(
        `https://github.com/users/${encodeURIComponent(username)}/contributions`,
        {
            signal: AbortSignal.timeout(20000),
            cache: "no-store",
            headers: {
                "User-Agent": "CodeSync/1.0",
                Accept: "text/html",
                "Cache-Control": "no-cache",
                "Accept-Language": "en-US,en;q=0.9",
            },
        }
    )
    if (!response.ok) {
        throw new Error(`GitHub contributions HTTP error: ${response.status}`)
    }
    return parsePublicCalendar(username, await response.text())
}

/* =========================================================
   Save GitHub Daily Activity
   ========================================================= */

const saveGithubDailyActivity =
    async (
        userId,
        username,
        prefetchedCalendar
    ) => {
        const data =
            prefetchedCalendar || await getGithubContributions(
                username
            )

        const activities =
            data.contributions.map(
                (day) => ({
                    date:
                        day.date,
                    contributionCount:
                        day.count,
                })
            )

        const result =
            await saveDailyActivity(
                userId,
                "GITHUB",
                activities
            )

        return {
            ...result,
            totalContributions:
                data.totalContributions,
        }
    }


module.exports = {
    getGithubUser,
    getGithubRepositories,
    getGithubPullRequests,
    getGithubStats,
    getGithubContributions,
    saveGithubDailyActivity,
}