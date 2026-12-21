const { platformFetch: fetch, settleAll: waitForAllSyncTasks } = require("../syncTransport") // CodeSync sync reliability
const {
    saveDailyActivity,
    getIndiaDate,
} = require("../dailyActivity.service")



const getCodeforcesUser = async (username) => {
    const response = await fetch(
        `https://codeforces.com/api/user.info?handles=${encodeURIComponent(
            username
        )}`
    )

    if (!response.ok) {
        throw new Error(
            `Codeforces API HTTP error: ${response.status}`
        )
    }

    const data = await response.json()

    if (data.status !== "OK") {
        throw new Error(
            data.comment || "Codeforces API request failed."
        )
    }

    if (!data.result?.length) {
        throw new Error("Codeforces user not found.")
    }

    return data.result[0]
}


const getCodeforcesRatingHistory = async (username) => {
    const response = await fetch(
        `https://codeforces.com/api/user.rating?handle=${encodeURIComponent(
            username
        )}`
    )

    if (!response.ok) {
        throw new Error(
            `Codeforces rating API HTTP error: ${response.status}`
        )
    }

    const data = await response.json()

    if (data.status !== "OK") {
        throw new Error(
            data.comment ||
            "Codeforces rating API request failed."
        )
    }

    return data.result || []
}


const fetchCodeforcesSubmissions = async (username) => {
    const response = await fetch(
        `https://codeforces.com/api/user.status?handle=${encodeURIComponent(
            username
        )}`
    )

    if (!response.ok) {
        throw new Error(
            `Codeforces status API HTTP error: ${response.status}`
        )
    }

    const data = await response.json()

    if (data.status !== "OK") {
        throw new Error(
            data.comment ||
            "Codeforces submissions API request failed."
        )
    }

    return data.result || []
}


const { memoWithinSync } = require("../syncTransport")
const getCodeforcesSubmissions = (username) =>
    memoWithinSync("cf:submissions:" + username.toLowerCase(), () => fetchCodeforcesSubmissions(username))

const getCodeforcesStats = async (username) => {
    const [user, ratingHistory, submissions] =
        await waitForAllSyncTasks([
            getCodeforcesUser(username),
            getCodeforcesRatingHistory(username),
            getCodeforcesSubmissions(username),
        ])

    const solvedProblems = new Set()

    for (const submission of submissions) {
        if (
            submission.verdict === "OK" &&
            submission.problem
        ) {
            solvedProblems.add(
                `${submission.problem.contestId || "gym"}-${submission.problem.index}`
            )
        }
    }

    const latestRating =
        ratingHistory.length > 0
            ? ratingHistory[ratingHistory.length - 1].newRating
            : user.rating || 0

    const maxRating = Math.max(
        user.maxRating || 0,
        ...ratingHistory.map((contest) => contest.newRating || 0)
    )

    const currentRating = latestRating

    return {
        username: user.handle,

        currentRating,
        maxRating,

        rank: user.rank || null,
        maxRank: user.maxRank || null,

        contestsParticipated: ratingHistory.length,

        problemsSolved: solvedProblems.size,

        ratingHistory: ratingHistory.map((contest) => ({
            contestId: contest.contestId,
            contestName: contest.contestName,
            rank: contest.rank,
            oldRating: contest.oldRating,
            newRating: contest.newRating,
            ratingUpdateTimeSeconds:
                contest.ratingUpdateTimeSeconds,
        })),

        submissions,
    }
}

const getCodeforcesSolvedProblems = async (username) => {
    const submissions = await getCodeforcesSubmissions(username)

    const solvedProblems = new Map()

    for (const submission of submissions) {
        if (
            submission.verdict !== "OK" ||
            !submission.problem?.contestId ||
            !submission.problem?.index
        ) {
            continue
        }

        const contestId = submission.problem.contestId
        const index = submission.problem.index

        const externalProblemId = `${contestId}-${index}`

        const existing = solvedProblems.get(externalProblemId)

        // Keep the first time the problem was solved
        if (
            !existing ||
            submission.creationTimeSeconds < existing.solvedAtTimestamp
        ) {
            solvedProblems.set(externalProblemId, {
                externalProblemId,
                title: submission.problem.name || null,
                url: `https://codeforces.com/problemset/problem/${contestId}/${index}`,
                tags: submission.problem.tags || [],
                rating: submission.problem.rating ?? null,
                solvedAtTimestamp: submission.creationTimeSeconds,
            })
        }
    }

    return Array.from(solvedProblems.values()).map((problem) => ({
        externalProblemId: problem.externalProblemId,
        title: problem.title,
        url: problem.url,
        tags: problem.tags,
        rating: problem.rating,
        solvedAt: new Date(
            problem.solvedAtTimestamp * 1000
        ).toISOString(),
    }))
}

const saveCodeforcesDailyActivity = async (
    userId,
    username
) => {
    const submissions =
        await getCodeforcesSubmissions(username)

    const dailyMap = new Map()

    for (const submission of submissions) {
        if (!submission.creationTimeSeconds) {
            continue
        }

        const date = getIndiaDate(
            submission.creationTimeSeconds
        )

        if (!dailyMap.has(date)) {
            dailyMap.set(date, {
                date,
                problemCount: 0,
                submissionCount: 0,
            })
        }

        const day = dailyMap.get(date)

        // Count EVERY submission attempt
        day.submissionCount += 1
    }

    const activities = Array.from(
        dailyMap.values()
    )

    return await saveDailyActivity(
        userId,
        "CODEFORCES",
        activities
    )
}

const saveCodeforcesProblemActivity = async (userId, username) => {
    const problems = await getCodeforcesSolvedProblems(username)

    const {db,get} = require("../../revision/core")
    for(let i=0;i<problems.length;i+=100){
        const part=problems.slice(i,i+100)
        await get(db.from("problems").upsert(part.map(p=>({
            platform:"CODEFORCES",external_problem_id:p.externalProblemId,title:p.title||p.externalProblemId,url:p.url
        })),{onConflict:"platform,external_problem_id",ignoreDuplicates:true}))
        const shared=await get(db.from("problems").select("id,external_problem_id").eq("platform","CODEFORCES").in("external_problem_id",part.map(p=>p.externalProblemId)))
        const byKey=new Map(shared.map(x=>[x.external_problem_id,x.id]))
        await get(db.from("problem_activity").upsert(part.map(p=>({
            user_id:userId,problem_id:byKey.get(p.externalProblemId),solved_at:p.solvedAt
        })),{onConflict:"user_id,problem_id"}))
        try {
            await get(db.from("sr_cf").upsert(part.map(p=>({key:p.externalProblemId,tags:p.tags,rating:p.rating}))))
        } catch(error){console.warn("[revision] CF metadata",error.code)}
    }
    return {savedProblems:problems.length}
}

module.exports = {
    getCodeforcesUser,
    getCodeforcesRatingHistory,
    getCodeforcesSubmissions,
    getCodeforcesStats,
    saveCodeforcesDailyActivity,
    getCodeforcesSolvedProblems,
    saveCodeforcesProblemActivity,
}