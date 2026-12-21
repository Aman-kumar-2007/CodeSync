import { RefreshCw, Clock3 } from "lucide-react"
import { PLATFORM_NAMES } from "../utils/platforms"

export default function PlatformImportCard({ platform, importing = false }) {
    const Icon = importing ? RefreshCw : Clock3
    return (
        <div className="min-h-[230px] min-w-0 rounded-2xl border border-border bg-card p-5" role="status">
            <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Icon size={20} className={importing ? "motion-safe:animate-spin" : ""} />
                </div>
                <h3 className="font-semibold">{PLATFORM_NAMES[platform] || platform}</h3>
            </div>
            {importing ? <div className="mt-6 space-y-4 motion-safe:animate-pulse" aria-hidden="true">
                <div className="h-8 w-20 rounded bg-muted" />
                <div className="h-3 w-3/4 rounded bg-muted" />
                <div className="h-3 w-1/2 rounded bg-muted" />
            </div> : <div className="mt-8 font-mono text-3xl text-muted-foreground">—</div>}
            <p className="mt-5 text-xs text-muted-foreground">
                {importing ? "Fetching your coding activity..." : "Waiting for first successful sync"}
            </p>
        </div>
    )
}
