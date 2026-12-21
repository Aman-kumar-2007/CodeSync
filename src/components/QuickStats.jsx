import { useEffect, useState } from "react"
import { supabase } from "../lib/supabase"
import { Count } from "../motion/Motion"
import { connectedPlatforms } from "../utils/platforms"
import {
    Code2,
    Trophy,
    Flame,
    Medal,
    GitBranch,
} from "lucide-react"

function QuickStats({ profile, importing = false }) {
    const platforms = connectedPlatforms(profile?.platforms)
    const hasCoding = Boolean(platforms.LEETCODE || platforms.CODEFORCES || platforms.GFG)
    const codingPending = ["LEETCODE","CODEFORCES","GFG"].some(key => platforms[key]?.statsReady === false)
    const anyPending = Object.values(platforms).some(item => item.statsReady === false)
    const problemsSolved = codingPending ? "—" : profile?.solved ?? 0
    const currentStreak = profile?.currentStreak ?? 0
    const userId = profile?.userId
    const rankPending = anyPending || importing
    const [rankResult, setRankResult] = useState(null)

    // A cached dashboard profile can contain an old rank. Use the same
    // authenticated rank source as the leaderboard, independently of sync.
    useEffect(() => {
        if (!userId || rankPending) return
        let cancelled = false
        let inFlight = false
        let request
        let lastStarted = 0
        const refreshRank = async () => {
            if (cancelled || inFlight || document.visibilityState === "hidden" ||
                Date.now() - lastStarted < 5000) return
            inFlight = true
            lastStarted = Date.now()
            request = new AbortController()
            const timeout = setTimeout(() => request.abort(), 15000)
            try {
                const { data: { session } } = await supabase.auth.getSession()
                if (cancelled || session?.user?.id !== userId || !session.access_token) return
                const response = await fetch(
                    "https://codesync-su2x.onrender.com/api/leaderboard?rankOnly=1",
                    {
                        headers: { Authorization: `Bearer ${session.access_token}` },
                        cache: "no-store",
                        signal: request.signal,
                    }
                )
                const result = await response.json()
                if (!response.ok || !result.success) throw new Error("Rank unavailable")
                const rank = result.currentUserRank
                if (!cancelled) setRankResult({
                    userId,
                    rank: Number.isInteger(rank) && rank > 0 ? rank : null,
                })
            } catch {
                if (!cancelled) setRankResult({ userId, rank: null })
            } finally {
                clearTimeout(timeout)
                inFlight = false
            }
        }
        refreshRank()
        const interval = setInterval(refreshRank, 60000)
        document.addEventListener("visibilitychange", refreshRank)
        return () => {
            cancelled = true
            request?.abort()
            clearInterval(interval)
            document.removeEventListener("visibilitychange", refreshRank)
        }
    }, [userId, rankPending, profile?.rank])

    const rank = rankResult?.userId === userId ? rankResult?.rank : null
    const stats = [
        ...(hasCoding ? [{ label: "Problems Solved", value: problemsSolved, icon: Code2 }] : []),
        {
            label: "Streak",
            value: anyPending || importing ? "—" : currentStreak, suffix: anyPending || importing ? "" : "d",
            icon: Flame,
        },
        {
            label: "Global Rank",
            value: !anyPending && !importing && rank ? `#${rank}` : "—",
            icon: Medal,
        },
        ...(platforms.CODEFORCES
            ? [{ label: "CF Rating", value: platforms.CODEFORCES.statsReady === false ? "—" : platforms.CODEFORCES.rating ?? "—", icon: Trophy }]
            : platforms.LEETCODE
                ? [{ label: "LC Rating", value: platforms.LEETCODE.statsReady === false || platforms.LEETCODE.rating == null ? "—" : Math.round(platforms.LEETCODE.rating), icon: Trophy }]
                : []),
        ...(!hasCoding && platforms.GITHUB ? [{ label: "Contributions", value: platforms.GITHUB.statsReady === false ? "—" : platforms.GITHUB.contributions ?? 0, icon: GitBranch }] : []),
    ]

    return (
        <section className="px-4 sm:px-6 md:px-8">
            <div className="cs-stagger grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
                {stats.map((stat) => {
                    const Icon = stat.icon

                    return (
                        <div
                            key={stat.label}
                            className="cs-lift flex min-w-0 min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-3 py-2 sm:px-5"
                        >
                            <Icon
                                size={14}
                                strokeWidth={1.8}
                                className={stat.label === "Streak" && currentStreak > 0 ? "cs-streak" : "text-muted-foreground"}
                            />

                            <span className="min-w-0 truncate text-xs text-muted-foreground sm:text-sm">
                                {stat.label}
                            </span>

                            <span className="shrink-0 font-mono text-xs font-bold text-foreground sm:text-sm">
                                <Count value={stat.value} suffix={stat.suffix} />
                            </span>
                        </div>
                    )
                })}
            </div>
        </section>
    )
}

export default QuickStats