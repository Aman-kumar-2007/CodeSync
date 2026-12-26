import "../design/student.css"
import CreatorCredit from "./CreatorCredit"
import {useSiteControls} from "../lib/SiteControls"
import {canMountPage,previewActive} from "../lib/pageMaintenance"
import {ShieldCheck} from "lucide-react"
import PageMaintenance from "./PageMaintenance"
import AdminBanners from "./AdminBanners"
import { useEffect, useLayoutEffect, useState } from "react"
import { MotionFeedback, usePageMotion } from "../motion/Motion"
import Sidebar from "./Sidebar"
import Topbar from "./Topbar"
import SyncMateHost from "../mentor/SyncMateHost"

function Layout({ children, activePage, setActivePage, onLogout, profile, userId }) {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
    const [syncmateAnchor, setSyncmateAnchor] = useState(null)

    const flags=useSiteControls()
    const paused=(activePage?.startsWith("Smart Revision")&&!flags.smart_revision)||(activePage==="Leaderboard"&&!flags.leaderboard)||(activePage==="Notifications"&&!flags.notifications)
    const pageBlocked=!canMountPage(flags,activePage)
    const fallbackPage=["Dashboard","Analytics","Student Profile","Contests","Settings","Smart Sheets","Smart Learning Roadmap","SyncMate","Notifications","Leaderboard"].find(p=>p!==activePage&&canMountPage(flags,p)&&(!(p==="Leaderboard")||flags.leaderboard)&&(!(p==="Notifications")||flags.notifications)&&(!["Smart Sheets","Smart Learning Roadmap"].includes(p)||flags.smart_revision))
    const pageRef = usePageMotion(activePage)
    const syncmateEnabled = Boolean(userId && canMountPage(flags,"SyncMate"))
    const reserveLauncher = syncmateEnabled && activePage !== "SyncMate"
    const dashboardDock = reserveLauncher && activePage === "Dashboard"
    useEffect(() => { setMobileSidebarOpen(false) }, [activePage])
    useLayoutEffect(() => { window.scrollTo({top:0,left:0,behavior:"instant"}) }, [activePage])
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
                } ${dashboardDock ? "cs-dashboard-dock" : ""}`}
            >
                <Topbar
                    profile={profile?.userId === userId ? profile : null}
                    activePage={activePage}
                    setActivePage={setActivePage}
                    sidebarCollapsed={sidebarCollapsed}
                    onMenuClick={() => setMobileSidebarOpen(true)}
                    syncmateAnchorRef={reserveLauncher ? setSyncmateAnchor : null}
                />
                {previewActive(flags,activePage)&&!pageBlocked&&<div role="status" className="mx-4 mt-3 flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary sm:mx-6 md:mx-8"><ShieldCheck size={16}/> Maintenance preview — authorized testing access</div>}
                {userId && <AdminBanners key={"banners:" + userId} userId={userId} visible={activePage === "Dashboard"&&!pageBlocked} />}
                <div ref={pageRef} className={reserveLauncher && !dashboardDock ? "syncmate-clearance" : undefined}>{pageBlocked?<PageMaintenance page={activePage} onBack={fallbackPage?()=>setActivePage(fallbackPage):undefined}/>:paused?<section className="m-5 rounded-xl border border-border bg-card p-6 space-y-3"><h2 className="font-bold">Temporarily unavailable</h2><p className="text-muted-foreground">The CodeSync team has paused this feature. Your saved data is retained.</p><button className="rounded-lg border px-4 py-2 text-primary" onClick={()=>setActivePage("Dashboard")}>Back to dashboard</button></section>:null}{!paused&&children}</div>
                {activePage === "Dashboard" && !pageBlocked && (
                    <footer className="mx-4 mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-border px-3 pb-10 pt-5 text-xs text-muted-foreground sm:mx-6 md:mx-8">
                        <span>© {new Date().getFullYear()} CodeSync</span>
                        <CreatorCredit/>
                    </footer>
                )}
                {syncmateEnabled&&<SyncMateHost key={userId} activePage={activePage} go={setActivePage} compactAnchor={syncmateAnchor}/> }
                <MotionFeedback userId={userId} />
            </main>
        </div>
    )
}

export default Layout
