import CodeSyncLoader from "./CodeSyncLoader";
import { toast, confirmAction } from "../feedback/store"
import { useEffect, useState } from "react"
import {
    Bell,
    Trophy,
    Medal,
    Zap,
    CheckCheck,
    Clock3,
    Trash2,
} from "lucide-react"
import { useInbox } from "../lib/notifications"
import { useSiteControls } from "../lib/SiteControls"


const getNotificationIcon = (type) => {
    switch (type) {
        case "CONTEST":
            return {
                icon: Trophy,
                iconClass: "text-amber-400",
                bgClass: "bg-amber-400/10",
            }

        case "LEADERBOARD":
            return {
                icon: Medal,
                iconClass: "text-blue-400",
                bgClass: "bg-blue-400/10",
            }

        case "STREAK":
            return {
                icon: Zap,
                iconClass: "text-violet-400",
                bgClass: "bg-violet-400/10",
            }

        default:
            return {
                icon: Bell,
                iconClass: "text-primary",
                bgClass: "bg-primary/10",
            }
    }
}


const formatNotificationTime = (date) => {
    if (!date) return ""

    const createdAt = new Date(date)
    const now = new Date()
    const diffMinutes = Math.floor(
        Math.max(
            0,
            now.getTime() - createdAt.getTime()
        ) / (1000 * 60)
    )

    if (diffMinutes < 1) return "Just now"
    if (diffMinutes < 60) return `${diffMinutes}m ago`

    const diffHours = Math.floor(
        diffMinutes / 60
    )

    if (diffHours < 24) return `${diffHours}h ago`

    const diffDays = Math.floor(
        diffHours / 24
    )

    if (diffDays < 7) return `${diffDays}d ago`

    return createdAt.toLocaleDateString(
        "en-IN",
        {
            day: "numeric",
            month: "short",
            year: "numeric",
        }
    )
}


