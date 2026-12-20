import { toast, getToasts } from "../feedback/store"
import {
    Pencil,
    GraduationCap,
    RefreshCw,
} from "lucide-react"
import { useState } from "react"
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

    const [syncing, setSyncing] = useState(false)

    const handleSync = async () => {
        if (syncing) return
        const id = toast.loading("Synchronizing connected platforms…")
        try {
            setSyncing(true)

            const {
                data: { session },
            } = await supabase.auth.getSession()

            const response = await fetch(
                `${API_BASE_URL}/api/platform-sync/sync`,
                {
                    method: "POST",
                    headers: {
                        Authorization: `Bearer ${session.access_token}`,
                        "Content-Type": "application/json",
                    },
                }
            )

            const payload = await response.json()
            if (response.status === 429) {
                toast.warning(payload.message || "Sync already running. Try again in a minute.", { id })
                return
            }
            const synced = payload.result?.synced
            const failed = payload.result?.failed

            if (!Array.isArray(synced) || !Array.isArray(failed)) {
                throw new Error("Sync failed")
            }

            if (!synced.length && failed.length) {
                invalidateUserCaches(session.user.id)
                const message = "Sync incomplete for: " + failed.map(item => item.platform).join(", ") + ". Refreshing available data."
                if (!rememberSync(session.user.id, message, "warning")) { toast.warning(message, { id }); await new Promise(resolve => setTimeout(resolve, 1200)) }
                window.location.reload()
                return
            }
            if (!response.ok) throw new Error("Sync failed")

            invalidateUserCaches(session.user.id)

            if (failed.length) {
                const message = "Synced: " + synced.map(item => item.platform).join(", ") +
                    ". Failed: " + failed.map(item => item.platform).join(", ")
                if (!rememberSync(session.user.id, message, "warning")) { toast.warning(message, { id }); await new Promise(resolve => setTimeout(resolve, 1200)) }
            } else if (!synced.length) {
                toast.info("No verified platforms to sync.", { id })
                return
            } else {
                if (!rememberSync(session.user.id)) { toast.success("Platform data synced successfully.", { id }); await new Promise(resolve => setTimeout(resolve, 1200)) }
            }
            window.location.reload()
        } catch (error) {
            console.error("Manual sync error:", error)
            toast.error("Sync failed. Please try again.", { id })
        } finally {
            setSyncing(false)
            if (getToasts().some(item => item.id === id && item.type === "loading")) toast.dismiss(id)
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

                    <div className="absolute right-[180px] top-1/2 hidden -translate-y-1/2 text-center lg:block">
                        <p className="max-w-[230px] text-sm font-medium leading-6 text-foreground/80">
                            “Discipline today,
                            <br />
                            better results tomorrow.”
                        </p>
                    </div>

                    <div className="absolute bottom-3 right-3 flex gap-2 md:bottom-auto md:right-6 md:top-5">

                        <button
                            type="button"
                            onClick={handleSync}
                            disabled={syncing}
                            className={`
                            ${syncing ? "cs-sync-busy" : ""}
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

                            {syncing ? "Syncing..." : "Sync"}
                        </button>

                    </div>
                </div>
            </div>
        </section>
    )
}

export default DashboardHeader