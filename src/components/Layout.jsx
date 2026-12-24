import {useSiteControls} from "../lib/SiteControls"
import FeedbackForm from "./FeedbackForm"
import AdminBanners from "./AdminBanners"
import { useState } from "react"
import { MotionFeedback, usePageMotion } from "../motion/Motion"
import Sidebar from "./Sidebar"
import Topbar from "./Topbar"
import SyncMateHost from "../mentor/SyncMateHost"

function Layout({ children, activePage, setActivePage, onLogout, profile, userId }) {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

    const flags=useSiteControls()
    const paused=(activePage?.startsWith("Smart Revision")&&!flags.smart_revision)||(activePage==="Leaderboard"&&!flags.leaderboard)||(activePage==="Notifications"&&!flags.notifications)
    const pageRef = usePageMotion(activePage)
    return (
        <div className="cs-app min-h-screen w-full overflow-x-clip bg-background text-foreground">
            <Sidebar
                activePage={activePage}
                setActivePage={setActivePage}
                onLogout={onLogout}
                collapsed={sidebarCollapsed}
                setCollapsed={setSidebarCollapsed}
                mobileOpen={mobileSidebarOpen}
                setMobileOpen={setMobileSidebarOpen}
                profile={profile}
            />

            <main
                className={`min-h-screen min-w-0 overflow-x-clip pt-[72px] transition-[margin] duration-200 ${
                    sidebarCollapsed ? "md:ml-[76px]" : "md:ml-[240px]"
                }`}
            >
                <Topbar
                    profile={profile?.userId === userId ? profile : null}
                    activePage={activePage}
                    setActivePage={setActivePage}
                    sidebarCollapsed={sidebarCollapsed}
                    onMenuClick={() => setMobileSidebarOpen(true)}
                />
                {userId && <AdminBanners key={"banners:" + userId} userId={userId} visible={activePage === "Dashboard"} />}
                <div ref={pageRef}>{paused?<section className="m-5 rounded-xl border border-border bg-card p-6 space-y-3"><h2 className="font-bold">Temporarily unavailable</h2><p className="text-muted-foreground">The CodeSync team has paused this feature. Your saved data is retained.</p><button className="rounded-lg border px-4 py-2 text-primary" onClick={()=>setActivePage("Dashboard")}>Back to dashboard</button></section>:children}</div>
                {activePage === "Dashboard" && userId && flags.feedback && <FeedbackForm key={userId} />}
                {userId&&<SyncMateHost key={userId} activePage={activePage} go={setActivePage}/>}
                <MotionFeedback userId={userId} />
            </main>
        </div>
    )
}

export default Layout
