import { ArrowUpRight } from "lucide-react";

const creatorUrl = "https://www.linkedin.com/in/aman-kumar-2a37ba278/";

export default function CreatorCredit({ className = "", light = false }) {
    return (
        <span className={`inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-xs leading-5 ${light ? "text-slate-500" : "text-muted-foreground"} ${className}`} data-creator-credit>
            <span>Made by</span>
            <a
                href={creatorUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Aman Kumar on LinkedIn (opens in a new tab)"
                className={`inline-flex items-center gap-0.5 rounded-sm font-bold underline decoration-current/35 underline-offset-4 transition-colors hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-2 ${light ? "text-slate-700 hover:text-indigo-600 focus-visible:outline-indigo-600" : "text-foreground hover:text-primary focus-visible:outline-primary"}`}
            >
                Aman Kumar
                <ArrowUpRight size={12} aria-hidden="true" className="shrink-0"/>
            </a>
        </span>
    );
}
