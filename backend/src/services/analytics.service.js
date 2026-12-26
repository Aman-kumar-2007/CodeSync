const { readAllPages } = require("./readAllPages")
const supabase = require("../config/supabase")
const { readDailyActivity } = require("./dailyActivity.service")

// =========================================================
// ACTIVITY AGGREGATION
// =========================================================

const aggregateActivity = (rows = [], now = new Date()) => {
    const weekly = {}
    const monthly = {}
    const yearly = {}

    const todayKey = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
    }).format(now)

    const today = new Date(`${todayKey}T00:00:00Z`)

    const dayOfWeek = today.getUTCDay()
    const daysFromMonday = (dayOfWeek + 6) % 7

    const monday = new Date(today)

    monday.setUTCDate(
        today.getUTCDate() - daysFromMonday
    )

    const weekOrder = [
        "Mon",
        "Tue",
        "Wed",
        "Thu",
        "Fri",
        "Sat",
        "Sun",
    ]

    // =====================================================
    // CURRENT WEEK
    // =====================================================

    for (let i = 0; i < 7; i++) {
        const date = new Date(monday)

        date.setUTCDate(
            monday.getUTCDate() + i
        )

        const dateKey =
            date.toISOString().split("T")[0]

        weekly[dateKey] = {
            label: weekOrder[i],
            submissions: 0,
        }
    }

    // =====================================================
    // MONTHLY + YEARLY
    // =====================================================

    for (const row of rows) {
        const dateKey = String(row.activity_date || "").slice(0, 10)
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || dateKey > todayKey ||
            row.platform === "GITHUB") continue
        const submissions = Number(row.submission_count) || 0

        // Weekly
        if (weekly[dateKey]) {
            weekly[dateKey].submissions +=
                submissions
        }

        // Yearly
        const year = dateKey.slice(0, 4)

        yearly[year] =
            (yearly[year] || 0) + submissions

        // Monthly - current year only
        if (
            year === todayKey.slice(0, 4)
        ) {
            const month = Number(
                dateKey.slice(5, 7)
            )

            monthly[month] =
                (monthly[month] || 0) +
                submissions
        }
    }

    // =====================================================
    // MONTHLY DATA
    // =====================================================

    const monthOrder = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
    ]

    const monthlyData = monthOrder.map(
        (label, index) => ({
            label,
            month: index + 1,
            submissions:
                monthly[index + 1] || 0,
        })
    )

    // =====================================================
    // YEARLY DATA
    // =====================================================

    const yearlyData = Object.keys(yearly)
        .sort()
        .map((label) => ({
            label,
            submissions: yearly[label],
        }))

    // =====================================================
    // FINAL RESULT
    // =====================================================

    return {
        weekly: weekOrder.map(
            (label, index) => {
                const date = new Date(monday)

                date.setUTCDate(
                    monday.getUTCDate() + index
                )

                const dateKey =
                    date
                        .toISOString()
                        .split("T")[0]

                return {
                    label,
                    submissions:
                        weekly[dateKey]
                            ?.submissions || 0,
                }
            }
        ),

        monthly: monthlyData,
        currentMonth: Number(todayKey.slice(5, 7)),
        currentYear: Number(todayKey.slice(0, 4)),
        asOf: todayKey,
        yearly: yearlyData,
    }
}


// =========================================================
// RATING CHART AGGREGATION
// =========================================================

