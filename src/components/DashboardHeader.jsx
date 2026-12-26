import {useSiteControls} from "../lib/SiteControls"
import { toast, getToasts } from "../feedback/store"
import {
    GraduationCap,
    RefreshCw,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { rememberSync } from "../motion/progress"
import { supabase } from "../lib/supabase"

const API_BASE_URL = "https://codesync-su2x.onrender.com"

import {
    invalidateUserCaches,
} from "../utils/pageCache"

function DashboardHeader({
    profile,
    setActivePage,
}) {

    const flags=useSiteControls()
    const available=flags.leetcode||flags.codeforces||flags.github||flags.gfg
    const [syncing, setSyncing] = useState(false)
    const [quota, setQuota] = useState(null)
    const [now, setNow] = useState(Date.now)
    const inFlight = useRef(false)
    const sequence = useRef(0)

    const applyQuota = useCallback(value => {
        if (!Number.isInteger(value?.remaining) || value.remaining < 0 || value.remaining > 2) return
        const received = Date.now()
        setNow(received)
        setQuota({
            remaining: value.remaining,
            dailyRemaining:value.dailyRemaining, dailyLimit:value.dailyLimit,
            until: value.remaining < 2 ? received + Math.max(1, Number(value.nextSlotInSeconds || value.retryAfterSeconds) || 1) * 1000 : 0,
        })
    }, [])

    const refreshQuota = useCallback(async () => {
        if (inFlight.current) return
        const ticket = ++sequence.current
        try {
            const { data: { session } } = await supabase.auth.getSession()
            if (!session?.access_token) return
            const response = await fetch(`${API_BASE_URL}/api/platform-sync/status`, {
                headers: { Authorization: `Bearer ${session.access_token}` },
                cache: "no-store",
            })
            if (!response.ok) return
            const payload = await response.json()
            if (ticket === sequence.current && !inFlight.current) applyQuota(payload.quota)
        } catch {
            // The server still enforces the quota even when status cannot load.
        }
    }, [applyQuota])

    useEffect(() => {
        refreshQuota()
        window.addEventListener("focus", refreshQuota)
        return () => {
            ++sequence.current
            window.removeEventListener("focus", refreshQuota)
        }
    }, [refreshQuota])

    useEffect(() => {
        if (!quota?.until) return
        const update = () => setNow(Date.now())
        const timer = quota.remaining === 0 ? setInterval(() => {
            update()
            if (Date.now() >= quota.until) clearInterval(timer)
        }, 1000) : null
        const expiry = setTimeout(() => {
            update()
            refreshQuota()
        }, Math.max(0, quota.until - Date.now()) + 100)
        return () => { clearInterval(timer); clearTimeout(expiry) }
    }, [quota?.until, quota?.remaining, refreshQuota])

    const waitSeconds = quota?.until ? Math.max(0, Math.ceil((quota.until - now) / 1000)) : 0
    const locked = quota?.remaining === 0 && waitSeconds > 0
    const formatWait = seconds => seconds >= 60 ? `${Math.ceil(seconds / 60)} min` : `${Math.max(1, seconds)} sec`
    const quotaMessage = value => {
        if (!Number.isInteger(value?.remaining)) return ""
        return value.remaining > 0
            ? ` ${value.remaining}/2 manual syncs available.`
            : ` Next manual sync in ${formatWait(Number(value.retryAfterSeconds) || 1)}.`
    }

    const handleSync = async () => {
        if (inFlight.current || !available) return
        if (locked && quota.until > Date.now()) {
            toast.warning(`Manual sync limit reached. Try again in ${formatWait(Math.ceil((quota.until - Date.now()) / 1000))}.`, { title: "Manual sync limit reached" })
            return
        }
        inFlight.current = true
        ++sequence.current
        setSyncing(true)
        const id = toast.loading("Refreshing data from your connected platforms.", { title: "Sync started" })
        try {
            const { data: { session } } = await supabase.auth.getSession()
            if (!session?.access_token) {
                toast.error("Please sign in again.", { id })
                return
            }
            const response = await fetch(`${API_BASE_URL}/api/platform-sync/sync`, {
                method: "POST",
                headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
            })
            const payload = await response.json()
            applyQuota(payload.quota)
            if (response.status === 429) {
                const limited = payload.code === "MANUAL_SYNC_LIMIT"
                toast.warning(limited
                    ? `Manual sync limit reached. Try again in ${formatWait(payload.retryAfterSeconds || 1)}.`
                    : payload.message || "Sync already running. Try again in a minute.",
                { id, title: limited ? "Manual sync limit reached" : "Sync temporarily unavailable" })
                return
            }
            const synced = payload.result?.synced
            const failed = payload.result?.failed
            if (!Array.isArray(synced) || !Array.isArray(failed)) {
                toast.error((payload.message || "Sync failed. Please try again.") + quotaMessage(payload.quota), { id })
                return
            }

            if (!synced.length && failed.length) {
                invalidateUserCaches(session.user.id)
                const message = "Sync incomplete for: " + failed.map(item => item.platform).join(", ") + ". Refreshing available data." + quotaMessage(payload.quota)
                if (!rememberSync(session.user.id, message, "warning")) { toast.warning(message, { id }); await new Promise(resolve => setTimeout(resolve, 1200)) }
                window.location.reload()
                return
            }
            if (!response.ok) throw new Error("Sync failed")
            invalidateUserCaches(session.user.id)

            if (failed.length) {
                const message = "Synced: " + synced.map(item => item.platform).join(", ") +
                    ". Failed: " + failed.map(item => item.platform).join(", ") + "." + quotaMessage(payload.quota)
                if (!rememberSync(session.user.id, message, "warning")) { toast.warning(message, { id }); await new Promise(resolve => setTimeout(resolve, 1200)) }
            } else if (!synced.length) {
                toast.info("No verified platforms to sync." + quotaMessage(payload.quota), { id })
                return
            } else {
                const message = "Platform data synced successfully." + quotaMessage(payload.quota)
                if (!rememberSync(session.user.id, message)) { toast.success(message, { id }); await new Promise(resolve => setTimeout(resolve, 1200)) }
            }
            window.location.reload()
        } catch (error) {
            toast.error("Sync failed. Please try again.", { id })
        } finally {
            inFlight.current = false
            setSyncing(false)
            if (getToasts().some(item => item.id === id && item.type === "loading")) toast.dismiss(id)
            refreshQuota()
        }
    }

    const getGreeting = () => {
        const hour = new Date().getHours()

        if (hour < 12) {
            return "Good morning"
        }

        if (hour < 17) {
            return "Good afternoon"
        }

        if (hour < 21) {
            return "Good evening"
        }

        return "Good night"
    }

    const name =
        profile?.name ||
        profile?.full_name ||
        "Student"

    const branch =
        profile?.branch ||
        "CSE"

    return (
        <section className="cs-enter px-4 pb-5 pt-5 sm:px-6 md:px-8 md:pb-6 md:pt-7">
            <div
                className="
                    relative
                    min-h-[150px] h-auto md:h-[150px]
                    overflow-hidden
                    rounded-2xl
                    border
                    border-primary/20
                    bg-card
                "
            >
                {/* Glow */}

                <div
                    className="
                        pointer-events-none
                        absolute
                        -right-20
                        -top-24
                        h-64
                        w-64
                        rounded-full
                        bg-primary/20
                        blur-3xl
                    "
                />

                <div
                    className="
                        pointer-events-none
                        absolute
                        bottom-[-90px]
                        left-[48%]
                        h-[180px]
                        w-[320px]
                        rounded-[50%]
                        bg-indigo-500/10
                        blur-2xl
                    "
                />
                
                <div className="relative flex min-h-[150px] items-stretch justify-between px-4 py-4 md:h-full md:items-center md:px-7 md:py-0">
                    {/* Left */}

                    <div className="flex min-w-0 flex-1 flex-col justify-between gap-5 py-1 pr-1 md:h-full md:py-5 md:pr-0">
                        <div>
                            <h1 className="break-words text-xl font-bold leading-tight tracking-tight sm:text-2xl">
                                {getGreeting()}, {name}.
                            </h1>

                            <p className="mt-1 text-sm text-muted-foreground">
                                Keep solving, keep growing!
                            </p>
                        </div>

                        {/* Branch */}

                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <GraduationCap
                                size={15}
                                className="text-primary"
                            />

                            <span>
                                {branch}
                            </span>
                        </div>
                    </div>

                    {/* Quote */}

                    <div className="absolute right-[230px] top-1/2 hidden -translate-y-1/2 text-center lg:block">
                        <p className="max-w-[230px] text-sm font-medium leading-6 text-foreground/80">
                            “Discipline today,
                            <br />
                            better results tomorrow.”
                        </p>
                    </div>

                    <div className="absolute bottom-3 right-3 flex flex-col items-end gap-1 md:bottom-auto md:right-6 md:top-5">

                        <button
                            type="button"
                            onClick={handleSync}
                            disabled={syncing||!available}
                            aria-disabled={locked || syncing}
                            title={locked ? "Manual sync limit reached" : quota ? `${quota.remaining} of 2 manual syncs remaining per hour` : "Refresh connected platforms"}
                            className={`
                            ${syncing ? "cs-sync-busy" : ""} ${locked ? "opacity-60" : ""}
                            flex items-center gap-2
                            rounded-lg
                            border border-primary/50
                            bg-primary/5
                            px-3 py-2 md:px-4 md:py-2.5
                            text-xs font-semibold
                            text-foreground
                            transition-colors
                            hover:bg-primary/10
                            disabled:opacity-50
                             `}
                        >
                            <RefreshCw
                                size={14}
                                className={syncing ? "animate-spin" : ""}
                            />

                            {!available?"Sync paused":syncing ? "Syncing..." : locked ? `Sync in ${formatWait(waitSeconds)}` : "Sync"}
                        </button>
                        {!syncing && quota && !locked && quota.remaining > 0 && (
                            <span className="text-[10px] text-muted-foreground tabular-nums">{quota.remaining}/2 syncs left · {Number.isInteger(quota.dailyRemaining)?quota.dailyRemaining+" today":"hourly"}</span>
                        )}

                    </div>
                </div>
            </div>
        </section>
    )
}

export default DashboardHeader