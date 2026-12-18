const supabase = require("../config/supabase")

const saveDailyActivity = async (userId, platform, activities) => {
    // One timestamp identifies a complete provider calendar snapshot.
    const updatedAt = new Date().toISOString()
    const rows = activities.map((day) => ({
        user_id: userId,
        platform,
        activity_date: day.date,
        problem_count: day.problemCount || 0,
        submission_count: day.submissionCount || 0,
        contest_count: day.contestCount || 0,
        contribution_count: day.contributionCount || 0,
        updated_at: updatedAt,
    }))

    if (rows.length === 0) {
        return {
            inserted: 0,
            totalActivity: 0,
        }
    }

    const { data, error } = await supabase
        .from("daily_activity")
        .upsert(rows, {
            onConflict: "user_id,platform,activity_date",
        })
        .select()

    if (error) {
        throw new Error(
            `Failed to save ${platform} daily activity: ${error.message}`
        )
    }

    return {
        inserted: data.length,
        totalActivity: rows.reduce(
            (total, day) =>
                total +
                day.problem_count +
                day.submission_count +
                day.contribution_count,
            0
        ),
    }
}

// PostgREST may cap each response. Page through the complete ordered result.
const readDailyActivity = async (userId) => {
    const rows = []
    const pageSize = 500
    while (true) {
        const { data, error } = await supabase
            .from("daily_activity")
            .select("platform, activity_date, problem_count, submission_count, contribution_count, updated_at")
            .eq("user_id", userId)
            .order("activity_date", { ascending: true })
            .order("platform", { ascending: true })
            .range(rows.length, rows.length + pageSize - 1)
        if (error) return { data: null, error }
        if (!data?.length) return { data: rows, error: null }
        rows.push(...data)
    }
}

const getCombinedDailyActivity = async (userId) => {
    const { data, error } = await readDailyActivity(userId)
    if (error) {
        throw new Error(`Failed to fetch daily activity: ${error.message}`)
    }

    // The newest complete GitHub snapshot defines its exact date range.
    // Do not remove or rewrite historical daily activity. Older versions
    // used per-row timestamps; omit markers until a complete batch exists.
    const githubRows = (data || []).filter(row => row.platform === "GITHUB" && row.updated_at)
    const newestTimestamp = githubRows.reduce((latest, row) =>
        row.updated_at > latest ? row.updated_at : latest, "")
    const newestDates = githubRows
        .filter(row => row.updated_at === newestTimestamp)
        .map(row => row.activity_date)
        .sort()
    const completeGithubCalendar = newestDates.length >= 350 &&
        newestDates.every((date, index) => index === 0 ||
            Date.parse(date) - Date.parse(newestDates[index - 1]) === 86_400_000)
    const githubCalendarDates = new Set(completeGithubCalendar ? newestDates : [])

    const activityMap = new Map()

    for (const row of data || []) {
        const date = row.activity_date

        if (!activityMap.has(date)) {
            activityMap.set(date, {
                date,
                LEETCODE: 0,
                CODEFORCES: 0,
                GFG: 0,
                GITHUB: 0,
                githubCalendarDay: githubCalendarDates.has(date),
                total: 0,
            })
        }

        const day = activityMap.get(date)

        let count = 0

        if (row.platform === "GITHUB") {
            count = row.contribution_count || 0
        } else {
            count =
                row.submission_count ||
                row.problem_count ||
                0
        }

        day[row.platform] += count

        if (row.platform !== "GITHUB") {
            day.total += count
        }
    }

    return Array.from(activityMap.values())
}

const getIndiaDate = (timestamp) => {
    const date = new Date(
        Number(timestamp) * 1000
    )

    const parts = new Intl.DateTimeFormat(
        "en-CA",
        {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
        }
    ).formatToParts(date)

    const values = {}

    parts.forEach((part) => {
        if (part.type !== "literal") {
            values[part.type] = part.value
        }
    })

    return `${values.year}-${values.month}-${values.day}`
}

module.exports = {
    saveDailyActivity,
    getCombinedDailyActivity,
    readDailyActivity,
    getIndiaDate,
}