const aggregateRatingHistory = (
    rows = [], now = new Date()
) => {

    const sortedRows = [...rows].sort(
        (a, b) =>
            new Date(a.recorded_at) -
            new Date(b.recorded_at)
    )

    const codeforcesRows =
        sortedRows.filter(
            (row) =>
                row.platform ===
                "CODEFORCES"
        )

    const leetcodeRows =
        sortedRows.filter(
            (row) =>
                row.platform ===
                "LEETCODE"
        )

    const todayKey = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(now)
    const today = new Date(todayKey + "T00:00:00+05:30")

    // =====================================================
    // WEEKLY
    // =====================================================

    // Four consecutive seven-day windows, oldest first, ending today (IST).
    // Use the actual most recent recorded rating at each cutoff, never
    // manufacture ratings for weeks before the first contest.
    const dayMs = 86400000
    const localDate = value => new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
    }).format(value)
    const weekly = Array.from({ length: 4 }, (_, i) => {
        const windowEnd = new Date(today.getTime() - (3 - i) * 7 * dayMs)
        const windowStart = new Date(windowEnd.getTime() - 6 * dayMs)
        const cutoff = new Date(Math.min(now.getTime(), windowEnd.getTime() + dayMs - 1))
        return {
            label: `Week ${i + 1}`,
            startDate: localDate(windowStart),
            endDate: localDate(windowEnd),
            codeforces: getRatingAtOrBefore(codeforcesRows, cutoff),
            leetcode: getRatingAtOrBefore(leetcodeRows, cutoff),
        }
    })

    // =====================================================
    // MONTHLY
    // =====================================================

    const currentYear =
        now.getFullYear()

    const currentMonth =
        now.getMonth()

    const monthNames = [
        "Jan",
        "Feb",
        "Mar",
        "Apr",
        "May",
        "Jun",
        "Jul",
        "Aug",
        "Sep",
        "Oct",
        "Nov",
        "Dec",
    ]

    const monthly = []

    for (
        let month = 0;
        month <= currentMonth;
        month++
    ) {
        const endDate = new Date(
            currentYear,
            month + 1,
            0,
            23,
            59,
            59
        )

        monthly.push({
            label: monthNames[month],

            codeforces:
                getRatingAtOrBefore(
                    codeforcesRows,
                    endDate
                ),

            leetcode:
                getRatingAtOrBefore(
                    leetcodeRows,
                    endDate
                ),
        })
    }

    // =====================================================
    // YEARLY
    // =====================================================

    const years = new Set()

    for (const row of sortedRows) {
        years.add(
            new Date(
                row.recorded_at
            ).getFullYear()
        )
    }

    const yearly = Array.from(years)
        .sort((a, b) => a - b)
        .map((year) => {

            const endDate = new Date(
                year,
                11,
                31,
                23,
                59,
                59
            )

            return {
                label: String(year),

                codeforces:
                    getRatingAtOrBefore(
                        codeforcesRows,
                        endDate
                    ),

                leetcode:
                    getRatingAtOrBefore(
                        leetcodeRows,
                        endDate
                    ),
            }
        })

    return {
        weekly,
        monthly,
        yearly,
    }
}


// =========================================================
// MONTH RANGE
// =========================================================

const getMonthRange = (
    offset = 0
) => {

    const [year, month] = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit"
    }).formatToParts(new Date()).filter(p => p.type !== "literal").reduce((a,p) => { a[p.type === "year" ? 0 : 1] = Number(p.value); return a }, [])
    const start = new Date(Date.UTC(year, month - 1 + offset, 1) - 19800000)
    const end = new Date(Date.UTC(year, month + offset, 1) - 19800001)

    return {
        start,
        end,
    }
}


// =========================================================
// DATE CHECK
// =========================================================

