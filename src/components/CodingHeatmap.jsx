import { Count, useVisibleOnce } from "../motion/Motion"
import { connectedPlatforms, heatmapOptions } from "../utils/platforms"
import { useEffect, useMemo, useState } from "react"
import { supabase } from "../lib/supabase"
import { Activity, ChevronDown } from "lucide-react"

const platforms = [
    "All Platforms",
    "LeetCode",
    "Codeforces",
    "GeeksforGeeks",
    "GitHub",
]

const intensityClasses = [
    "bg-muted",
    "bg-primary/20",
    "bg-primary/40",
    "bg-primary/65",
    "bg-primary",
]


function getIntensity(submissions) {
    if (submissions === 0) return 0
    if (submissions <= 1) return 1
    if (submissions <= 3) return 2
    if (submissions <= 5) return 3
    return 4
}

function dateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

// Render the actual saved GitHub calendar (including its partial first
// month). Until the first sync with calendar markers, show a rolling year.
function getGithubDisplayRange(activityData, today) {
    const dates = activityData.filter(item => item.githubCalendarDay === true)
        .map(item => item.date).sort()
    if (dates.length) {
        const localDate = key => {
            const [year, month, day] = key.split("-").map(Number)
            return new Date(year, month - 1, day)
        }
        return { start: localDate(dates[0]), end: localDate(dates.at(-1)) }
    }
    const lastYear = today.getFullYear() - 1
    const month = today.getMonth()
    const lastDay = new Date(lastYear, month + 1, 0).getDate()
    return {
        start: new Date(lastYear, month, Math.min(today.getDate(), lastDay)),
        end: new Date(today.getFullYear(), month, today.getDate()),
    }
}

