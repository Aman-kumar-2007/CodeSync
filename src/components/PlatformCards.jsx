import PlatformImportCard from "./PlatformImportCard"
import { Count } from "../motion/Motion"
import { connectedPlatforms, platformGrid, profileUrl } from "../utils/platforms"
import {
    Code2,
    Trophy,
    GitBranch,
    ExternalLink,
} from "lucide-react"

function PlatformCards({ profile, onConnect, importing = false }) {
    const platforms = connectedPlatforms(profile?.platforms)
    const leetcode = platforms.LEETCODE || {}
    const codeforces = platforms.CODEFORCES || {}
    const github = platforms.GITHUB || {}
    const gfg = platforms.GFG || {}
    const count = Object.keys(platforms).length
    if (!count) return (
        <section className="px-4 pt-5 sm:px-6 md:px-8 md:pt-7">
            <div className="rounded-2xl border border-border bg-card p-6">
                <h3 className="font-semibold">Connect a coding platform</h3>
                <p className="mt-1 text-sm text-muted-foreground">Connect your accounts to track coding progress.</p>
                <button type="button" onClick={onConnect} className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Connect platforms</button>
            </div>
        </section>
    )
    const easy =
        leetcode.easySolved ??
        leetcode.easy_solved ??
        0

    const medium =
        leetcode.mediumSolved ??
        leetcode.medium_solved ??
        0

    const hard =
        leetcode.hardSolved ??
        leetcode.hard_solved ??
        0

    const leetcodeTotal =
        leetcode.solved ??
        leetcode.problemsSolved ??
        leetcode.problems_solved ??
        0

    const maxDifficulty = Math.max(
        easy,
        medium,
        hard,
        1
    )

    const openProfile = (url) => {
        if (!url) return

        window.open(
            url,
            "_blank",
            "noopener,noreferrer"
        )
    }

    return (
        <section className="px-4 pt-5 sm:px-6 md:px-8 md:pt-7">
            <div className={`cs-stagger grid min-w-0 grid-cols-1 gap-4 ${platformGrid(count)}`}>

                {/* ================================================= */}
                {/* LEETCODE                                         */}
                {/* ================================================= */}

                {platforms.LEETCODE?.statsReady === false && <PlatformImportCard platform="LEETCODE" importing={importing} />}
                {platforms.LEETCODE && platforms.LEETCODE.statsReady !== false && (
                <div className="cs-lift min-h-[230px] min-w-0 rounded-2xl border border-[#f59e0b]/30 bg-card p-4 sm:p-5">

                    <div className="flex flex-wrap items-center justify-between gap-2">

                        <div className="flex items-center gap-3">

                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f59e0b]/15 text-[#f59e0b]">
                                <Code2
                                    size={24}
                                    strokeWidth={2}
                                />
                            </div>

                            <h3 className="text-lg font-bold text-[#f59e0b]">
                                LeetCode
                            </h3>

                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                openProfile(
                                    profileUrl("LEETCODE", leetcode)
                                )
                            }
                            disabled={
                                !profileUrl("LEETCODE", leetcode)
                            }
                            className="flex items-center gap-1.5 text-sm font-semibold text-[#c084fc] transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            View Profile
                            <ExternalLink size={15} />
                        </button>

                    </div>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 sm:mt-7 sm:flex-nowrap sm:gap-6">

                        <div>

                            <p className="font-mono text-5xl font-bold">
                                <Count value={leetcodeTotal} />
                            </p>

                            <p className="mt-2 text-sm text-muted-foreground">
                                Problems Solved
                            </p>

                        </div>

                        <div className="w-full max-w-[220px] space-y-3 sm:w-[140px] sm:flex-none">

                            <div>
                                <div className="mb-1.5 flex justify-between text-xs">
                                    <span className="text-emerald-400">
                                        Easy
                                    </span>

                                    <span className="font-mono">
                                        {easy}
                                    </span>
                                </div>

                                <div className="h-1.5 rounded-full bg-muted">
                                    <div
                                        className="cs-fill h-full rounded-full bg-emerald-400"
                                        style={{
                                            width: `${(easy / maxDifficulty) * 100}%`,
                                        }}
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 flex justify-between text-xs">
                                    <span className="text-amber-400">
                                        Medium
                                    </span>

                                    <span className="font-mono">
                                        {medium}
                                    </span>
                                </div>

                                <div className="h-1.5 rounded-full bg-muted">
                                    <div
                                        className="cs-fill h-full rounded-full bg-amber-400"
                                        style={{
                                            width: `${(medium / maxDifficulty) * 100}%`,
                                        }}
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="mb-1.5 flex justify-between text-xs">
                                    <span className="text-red-400">
                                        Hard
                                    </span>

                                    <span className="font-mono">
                                        {hard}
                                    </span>
                                </div>

                                <div className="h-1.5 rounded-full bg-muted">
                                    <div
                                        className="cs-fill h-full rounded-full bg-red-400"
                                        style={{
                                            width: `${(hard / maxDifficulty) * 100}%`,
                                        }}
                                    />
                                </div>
                            </div>

                        </div>

                    </div>

                </div>)}

                {/* ================================================= */}
                {/* CODEFORCES                                       */}
                {/* ================================================= */}

                {platforms.CODEFORCES?.statsReady === false && <PlatformImportCard platform="CODEFORCES" importing={importing} />}
                {platforms.CODEFORCES && platforms.CODEFORCES.statsReady !== false && (
                <div className="cs-lift min-h-[230px] min-w-0 rounded-2xl border border-[#2196f3]/30 bg-card p-4 sm:p-5">

                    <div className="flex flex-wrap items-center justify-between gap-2">

                        <div className="flex items-center gap-3">

                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#2196f3]/15 text-[#2196f3]">
                                <Trophy
                                    size={22}
                                    strokeWidth={2}
                                />
                            </div>

                            <h3 className="text-lg font-bold text-[#2196f3]">
                                Codeforces
                            </h3>

                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                openProfile(
                                    profileUrl("CODEFORCES", codeforces)
                                )
                            }
                            disabled={
                                !profileUrl("CODEFORCES", codeforces)
                            }
                            className="flex items-center gap-1.5 text-sm font-semibold text-[#2196f3] transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            View Profile
                            <ExternalLink size={15} />
                        </button>

                    </div>

                    <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-6">

                        <div>

                            <p className="font-mono text-3xl font-bold leading-none">
                                <Count value={codeforces.solved ?? codeforces.problemsSolved ?? 0} />
                            </p>

                            <p className="mt-2 text-xs text-muted-foreground">
                                Problems Solved
                            </p>

                        </div>

                        <div>

                            <p className="font-mono text-3xl font-bold leading-none text-[#2196f3]">
                                <Count value={codeforces.rating ?? codeforces.currentRating ?? "—"} />
                            </p>

                            <p className="mt-2 text-xs text-muted-foreground">
                                Current Rating
                            </p>

                        </div>

                    </div>

                    <div className="relative mt-5 border-t border-border pt-3">

                        <div className="grid grid-cols-2">

                            <div>

                                <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    Max Rating
                                </p>

                                <p className="mt-1 font-mono text-sm font-bold">
                                    {codeforces.maxRating ??
                                        "—"}
                                </p>

                            </div>

                            <div className="pl-6">

                                <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    Contests
                                </p>

                                <p className="mt-1 font-mono text-sm font-bold">
                                    {codeforces.contests ??
                                        0}
                                </p>

                            </div>

                        </div>

                        <div className="absolute left-1/2 top-1/2 h-7 w-px -translate-x-1/2 -translate-y-1/2 bg-border" />

                    </div>

                </div>)}

                {/* ================================================= */}
                {/* GITHUB                                            */}
                {/* ================================================= */}

                {platforms.GITHUB?.statsReady === false && <PlatformImportCard platform="GITHUB" importing={importing} />}
                {platforms.GITHUB && platforms.GITHUB.statsReady !== false && (
                <div className="cs-lift min-h-[230px] min-w-0 rounded-2xl border border-emerald-500/30 bg-card p-4 sm:p-5">

                    <div className="flex flex-wrap items-center justify-between gap-2">

                        <div className="flex items-center gap-3">

                            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                                <GitBranch
                                    size={24}
                                    strokeWidth={2}
                                />
                            </div>

                            <h3 className="text-lg font-bold text-emerald-400">
                                GitHub
                            </h3>

                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                openProfile(
                                    profileUrl("GITHUB", github)
                                )
                            }
                            disabled={
                                !profileUrl("GITHUB", github)
                            }
                            className="flex items-center gap-1.5 text-sm font-semibold text-emerald-400 transition-opacity hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            View Profile
                            <ExternalLink size={15} />
                        </button>

                    </div>
                    <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-[auto_1fr] sm:items-end sm:gap-5">

                        {/* Contributions */}
                        <div className="min-w-0">
                            <p className="font-mono text-5xl font-bold leading-none sm:text-5xl">
                                <Count value={github.contributions ?? 0} />
                            </p>

                            <p className="mt-3 text-sm text-muted-foreground sm:text-base">
                                Contributions
                            </p>
                        </div>

                        <div className="min-w-0 rounded-xl border border-border bg-muted/25 p-4">
                            <p className="font-mono text-3xl font-bold"><Count value={github.repositories ?? 0} /></p>
                            <p className="mt-2 text-sm text-muted-foreground">Total Repositories</p>
                        </div>

                    </div>

                </div>)}

                {platforms.GFG?.statsReady === false && <PlatformImportCard platform="GFG" importing={importing} />}
                {platforms.GFG && platforms.GFG.statsReady !== false && (
                    <div className="cs-lift min-h-[230px] min-w-0 rounded-2xl border border-emerald-500/30 bg-card p-4 sm:p-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500"><Code2 size={24}/></div>
                                <h3 className="text-lg font-bold text-emerald-500">GeeksforGeeks</h3>
                            </div>
                            <button type="button" onClick={() => openProfile(profileUrl("GFG", gfg))} className="flex items-center gap-1.5 text-sm font-semibold text-emerald-500">View Profile <ExternalLink size={15}/></button>
                        </div>
                        <div className="mt-6 flex flex-wrap items-center justify-between gap-5">
                            <div><p className="font-mono text-5xl font-bold"><Count value={gfg.solved ?? 0} /></p><p className="mt-2 text-sm text-muted-foreground">Problems Solved</p></div>
                            <div className="grid min-w-[140px] grid-cols-2 gap-3 sm:flex-1">
                                {["basic","easy","medium","hard"].map(d => <div key={d} className="rounded-lg bg-muted/30 p-2"><p className="text-xs capitalize text-muted-foreground">{d}</p><p className="font-mono font-semibold">{gfg[d+"Solved"] ?? 0}</p></div>)}
                            </div>
                        </div>
                    </div>
                )}

            </div>
        </section>
    )
}

export default PlatformCards