import FeedbackForm from "./FeedbackForm"
import AdminBanners from "./AdminBanners"
import { useState } from "react"
import { MotionFeedback, usePageMotion } from "../motion/Motion"
import Sidebar from "./Sidebar"
import Topbar from "./Topbar"

function Layout({ children, activePage, setActivePage, onLogout, profile, userId }) {
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
    const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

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
                {activePage === "Dashboard" && userId && <AdminBanners key={userId} userId={userId} />}
                <div ref={pageRef}>{children}</div>
                {activePage === "Dashboard" && userId && <FeedbackForm key={userId} />}
                <MotionFeedback userId={userId} />
            </main>
        </div>
    )
}

export default Layout