function CodingHeatmap({
    activityData: externalActivityData = null,
    loading: externalLoading = false,
    connectedAccounts = null,
}) {
    const [heatRef, visible] = useVisibleOnce()
    const [preferredPlatform, setSelectedPlatform] = useState("All Platforms")
    const options = useMemo(() => connectedAccounts === null ? platforms : heatmapOptions(connectedAccounts), [connectedAccounts])
    const accounts = useMemo(() => connectedPlatforms(connectedAccounts), [connectedAccounts])
    const selectedPlatform = options.includes(preferredPlatform) ? preferredPlatform : (options[0] || "All Platforms")

    const [isOpen, setIsOpen] = useState(false)
    const [hoveredDay, setHoveredDay] = useState(null)

    const [activityData, setActivityData] = useState(
        externalActivityData || []
    )

    const [loading, setLoading] = useState(
        externalActivityData === null
    )


    useEffect(() => {
        // Public profile se activity data mila hai
        // to existing heatmap ko wahi data use karna hai.
        if (externalActivityData !== null) {
            setActivityData(
                externalActivityData || []
            )

            setLoading(externalLoading)

            return
        }


        // Dashboard / normal heatmap:
        // logged-in user's activity backend se fetch karo.
        const fetchActivity = async () => {
            try {
                const {
                    data: { session },
                } = await supabase.auth.getSession()

                if (!session) {
                    setActivityData([])
                    return
                }

                const response = await fetch(
                    "https://codesync-su2x.onrender.com/api/verification/activity",
                    {
                        headers: {
                            Authorization:
                                `Bearer ${session.access_token}`,
                        },
                    }
                )

                const result =
                    await response.json()

                if (
                    !response.ok ||
                    !result.success
                ) {
                    throw new Error(
                        result.message ||
                        "Failed to fetch activity"
                    )
                }

                setActivityData(
                    result.data || []
                )
            } catch (error) {
                console.error(
                    "Heatmap activity error:",
                    error
                )

                setActivityData([])
            } finally {
                setLoading(false)
            }
        }

        fetchActivity()

    }, [externalActivityData, externalLoading])

    const months = useMemo(() => {
        const today = new Date()

        const activityMap = new Map(
            activityData.map((item) => [
                item.date,
                item,
            ])
        )

        const getDaySubmissions = (date) => {
            const activity = activityMap.get(dateKey(date))

            if (!activity) {
                return 0
            }

            if (selectedPlatform === "All Platforms") {
                return connectedAccounts === null ? activity.total || 0 :
                    ["LEETCODE", "CODEFORCES", "GFG"].reduce((sum, key) => sum + (accounts[key] ? Number(activity[key] || 0) : 0), 0)
            }

            const platformKey = {
                LeetCode: "LEETCODE",
                Codeforces: "CODEFORCES",
                GeeksforGeeks: "GFG",
                GitHub: "GITHUB",
            }[selectedPlatform]

            return activity[platformKey] || 0
        }

        const result = []
        const githubRange = selectedPlatform === "GitHub"
            ? getGithubDisplayRange(activityData, today) : null
        const endDate = githubRange?.end || today
        const monthCount = githubRange
            ? (endDate.getFullYear() - githubRange.start.getFullYear()) * 12 +
                endDate.getMonth() - githubRange.start.getMonth() + 1
            : 12

        for (let monthIndex = monthCount - 1; monthIndex >= 0; monthIndex--) {
            const monthDate = new Date(
                endDate.getFullYear(),
                endDate.getMonth() - monthIndex,
                1
            )

            const year = monthDate.getFullYear()
            const month = monthDate.getMonth()

            const daysInMonth = new Date(
                year,
                month + 1,
                0
            ).getDate()

            const weeks = []

            for (
                let week = 0;
                week < Math.ceil(daysInMonth / 7);
                week++
            ) {
                const weekDays = []

                for (let day = 0; day < 7; day++) {
                    const dayNumber =
                        week * 7 + day + 1

                    if (dayNumber > daysInMonth) {
                        weekDays.push(null)
                        continue
                    }

                    const date = new Date(
                        year,
                        month,
                        dayNumber
                    )

                    if (githubRange && (date < githubRange.start || date > githubRange.end)) {
                        weekDays.push(null)
                        continue
                    }

                    weekDays.push({
                        date,
                        submissions:
                            getDaySubmissions(date),
                    })
                }

                weeks.push(weekDays)
            }

            result.push({
                name: monthDate.toLocaleDateString(
                    "en-US",
                    {
                        month: "short",
                    }
                ),
                year,
                weeks,
            })
        }

        return result
    }, [activityData, selectedPlatform, accounts, connectedAccounts])



    const stats = useMemo(() => {
        let total = 0
        let activeDays = 0

        months.forEach((month) => {
            month.weeks.forEach((week) => {
                week.forEach((day) => {
                    if (!day) return

                    total += day.submissions

                    if (day.submissions > 0) {
                        activeDays++
                    }
                })
            })
        })

        return {
            total,
            activeDays,
            label:
                selectedPlatform === "All Platforms"
                    ? "Total Activity"
                    : selectedPlatform === "GitHub"
                        ? "Contributions"
                        : selectedPlatform === "Codeforces"
                            ? "Submissions"
                            : selectedPlatform === "GeeksforGeeks"
                                ? "Activity"
                                : "Submissions",
        }
    }, [months, selectedPlatform])

    const formatDate = (date) => {
        return date.toLocaleDateString("en-IN", {
            month: "short",
            day: "numeric",
            year: "numeric",
        })
    }

    if (!options.length) return null

    return (
        <section ref={heatRef} className="min-w-0 px-4 pt-5 sm:px-6 md:px-8 md:pt-7">
            {/* Header */}
            <div className="mb-4 flex flex-col items-stretch gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    <div className="flex flex-wrap items-center gap-2">
                        <Activity
                            size={19}
                            className="text-primary"
                        />

                        <h2 className="text-lg font-bold">
                            Problem Solving Activity
                        </h2>
                    </div>

                    <p className="mt-1 text-xs text-muted-foreground">
                        Practice activity across connected DSA platforms.
                    </p>
                </div>

                {/* Dropdown */}
                {options.length > 1 ? <div className="relative">
                    <button
                        onClick={() =>
                            setIsOpen(!isOpen)
                        }
                        className="flex min-w-[165px] items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-2.5 text-xs font-medium transition-colors hover:border-primary/40"
                    >
                        <span>
                            {selectedPlatform === "All Platforms" ? "All DSA Platforms" : selectedPlatform}
                        </span>

                        <ChevronDown
                            size={15}
                            className={`text-muted-foreground transition-transform ${isOpen
                                ? "rotate-180"
                                : ""
                                }`}
                        />
                    </button>

                    {isOpen && (
                        <div className="absolute right-0 top-full z-50 mt-2 w-[165px] overflow-hidden rounded-lg border border-border bg-card p-1 shadow-xl">
                            {options.map(
                                (platform) => (
                                    <button
                                        key={platform}
                                        onClick={() => {
                                            setSelectedPlatform(
                                                platform
                                            )
                                            setIsOpen(
                                                false
                                            )
                                        }}
                                        className={`w-full rounded-md px-3 py-2 text-left text-xs transition-colors ${selectedPlatform ===
                                            platform
                                            ? "bg-primary/10 text-primary"
                                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                                            }`}
                                    >
                                        {platform === "All Platforms" ? "All DSA Platforms" : platform}
                                    </button>
                                )
                            )}
                        </div>
                    )}
                </div> : <span className="text-xs font-medium text-muted-foreground">{selectedPlatform}</span>}
            </div>

            {/* Card */}
            <div className="min-w-0 rounded-2xl border border-border bg-card p-3 sm:p-6">
                {/* Oldest to newest; GitHub may span 13 partial calendar months. */}
                <div
                    key={selectedPlatform}
                    className={`w-full min-w-0 overflow-x-auto overscroll-x-contain pb-2 hide-scrollbar ${visible ? "cs-heat-visible" : ""}`}
                    aria-label="Problem solving activity by month; scroll horizontally to view all months"
                >
                    <div
                        className="grid w-max min-w-[620px] gap-3 overflow-visible pb-3 sm:min-w-[760px] sm:gap-4"
                        style={{ gridTemplateColumns: `repeat(${loading ? 12 : months.length || 12}, minmax(0, 1fr))` }}
                    >
                        {loading ? (
                            <div className="col-span-full flex h-40 items-center justify-center text-sm text-muted-foreground">
                                Loading activity...
                            </div>
                        ) : (
                            months.map(
                                (month, monthIndex) => (
                                    <div
                                        key={`${month.name}-${month.year}`}
                                        className="shrink-0"
                                    >
                                        {/* Month Name */}
                                        <p className="mb-3 text-center text-[11px] font-medium text-muted-foreground">
                                            {month.name}
                                        </p>

                                        {/* Month Grid */}
                                        <div className="mx-auto grid w-fit grid-cols-5 gap-[6px]">
                                            {month.weeks.map(
                                                (
                                                    week,
                                                    weekIndex
                                                ) => (
                                                    <div
                                                        key={
                                                            weekIndex
                                                        }
                                                        className="flex flex-col gap-[4px]"
                                                    >
                                                        {week.map(
                                                            (
                                                                day,
                                                                dayIndex
                                                            ) => {
                                                                if (
                                                                    !day
                                                                ) {
                                                                    return (
                                                                        <div
                                                                            key={
                                                                                dayIndex
                                                                            }
                                                                            className="h-[14px] w-[14px]"
                                                                        />
                                                                    )
                                                                }

                                                                const intensity =
                                                                    getIntensity(
                                                                        day.submissions
                                                                    )

                                                                const isHovered =
                                                                    hoveredDay?.monthIndex ===
                                                                    monthIndex &&
                                                                    hoveredDay?.weekIndex ===
                                                                    weekIndex &&
                                                                    hoveredDay?.dayIndex ===
                                                                    dayIndex

                                                                return (
                                                                    <div
                                                                        key={
                                                                            dayIndex
                                                                        }
                                                                        className="relative"
                                                                        onMouseEnter={(event) => {
                                                                            const rect = event.currentTarget.getBoundingClientRect()
                                                                            setHoveredDay({
                                                                                monthIndex,
                                                                                weekIndex,
                                                                                dayIndex,
                                                                                x: rect.left + rect.width / 2,
                                                                                y: rect.top,
                                                                            })
                                                                        }}
                                                                        onMouseLeave={() =>
                                                                            setHoveredDay(
                                                                                null
                                                                            )
                                                                        }
                                                                    >
                                                                        <div
                                                                            className={`cs-heat-cell h-[14px] w-[14px] cursor-pointer rounded-[3px] transition-all duration-150 hover:scale-110 hover:ring-1 hover:ring-foreground/40 ${intensityClasses[intensity]} ${intensity > 0 ? "cs-heat-cell-active" : ""}`}
                                                                            style={{ "--cell-delay": `${(monthIndex % 12) * 38 + weekIndex * 12 + dayIndex * 6}ms` }}
                                                                        />

                                                                        {/* Tooltip */}
                                                                        {isHovered && (
                                                                            <div
                                                                                style={{
                                                                                    position: "fixed",
                                                                                    left: `${hoveredDay.x}px`,
                                                                                    top: `${Math.max(72, hoveredDay.y - 8)}px`,
                                                                                    transform: "translate(-50%, -100%)",
                                                                                    zIndex: 9999,
                                                                                }}
                                                                                className="pointer-events-none whitespace-nowrap rounded-lg border border-slate-700 bg-[#171b27] px-3 py-2 text-white shadow-2xl"
                                                                            >
                                                                                <p className="text-[11px] font-semibold leading-4 text-white">
                                                                                    {formatDate(day.date)}
                                                                                </p>

                                                                                <p className="mt-0.5 text-[10px] leading-4 text-slate-300">
                                                                                    {day.submissions === 0
                                                                                        ? "No submissions"
                                                                                        : `${day.submissions} ${day.submissions === 1
                                                                                            ? "submission"
                                                                                            : "submissions"
                                                                                        }`}
                                                                                </p>

                                                                                <div className="absolute left-1/2 top-full h-2 w-2 -translate-x-1/2 -translate-y-1 rotate-45 border-b border-r border-slate-700 bg-[#171b27]" />
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                )
                                                            }
                                                        )}
                                                    </div>
                                                )
                                            )}
                                        </div>
                                    </div>
                                )
                            )
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="mt-6 flex flex-col items-start gap-4 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between">
                    {/* Stats */}
                    <div className="flex items-center">
                        <div className="pr-8">
                            <p className="font-mono text-xl font-bold">
                                <Count value={stats.total} />
                            </p>

                            <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                                {stats.label}
                            </p>
                        </div>

                        <div className="h-10 w-px bg-border" />

                        <div className="pl-8">
                            <p className="font-mono text-xl font-bold">
                                <Count value={stats.activeDays} />
                            </p>

                            <p className="mt-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                                Active Days
                            </p>
                        </div>
                    </div>

                    {/* Legend */}
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="mr-1 text-[10px] text-muted-foreground">
                            Less
                        </span>

                        {intensityClasses.map(
                            (className, index) => (
                                <span
                                    key={index}
                                    className={`h-3.5 w-3.5 rounded-[3px] ${className}`}
                                />
                            )
                        )}

                        <span className="ml-1 text-[10px] text-muted-foreground">
                            More
                        </span>
                    </div>
                </div>
            </div>
        </section>
    )
}

export default CodingHeatmap