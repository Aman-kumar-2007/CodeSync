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
    const rank = profile?.rank ?? null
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