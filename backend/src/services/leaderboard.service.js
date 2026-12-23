const supabase = require("../config/supabase")

const {controls}=require("./siteControls")
let cacheRevision=-1
const PAGE_SIZE = 500

let cache = null
let cachedAt = 0
let pending = null

const fetchLeaderboard = async () => {
    const rows = []

    for (let offset = 0; ; offset += PAGE_SIZE) {
        const { data, error } = await supabase
            .rpc("cs_leaderboard_v3")
            .order("rank", { ascending: true })
            .range(offset, offset + PAGE_SIZE - 1)
            .abortSignal(AbortSignal.timeout(10000))

        if (error) {
            throw new Error(error.message)
        }

        rows.push(...(data || []))

        if (!data || data.length < PAGE_SIZE) break
    }

    return rows
}

const getLeaderboard = async (currentUserId) => {
    const config=await controls()
    if (!cache || cacheRevision!==config.revision || Date.now() - cachedAt >= config.cache_seconds*1000) {
        if (!pending) {
            pending = fetchLeaderboard()
                .then(rows => {
                    cache = rows
                    cachedAt = Date.now()
                    cacheRevision=config.revision
                    return rows
                })
                .finally(() => {
                    pending = null
                })
        }

        await pending
    }

    const currentUser = cache.find(
        student => student.userId === currentUserId
    )

    if (!currentUser && currentUserId && cache.length) {
        const rows = [...cache, {
            userId: currentUserId,
            name: "Student",
            username: null,
            avatar: null,
            score: 0,
            solved: 0,
                githubContributions: 0,
            maxStreak: 0,
        }];

        rows.sort((a, b) =>
            b.score - a.score ||
            b.solved - a.solved ||
            a.name.localeCompare(b.name)
        );

        const leaderboard = rows.map((row, i) => ({
            ...row,
            rank: i + 1,
        }));

        return {
            leaderboard,
            currentUserRank: leaderboard.find(
                row => row.userId === currentUserId
            )?.rank ?? null,
        };
    }

    return {
        leaderboard: cache,
        currentUserRank: currentUser?.rank ?? null,
    }
}

async function invalidateLeaderboard() {
    // Wait for an already-running read so an older snapshot cannot repopulate
    // the cache after the invalidation.
    if (pending) await pending.catch(() => {});
    cache = null;
    cachedAt = 0;
    cacheRevision = -1;
}
module.exports = { getLeaderboard, invalidateLeaderboard }