const isBetween = (
    date,
    start,
    end
) => {

    const value = new Date(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00+05:30` : date)

    return (
        value >= start &&
        value <= end
    )
}


// =========================================================
// GROWTH
// =========================================================

const calculateGrowth = (
    current,
    previous
) => {

    if (previous === 0) {
        return current > 0
            ? 100
            : 0
    }

    return (
        (current - previous) /
        previous
    ) * 100
}


// =========================================================
// GET RATING AT OR BEFORE DATE
// =========================================================

const getRatingAtOrBefore = (
    rows = [],
    endDate
) => {

    let rating = null

    for (const row of rows) {

        const date =
            new Date(row.recorded_at)

        if (date <= endDate) {
            rating = row.rating_after
        } else {
            break
        }
    }

    return rating
}


// =========================================================
// ANALYTICS SUMMARY
// =========================================================

const getAnalyticsSummary = async (
    userId, dailyRead
) => {

    // =====================================================
    // MONTH RANGES
    // =====================================================

    const currentMonth =
        getMonthRange(0)

    const previousMonth =
        getMonthRange(-1)


    // =====================================================
    // VERIFIED PLATFORM ACCOUNTS
    // =====================================================

    const {
        data: accounts,
        error: accountsError,
    } = await supabase
        .from("platform_accounts")
        .select(
            "id, platform, username"
        )
        .eq(
            "user_id",
            userId
        )
        .eq(
            "verification_status",
            "VERIFIED"
        )

    if (accountsError) {
        throw new Error(
            `Failed to load platform accounts: ${accountsError.message}`
        )
    }

    const accountIds =
        (accounts || []).map(
            (account) =>
                account.id
        )


    // =====================================================
    // PARALLEL DATABASE QUERIES
    // =====================================================

    const [
        platformStatsResult,
        ratingHistoryResult,
        activityResult,
        problemActivityResult,
        analyticsCacheResult,
    ] = await Promise.all([

        // -------------------------------------------------
        // PLATFORM STATS
        // -------------------------------------------------

        accountIds.length > 0

            ? supabase
                .from("platform_stats")
                .select(`
                    platform_account_id,
                    problems_solved,
                    basic_solved,
                    easy_solved,
                    medium_solved,
                    hard_solved,
                    contest_count,
                    contributions,
                    repository_count,
                    current_rating,
                    max_rating
                `)
                .in(
                    "platform_account_id",
                    accountIds
                )

            : Promise.resolve({
                data: [],
                error: null,
            }),


        // -------------------------------------------------
        // RATING HISTORY
        // -------------------------------------------------

        readAllPages(() => supabase
            .from("rating_history")
            .select(`
                platform,
                rating_before,
                rating_after,
                rating_change,
                recorded_at,
                contest_id
            `)
            .eq(
                "user_id",
                userId
            )
            .in(
                "platform",
                [
                    "CODEFORCES",
                    "LEETCODE",
                ]
            )
            .order(
                "recorded_at",
                {
                    ascending: true,
                }
            )
            .order("id", { ascending: true })),


        // -------------------------------------------------
        // DAILY ACTIVITY
        // -------------------------------------------------

        dailyRead ?? readDailyActivity(userId),


        // -------------------------------------------------
        // PROBLEM ACTIVITY
        //
        // Only current + previous month needed
        // for growth calculations.
        // -------------------------------------------------

        readAllPages(() => supabase
            .from("problem_activity")
            .select(`
                solved_at,
                problem_id,
                problems (
                    platform
                )
            `)
            .eq(
                "user_id",
                userId
            )
            .gte(
                "solved_at",
                previousMonth.start.toISOString()
            )
            .lte(
                "solved_at",
                currentMonth.end.toISOString()
            )
            .order(
                "solved_at",
                {
                    ascending: true,
                }
            )
            .order("id", { ascending: true })),


        // -------------------------------------------------
        // CACHED TOPIC PROGRESS
        // -------------------------------------------------

        supabase
            .from("student_analytics")
            .select(
                "topic_progress"
            )
            .eq(
                "user_id",
                userId
            )
            .maybeSingle(),
    ])


    // =====================================================
    // ERROR HANDLING
    // =====================================================

    if (platformStatsResult.error) {
        throw new Error(
            `Failed to load platform stats: ${platformStatsResult.error.message}`
        )
    }

    if (ratingHistoryResult.error) {
        throw new Error(
            `Failed to load rating history: ${ratingHistoryResult.error.message}`
        )
    }

    if (activityResult.error) {
        throw new Error(
            `Failed to load activity: ${activityResult.error.message}`
        )
    }

    if (problemActivityResult.error) {
        throw new Error(
            `Failed to load problem activity: ${problemActivityResult.error.message}`
        )
    }

    if (analyticsCacheResult.error) {
        throw new Error(
            `Failed to load cached topic progress: ${analyticsCacheResult.error.message}`
        )
    }


    // =====================================================
    // NORMALIZE DATA
    // =====================================================

    const platformStats =
        platformStatsResult.data || []

    const ratingHistory =
        ratingHistoryResult.data || []

    const activity =
        activityResult.data || []

    const problemActivity =
        problemActivityResult.data || []

    const topicProgress =
        analyticsCacheResult.data
            ?.topic_progress || []


    // =====================================================
    // MAP PLATFORM STATS
    // =====================================================

    const statsByAccountId =
        new Map(
            platformStats.map(
                (stats) => [
                    stats.platform_account_id,
                    stats,
                ]
            )
        )


    // =====================================================
    // SUMMARY VALUES
    // =====================================================

    let totalProblemsSolved = 0
    let totalContests = 0
    let currentRating = null

    let basicSolved = 0
    let easySolved = 0
    let mediumSolved = 0
    let hardSolved = 0

    const platforms = []


    // =====================================================
    // PLATFORM DATA
    // =====================================================

    for (const account of accounts || []) {

        const stats =
            statsByAccountId.get(
                account.id
            )

        if (!stats) {
            continue
        }

        // GitHub is not a problem solving platform
        if (
            account.platform !==
            "GITHUB"
        ) {

            totalProblemsSolved +=
                stats.problems_solved || 0

            totalContests +=
                stats.contest_count || 0

            basicSolved +=
                stats.basic_solved || 0

            easySolved +=
                stats.easy_solved || 0

            mediumSolved +=
                stats.medium_solved || 0

            hardSolved +=
                stats.hard_solved || 0
        }


        // Codeforces rating
        if (
            account.platform ===
            "CODEFORCES" &&
            stats.current_rating != null
        ) {

            currentRating =
                stats.current_rating
        }


        platforms.push({
            platform:
                account.platform,

            username:
                account.username,

            problemsSolved:
                stats.problems_solved || 0,

            basicSolved:
                stats.basic_solved || 0,

            easySolved:
                stats.easy_solved || 0,

            mediumSolved:
                stats.medium_solved || 0,

            hardSolved:
                stats.hard_solved || 0,

            contests:
                stats.contest_count || 0,

            currentRating:
                stats.current_rating,

            maxRating:
                stats.max_rating,

            contributions:
                stats.contributions || 0,

            repositories:
                stats.repository_count || 0,
        })
    }


    // =====================================================
    // STREAK CALCULATION
    // =====================================================

    const activeDates = new Set(
        (activity || [])
            .filter(
                (day) =>
                    (day.problem_count || 0) > 0 ||
                    (day.submission_count || 0) > 0 ||
                    (day.contribution_count || 0) > 0
            )
            .map((day) =>
                String(day.activity_date).slice(0, 10)
            )
    )

    // -----------------------------------------------------
    // CURRENT STREAK
    // -----------------------------------------------------

    const indiaToday = new Intl.DateTimeFormat(
        "en-CA",
        {
            timeZone: "Asia/Kolkata",
        }
    ).format(new Date())

    let streak = 0

    const streakStart = new Date(
        `${indiaToday}T00:00:00+05:30`
    )

    // If today is not active, start from yesterday.
    // This keeps the streak alive when today's activity
    // has not happened yet.
    if (!activeDates.has(indiaToday)) {
        streakStart.setDate(
            streakStart.getDate() - 1
        )
    }

    while (true) {
        const dateKey =
            new Intl.DateTimeFormat(
                "en-CA",
                {
                    timeZone: "Asia/Kolkata",
                }
            ).format(streakStart)

        if (!activeDates.has(dateKey)) {
            break
        }

        streak++

        streakStart.setDate(
            streakStart.getDate() - 1
        )
    }

    // -----------------------------------------------------
    // MAXIMUM HISTORICAL STREAK
    // -----------------------------------------------------

    const sortedActiveDates =
        Array.from(activeDates).sort()

    let maxStreak = 0
    let runningStreak = 0
    let previousDate = null

    for (const dateKey of sortedActiveDates) {
        const currentDate = new Date(
            `${dateKey}T00:00:00Z`
        )

        if (!previousDate) {
            runningStreak = 1
        } else {
            const differenceInDays = Math.round(
                (currentDate - previousDate) /
                (1000 * 60 * 60 * 24)
            )

            if (differenceInDays === 1) {
                runningStreak++
            } else {
                runningStreak = 1
            }
        }

        maxStreak = Math.max(
            maxStreak,
            runningStreak
        )

        previousDate = currentDate
    }

    // -----------------------------------------------------
    // SAVE ANALYTICS SNAPSHOT
    // -----------------------------------------------------

    const activeDays = activeDates.size

    const lastActiveDate =
        sortedActiveDates.length > 0
            ? sortedActiveDates[
            sortedActiveDates.length - 1
            ]
            : null

    const {
        error: analyticsSaveError,
    } = await supabase
        .from("student_analytics")
        .upsert(
            {
                user_id: userId,
                current_streak: streak,
                max_streak: maxStreak,
                active_days: activeDays,
                problems_solved:
                    totalProblemsSolved,
                contests_participated:
                    totalContests,
                last_active_at: lastActiveDate
                    ? `${lastActiveDate}T23:59:59+05:30`
                    : null,
                calculated_at:
                    new Date().toISOString(),
                updated_at:
                    new Date().toISOString(),
            },
            {
                onConflict: "user_id",
            }
        )

    if (analyticsSaveError) {
        throw new Error(
            `Failed to save student analytics: ${analyticsSaveError.message}`
        )
    }

    // =====================================================
    // AGGREGATED ACTIVITY
    // =====================================================

    const connectedPlatforms = new Set((accounts || []).map(account => account.platform))
    const aggregatedActivity =
        aggregateActivity(
            activity.filter(row => connectedPlatforms.has(row.platform))
        )


    // =====================================================
    // AGGREGATED RATING
    // =====================================================

    const aggregatedRating =
        aggregateRatingHistory(
            ratingHistory.filter(row => connectedPlatforms.has(row.platform))
        )


    // =====================================================
    // PROBLEM SOLVING GROWTH
    // =====================================================

    let currentMonthProblems = 0
    let previousMonthProblems = 0


    // LeetCode: known first-solved timestamps, not submission counts.
    if ((accounts || []).some(a => a.platform === "LEETCODE")) {
        for (const [range, add] of [[currentMonth, n => currentMonthProblems += n], [previousMonth, n => previousMonthProblems += n]]) {
            const { count, error } = await supabase.from("cs_lc_library")
                .select("slug", { count: "exact", head: true }).eq("user_id", userId)
                .gte("first_solved_at", range.start.toISOString()).lte("first_solved_at", range.end.toISOString())
            if (error) throw new Error(`Failed to count LeetCode solves: ${error.message}`)
            add(count || 0)
        }
    }
    // GFG daily solved counts
    for (const row of activity) {

        if (
            row.platform !== "GFG"
        ) {
            continue
        }


        if (
            isBetween(
                row.activity_date,
                currentMonth.start,
                currentMonth.end
            )
        ) {

            currentMonthProblems +=
                row.problem_count || 0
        }


        if (
            isBetween(
                row.activity_date,
                previousMonth.start,
                previousMonth.end
            )
        ) {

            previousMonthProblems +=
                row.problem_count || 0
        }
    }


    // Codeforces
    for (
        const row of problemActivity
    ) {

        if (
            row.problems?.platform !==
            "CODEFORCES" ||
            !row.solved_at
        ) {
            continue
        }


        if (
            isBetween(
                row.solved_at,
                currentMonth.start,
                currentMonth.end
            )
        ) {

            currentMonthProblems++
        }


        if (
            isBetween(
                row.solved_at,
                previousMonth.start,
                previousMonth.end
            )
        ) {

            previousMonthProblems++
        }
    }


    const problemGrowth =
        calculateGrowth(
            currentMonthProblems,
            previousMonthProblems
        )


    // =====================================================
    // CONTEST GROWTH
    // =====================================================

    const currentMonthContests =
        ratingHistory.filter(
            (row) =>
                isBetween(
                    row.recorded_at,
                    currentMonth.start,
                    currentMonth.end
                )
        ).length


    const previousMonthContests =
        ratingHistory.filter(
            (row) =>
                isBetween(
                    row.recorded_at,
                    previousMonth.start,
                    previousMonth.end
                )
        ).length


    const contestGrowth =
        calculateGrowth(
            currentMonthContests,
            previousMonthContests
        )


    // =====================================================
    // CODEFORCES RATING GROWTH
    // =====================================================

    const codeforcesRatingRows =
        ratingHistory
            .filter(
                (row) =>
                    row.platform ===
                    "CODEFORCES"
            )
            .sort(
                (a, b) =>
                    new Date(
                        a.recorded_at
                    ) -
                    new Date(
                        b.recorded_at
                    )
            )


    const currentMonthCodeforcesRating =
        getRatingAtOrBefore(
            codeforcesRatingRows,
            currentMonth.end
        )


    const previousMonthCodeforcesRating =
        getRatingAtOrBefore(
            codeforcesRatingRows,
            previousMonth.end
        )


    const ratingChange =
        currentMonthCodeforcesRating != null &&
            previousMonthCodeforcesRating != null
            ? currentMonthCodeforcesRating -
            previousMonthCodeforcesRating
            : null


    // =====================================================
    // FINAL RESPONSE
    // =====================================================

    const lcRows = ratingHistory.filter(row => row.platform === "LEETCODE")
    const lcCurrent = getRatingAtOrBefore(lcRows, currentMonth.end)
    const lcPrevious = getRatingAtOrBefore(lcRows, previousMonth.end)

    return {
        analyticsVersion: 2,
        githubConnected: connectedPlatforms.has("GITHUB"),

        summary: {
            totalProblemsSolved,
            totalContests,
            currentRating,
            streak,
        },


        difficulty: {
            basic: basicSolved,
            easy: easySolved,
            medium: mediumSolved,
            hard: hardSolved,
        },


        platforms,


        activity:
            aggregatedActivity,


        rating:
            aggregatedRating,


        // IMPORTANT:
        // This is now cached data.
        // No external API call here.
        topicProgress,


        growth: {

            problemsSolved: {
                current:
                    currentMonthProblems,

                previous:
                    previousMonthProblems,

                percentage:
                    Number(
                        problemGrowth.toFixed(1)
                    ),
            },


            contests: {
                current:
                    currentMonthContests,

                previous:
                    previousMonthContests,

                percentage:
                    Number(
                        contestGrowth.toFixed(1)
                    ),
            },


            leetcodeRating: { current: lcCurrent, previous: lcPrevious, change: lcCurrent != null && lcPrevious != null ? Math.round(lcCurrent - lcPrevious) : null },
            codeforcesRating: {
                current:
                    currentMonthCodeforcesRating,

                previous:
                    previousMonthCodeforcesRating,

                change:
                    ratingChange,
            },
        },
    }
}


// =========================================================
// EXPORTS
// =========================================================

module.exports = {
    getAnalyticsSummary,
}