function Notifications({active = true}) {
    const flags = useSiteControls()
    const [offset,setOffset] = useState(0)
    const {notifications, unreadCount, totalCount, loading, error, busy:actionLoading, refresh, act} = useInbox(active && flags.notifications,offset)
    useEffect(() => {
        if (active && !loading && !error && offset > 0 && offset >= totalCount) setOffset(Math.max(0,Math.floor((totalCount-1)/100)*100))
    },[active,loading,error,offset,totalCount])
    const perform = async (path, method, message) => {
        try { if(await act(path,method)) { if(path === "" || path === "/read-all") setOffset(0); if(message)toast.success(message) } }
        catch(error) {toast.error(error.message || "Could not update notifications.")}
    }
    const markAsRead = id => perform("/"+encodeURIComponent(id)+"/read","PUT")
    const markAllAsRead = () => perform("/read-all","PUT","All notifications marked as read.")
    const clearAll = async () => {
        if(!totalCount || !await confirmAction("Clear all notifications?", {title:"Clear notifications",confirmLabel:"Clear all",danger:true}))return
        await perform("","DELETE","Notifications cleared.")
    }

    if (loading) return <CodeSyncLoader label="Loading notifications" />;

    return (
        <div className="min-h-[calc(100vh-72px)] bg-background px-4 py-5 text-foreground sm:px-6 lg:px-7">

            <div className="mx-auto max-w-[1000px]">

                {/* Header */}
                <section className="mb-5 overflow-hidden rounded-2xl border border-border bg-card">

                    <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center sm:justify-between">

                        <div className="flex items-center gap-4">

                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                <Bell size={21} />
                            </div>

                            <div>

                                <h1 className="cs-page-title text-2xl font-extrabold">
                                    Notifications
                                </h1>

                                <p className="mt-1 text-sm text-muted-foreground">
                                    Stay updated with your CodeSync activity.
                                </p>

                            </div>

                        </div>


                        <button
                            type="button"
                            onClick={markAllAsRead}
                            disabled={
                                actionLoading ||
                                unreadCount === 0
                            }
                            className="flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-secondary px-4 text-xs font-semibold text-muted-foreground transition-all hover:border-primary/30 hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <CheckCheck size={14} />
                            Mark all as read
                        </button>

                    </div>

                </section>


                {error && (
                    <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3 text-xs text-red-400">
                        {error} <button onClick={() => refresh()} className="ml-2 underline">Retry</button>
                    </div>
                )}

                {/* Notification list */}
                <section className="overflow-hidden rounded-2xl border border-border bg-card">

                    <div className="flex items-center justify-between border-b border-border px-5 py-4">

                        <div>

                            <p className="text-sm font-bold">
                                Recent Notifications
                            </p>

                            <p className="mt-1 text-xs text-muted-foreground">
                                Your latest CodeSync updates
                            </p>

                        </div>


                        <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[9px] font-bold text-primary">
                            {unreadCount} Unread
                        </span>

                    </div>


                    <div className="divide-y divide-border">

                        {notifications.length === 0 ? (
                            <div className="px-5 py-14 text-center">
                                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
                                    <Bell size={20} />
                                </div>

                                <p className="mt-4 text-sm font-semibold">
                                    {error ? "Inbox unavailable" : "No notifications"}
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    You&apos;re all caught up.
                                </p>
                            </div>
                        ) : (
                            notifications.map(
                                (notification) => {
                                    const {
                                        icon: Icon,
                                        iconClass,
                                        bgClass,
                                    } = getNotificationIcon(
                                        notification.type
                                    )

                                    return (
                                        <button
                                            key={
                                                notification.id
                                            }
                                            type="button"
                                            disabled={actionLoading}
                                            onClick={() => {
                                                if (
                                                    !notification.isRead
                                                ) {
                                                    markAsRead(
                                                        notification.id
                                                    )
                                                }
                                            }}
                                            className={`cs-notification flex w-full gap-4 px-5 py-5 text-left transition-all hover:bg-secondary/40 ${!notification.isRead
                                                    ? "bg-primary/[0.025]"
                                                    : ""
                                                }`}
                                        >
                                            <div
                                                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${bgClass}`}
                                            >
                                                <Icon
                                                    size={19}
                                                    className={iconClass}
                                                />
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-start justify-between gap-4">
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-sm font-bold">
                                                            {notification.title}
                                                        </p>

                                                        {!notification.isRead && (
                                                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                                                        )}
                                                    </div>

                                                    <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
                                                        <Clock3 size={11} />
                                                        {formatNotificationTime(
                                                            notification.createdAt
                                                        )}
                                                    </span>
                                                </div>

                                                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                                                    {notification.description}
                                                </p>
                                            </div>
                                        </button>
                                    )
                                }
                            )
                        )}
                    </div>


                    {totalCount > 100 && <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-xs">
                        <button disabled={offset === 0 || actionLoading} onClick={() => setOffset(Math.max(0,offset-100))} className="rounded-lg border border-border px-3 py-2 disabled:opacity-40">Previous</button>
                        <span className="text-muted-foreground">{Math.min(offset+1,totalCount)}–{Math.min(offset+100,totalCount)} of {totalCount}</span>
                        <button disabled={offset+100 >= totalCount || actionLoading} onClick={() => setOffset(offset+100)} className="rounded-lg border border-border px-3 py-2 disabled:opacity-40">Next</button>
                    </div>}
                    {/* Bottom */}
                    <div className="flex items-center justify-between border-t border-border bg-secondary/20 px-5 py-4">

                        <p className="text-[10px] text-muted-foreground">
                            Notifications are based on your preferences.
                        </p>


                        <button
                            type="button"
                            onClick={clearAll}
                            disabled={
                                actionLoading ||
                                totalCount === 0
                            }
                            className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground hover:text-red-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Trash2 size={12} />
                            Clear all
                        </button>

                    </div>

                </section>

            </div>

        </div>
    )
}


export default Notifications