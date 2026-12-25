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

    // Enrich only existing ranked rows; ranking, score and badge calculations remain unchanged.
    const years=new Map();
    for(let i=0;i<rows.length;i+=200){
        const ids=rows.slice(i,i+200).map(r=>r.userId);
        const {data,error}=await supabase.from("student_profiles").select("user_id,academic_year").in("user_id",ids).abortSignal(AbortSignal.timeout(10000));
        if(error)throw Error(error.message);
        for(const p of data||[])years.set(p.user_id,p.academic_year);
    }
    return rows.map(r=>({...r,academicYear:years.get(r.userId)??null}))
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
        const {data:own}=await supabase.from("student_profiles").select("academic_year").eq("user_id",currentUserId).maybeSingle();
        const rows = [...cache, {
            userId: currentUserId,
            name: "Student",
            username: null,
            avatar: null,
            academicYear:own?.academic_year??null,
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
