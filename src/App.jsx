import { boundedRead } from "./utils/boundedRead"
import { useSiteControls } from "./lib/SiteControls"
import { canMountPage } from "./lib/pageMaintenance"
import PageMaintenance from "./components/PageMaintenance"
import { connectedPlatforms, PLATFORM_NAMES } from "./utils/platforms"
import { invalidateUserCaches } from "./utils/pageCache"
import { toast, clearFeedback } from "./feedback/store"
import { useEffect, useState, useRef } from "react"
import { AchievementProvider } from "./achievements/Achievements"
import { Routes, Route } from "react-router"

import AuthPage from "./components/AuthPage"
import ResetPassword from "./components/ResetPassword"
import ProfileSetup from "./components/ProfileSetup"
import {validAcademicStage} from "./utils/academicStages"
import Layout from "./components/Layout"
import {lazy,Suspense} from "react"
import {initialPage,indexFor,pathFor,pageFor} from "./revision/nav"
const Revision=lazy(()=>import("./revision/Revision"))
const SmartSheets=lazy(()=>import("./sheets/SmartSheets"))
const Roadmap=lazy(()=>import("./roadmap/Roadmap"))

import DashboardHeader from "./components/DashboardHeader"
import QuickStats from "./components/QuickStats"
import PlatformCards from "./components/PlatformCards"
import RatingProgress from "./components/RatingSection"
import CodingHeatmap from "./components/CodingHeatmap"

import Leaderboard from "./components/Leaderboard"
import StudentProfile from "./components/StudentProfile"
import Contests from "./components/Contests"
import Analytics from "./components/Analytics"
import Settings, {
    applyAccent,
    applyTheme
} from "./components/Settings"
import Notifications from "./components/Notifications"
import PublicStudentProfile from "./components/PublicStudentProfile"

import { supabase } from "./lib/supabase"
import { accountRole } from "../admin/src/loginRouting"

import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";

const API_BASE_URL = (import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com").replace(/\/$/, "")

applyTheme(
    localStorage.getItem("codesync-theme") || "light"
)

applyAccent(
    localStorage.getItem("codesync-accent") || "purple"
)


function App() {
    const flags=useSiteControls()
    const available=page=>canMountPage(flags,page)
    const [currentPage, setCurrentPage] = useState(() =>
        new URLSearchParams(window.location.search).get("reset-password") === "true"
            ? "reset-password"
            : "checking"
    )
    const [recoveryUserId, setRecoveryUserId] = useState(null)
    const recoveryRef = useRef(null)
    const activeUserRef = useRef(null)
    const authAttemptRef = useRef(0)
    const authResolutionRef=useRef(null)
    const [setupProfile,setSetupProfile]=useState({})
    const [activePage, changePage] = useState(() => initialPage(window.location.pathname))
    const section=indexFor(activePage)
    const setActivePage = (page) => {
        const i=indexFor(page)
        if(i>=0 || ["Smart Learning Roadmap","SyncMate","Smart Sheets","Settings"].includes(page) || ["Smart Learning Roadmap","SyncMate","Smart Sheets","Settings"].includes(initialPage(window.location.pathname)) || indexFor(initialPage(window.location.pathname))>=0){
            const url=page==="Settings"?"/settings":page==="Smart Sheets"?"/sheets":page==="SyncMate"?"/mentor":page==="Smart Learning Roadmap"?"/roadmap":i>=0?pathFor(i):"/"
            if(url!==window.location.pathname)window.history.pushState({page},"",url)
        }
        changePage(page)
    }
    useEffect(()=>{
        const back=()=>changePage(window.history.state?.page==="AI Mentor"?"SyncMate":window.history.state?.page||initialPage(window.location.pathname))
        window.addEventListener("popstate",back)
        return ()=>window.removeEventListener("popstate",back)
    },[])

    const [profile, setProfile] = useState(null)
    const [profileLoading, setProfileLoading] = useState(true)
    const [profileRefresh, setProfileRefresh] = useState(0)
    const [importRunning, setImportRunning] = useState(false)

    // Keep visited pages mounted so their API state is not lost on navigation.
    const [visitedPages, setVisitedPages] = useState(
        () => new Set(["Dashboard"])
    )

    // Shared dashboard data cache
    const [platformRevision, setPlatformRevision] = useState(0)
    const [analytics, setAnalytics] = useState(null)
    const [analyticsLoading, setAnalyticsLoading] = useState(true)
    const [analyticsError, setAnalyticsError] = useState("")

    const [activityData, setActivityData] = useState([])
    const [activityLoading, setActivityLoading] = useState(true)

    /* ========================================================= */
    /* CACHE KEY                                                 */
    /* ========================================================= */

    const getProfileCacheKey = (userId) => {
        return `codesync_profile_${userId}`
    }

    /* ========================================================= */
    /* LOAD INSTANT PROFILE                                      */
    /* ========================================================= */

    const loadInstantProfile = async (user) => {
        if (!user?.id) return null

        const cacheKey = getProfileCacheKey(user.id)

        /* ----------------------------------------------------- */
        /* 1. LOCAL STORAGE CACHE                               */
        /* ----------------------------------------------------- */

        try {
            const cachedProfile =
                localStorage.getItem(cacheKey)

            if (cachedProfile) {
                const parsedProfile =
                    JSON.parse(cachedProfile)

                if (parsedProfile) {
                    // Cache may contain either the full dashboard profile or
                    // only the small identity profile. Never replace the
                    // current dashboard data with the smaller cached object.
                    setProfile((previous) => ({
                        ...(previous || {}),
                        ...parsedProfile,

                        // Identity always comes from student_profiles
                        name: previous?.name || null,
                        avatar: previous?.avatar || null,

                        platforms:
                            parsedProfile.platforms ??
                            previous?.platforms,

                        activity:
                            parsedProfile.activity ??
                            previous?.activity,
                        topics:
                            parsedProfile.topics ??
                            previous?.topics,
                        solved:
                            parsedProfile.solved ??
                            previous?.solved,
                        currentStreak:
                            parsedProfile.currentStreak ??
                            previous?.currentStreak,
                        maxStreak:
                            parsedProfile.maxStreak ??
                            previous?.maxStreak,
                        rank:
                            parsedProfile.rank ??
                            previous?.rank,
                        score:
                            parsedProfile.score ??
                            previous?.score,
                    }))
                }
            }
        } catch (error) {
            console.warn(
                "Profile cache read failed:",
                error
            )
        }

        /* ----------------------------------------------------- */
        /* 3. SMALL DIRECT PROFILE QUERY                        */
        /* ----------------------------------------------------- */

        try {
            const {
                data: studentProfile,
                error,
            } = await supabase
                .from("student_profiles")
                .select(
                    "full_name, branch, profile_image"
                )
                .eq("user_id", user.id)
                .maybeSingle()

            if (error) {
                console.warn(
                    "Instant profile query failed:",
                    error.message
                )

                return
            }

            if (!studentProfile) {
                return
            }

            const identityProfile = {
                userId: user.id,
                name: studentProfile.full_name || "Student",
                avatar: studentProfile.profile_image || null,
                branch: studentProfile.branch || null,
            }

            if (activeUserRef.current !== user.id) return
            setProfile((previous) => ({
                ...(previous || {}),
                ...identityProfile,
            }))

            /*
             * IMPORTANT: update only identity fields in the cache.
             * Do not replace a full dashboard cache with this small object.
             */
            try {
                const existingCached =
                    JSON.parse(
                        localStorage.getItem(cacheKey) ||
                        "null"
                    ) || {}

                localStorage.setItem(
                    cacheKey,
                    JSON.stringify({
                        ...existingCached,
                        ...identityProfile,
                    })
                )
            } catch (error) {
                console.warn(
                    "Profile cache write failed:",
                    error
                )
            }
        } catch (error) {
            console.warn(
                "Instant profile loading failed:",
                error
            )
        }
    }

    /* ========================================================= */
    /* AUTHENTICATED USER                                       */
    /* ========================================================= */

    const handleAuthenticatedUser = async (session) => {
        if (!session?.user) {clearUserState();return}
        const uid=session.user.id
        // Supabase emits SIGNED_IN again on tab focus and USER_UPDATED for password
        // changes. Do not restart onboarding, discard its draft, or reload the dashboard.
        if(authResolutionRef.current?.uid===uid)return
        const attempt=++authAttemptRef.current
        authResolutionRef.current={uid}
        if(activeUserRef.current!==uid){
            activeUserRef.current=null
            setCurrentPage("checking")
            setProfile(null)
            setAnalytics(null)
            setActivityData([])
            setProfileLoading(true)
            setAnalyticsLoading(true)
            setActivityLoading(true)
        }
        try {
            const role=await accountRole(supabase)
            if(attempt!==authAttemptRef.current||recoveryRef.current)return
            if(role!=="student")throw Error("Unauthorized")
            const current=await supabase.auth.getSession()
            if(attempt!==authAttemptRef.current)return
            if(current.error)throw Error("Session unavailable")
            if(current.data.session?.user.id!==uid){authResolutionRef.current=null;return}
            activeUserRef.current=uid
            const [account,academic]=await Promise.all([
                supabase.from("users").select("profile_setup_completed").eq("id",uid).single(),
                supabase.from("student_profiles").select("full_name,college,degree,branch,academic_year,graduation_year,bio").eq("user_id",uid).maybeSingle()
            ])
            if(attempt!==authAttemptRef.current||activeUserRef.current!==uid||recoveryRef.current)return
            if(account.error||!account.data||academic.error)throw Error("Profile unavailable")
            const p=academic.data
            setSetupProfile(p?{name:p.full_name,college:p.college,degree:p.degree,branch:p.branch,academicYear:p.academic_year,graduationYear:p.graduation_year,bio:p.bio}:{})
            if(!account.data.profile_setup_completed)setCurrentPage("setup")
            else if(!validAcademicStage(p?.academic_year))setCurrentPage("academic-setup")
            else {loadInstantProfile(session.user);setCurrentPage("app")}
        }catch{
            if(attempt===authAttemptRef.current&&!recoveryRef.current){authResolutionRef.current=null;setCurrentPage("auth-error")}
        }
    }

    /* ========================================================= */
    /* FETCH FULL DASHBOARD PROFILE                              */
    /* ========================================================= */

    useEffect(() => {
        if (currentPage !== "app") {
            return
        }

        const uid=activeUserRef.current
        let canceled=false
        const valid=()=>!canceled && uid && activeUserRef.current===uid
        const fetchProfile = async () => {
            if(!valid())return
            const cacheKey = getProfileCacheKey(uid)

            // Show cached dashboard data immediately on return/reload.
            if (profileRefresh === 0 && cacheKey && !cacheKey.endsWith("undefined")) {
                try {
                    const cached = JSON.parse(
                        localStorage.getItem(cacheKey) || "null"
                    )

                    if (cached?.platforms) {
                        setProfile((previous) => ({
                            ...(previous || {}),
                            ...cached,
                        }))
                        setProfileLoading(false)
                    } else {
                        setProfileLoading(true)
                    }
                } catch {
                    setProfileLoading(true)
                }
            } else if (profileRefresh === 0) {
                setProfileLoading(true)
            }

            try {
                const {
                    data: {
                        session,
                    },
                } = await supabase.auth.getSession()

                if (!valid() || session?.user?.id!==uid || !session?.access_token) {
                    return
                }

                const response = await boundedRead(
                    `${API_BASE_URL}/api/profile/me`,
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
                        "Failed to load dashboard profile."
                    )
                }

                if (!result.data?.profile || typeof result.data.platforms !== "object" || result.data.platforms === null) throw new Error("Invalid profile response")
                const data = result.data

                const ranking =
                    data.ranking || {}

                const streak =
                    data.streak || {}

                const normalizedProfile = {
                    ...(data.profile || {}),

                    rank:
                        ranking.rank ?? null,

                    score:
                        ranking.score ?? 0,

                    solved:
                        ranking.solved ?? 0,

                    currentStreak:
                        streak.current ?? 0,

                    maxStreak:
                        streak.max ?? 0,

                    platforms:
                        data.platforms || {},

                    topics:
                        data.topics || [],

                    contests:
                        data.contests || 0,

                    activity:
                        data.activity || [],
                }

                /* ------------------------------------------------ */
                /* UPDATE PROFILE                                   */
                /* ------------------------------------------------ */

                if (!valid()) return
                window.dispatchEvent(new Event("codesync:recheck-badges"))
                setProfile((previous) => ({
                    ...normalizedProfile,

                    // Keep the identity data loaded directly from student_profiles
                    name:
                        previous?.name ||
                        normalizedProfile.name ||
                        "Student",

                    avatar:
                        previous?.avatar ||
                        normalizedProfile.avatar ||
                        null,

                    branch:
                        previous?.branch ||
                        normalizedProfile.branch ||
                        null,
                }))

                /* ------------------------------------------------ */
                /* UPDATE CACHE                                     */
                /* ------------------------------------------------ */

                if (session.user?.id) {
                    try {
                        localStorage.setItem(
                            getProfileCacheKey(
                                session.user.id
                            ),
                            JSON.stringify(
                                normalizedProfile
                            )
                        )
                    } catch (error) {
                        console.warn(
                            "Profile cache update failed:",
                            error
                        )
                    }
                }
            } catch (error) {
                console.error(
                    "Dashboard profile error:",
                    error
                )
            } finally {
                if(valid())setProfileLoading(false)
            }
        }

        fetchProfile()
        return ()=>{canceled=true}
    }, [currentPage, profileRefresh])

    useEffect(() => {
        setVisitedPages((previous) => {
            if (previous.has(activePage)) return previous

            const next = new Set(previous)
            next.add(activePage)
            return next
        })
    }, [activePage])

    const syncUserId = profile?.userId
    const connected = connectedPlatforms(profile?.platforms)
    const missingPlatforms = Object.entries(connected).filter(([, item]) => item.statsReady === false).map(([key]) => key)
    const hasMissing = missingPlatforms.length > 0
    let importMarker = 0
    try { importMarker = Number(sessionStorage.getItem(`codesync_initial_import_${syncUserId || activeUserRef.current}`)) || 0 } catch {}
    const shouldPollImport = !!syncUserId && !!profile?.platforms &&
        (hasMissing || importRunning || (importMarker > 0 && Date.now() - importMarker < 120000))

    useEffect(() => {
        if (currentPage !== "app" || !shouldPollImport) return
        const userId = syncUserId
        let canceled = false, timer, sawRunning = false, idleChecks = 0
        const start = Date.now()
        let signature = Object.entries(connected).map(([key, item]) => key + ":" + (item.statsReady !== false)).sort().join(",")
        const controller = new AbortController()
        const refresh = () => {
            if (canceled || activeUserRef.current !== userId) return
            invalidateUserCaches(userId)
            setAnalytics(null)
            setAnalyticsLoading(true)
            setAnalyticsError("")
            setActivityData([])
            setActivityLoading(true)
            setProfileRefresh(v => v + 1)
            setPlatformRevision(v => v + 1)
        }
        const finish = () => {
            if (canceled) return
            try { sessionStorage.removeItem(`codesync_initial_import_${userId}`) } catch {}
            setImportRunning(false)
            if (sawRunning || importMarker) refresh()
        }
        const poll = async () => {
            if (canceled || activeUserRef.current !== userId) return
            try {
                const { data: { session } } = await supabase.auth.getSession()
                if (canceled || session?.user?.id !== userId) return
                const response = await fetch(`${API_BASE_URL}/api/platform-sync/readiness`, {
                    headers: { Authorization: `Bearer ${session.access_token}` },
                    cache: "no-store",
                    signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
                })
                const result = await response.json()
                if (canceled || activeUserRef.current !== userId) return
                if (!response.ok || !result.success) throw new Error("Status unavailable")
                const next = result.platforms.map(item => item.platform + ":" + item.ready).sort().join(",")
                if (next !== signature) { signature = next; refresh() }
                if (result.running) { sawRunning = true; idleChecks = 0; setImportRunning(true) }
                else {
                    idleChecks++
                    // The setup POST and readiness GET can arrive in either order.
                    if (sawRunning || result.platforms.every(item => item.ready) || !importMarker || idleChecks >= 3) {
                        finish()
                        return
                    }
                    setImportRunning(true)
                }
            } catch {
                if (canceled) return
            }
            if (Date.now() - start >= 120000) { finish(); return }
            timer = setTimeout(poll, 4000)
        }
        if (importMarker) setImportRunning(true)
        poll()
        return () => { canceled = true; clearTimeout(timer); controller.abort() }
    }, [currentPage, syncUserId, shouldPollImport])

    /* ========================================================= */
    /* SHARED ANALYTICS + ACTIVITY                              */
    /* ========================================================= */
    useEffect(() => {
        if (currentPage !== "app") return

        let cancelled = false
        const loadAnalytics = async () => {
            if (analytics) return

            const uid = activeUserRef.current
            const valid = () => !cancelled && uid && activeUserRef.current === uid
            try {
                const { data: { session } } = await supabase.auth.getSession()
                if (!valid() || session?.user?.id !== uid || !session?.access_token) return

                const analyticsCacheKey =
                    `codesync_analytics_${session.user.id}`

                try {
                    const cached = JSON.parse(
                        localStorage.getItem(analyticsCacheKey) || "null"
                    )

                    if (cached) {
                        setAnalytics(cached)
                        setAnalyticsLoading(false)
                    }
                } catch { }

                const response = await boundedRead(
                    `${API_BASE_URL}/api/analytics`,
                    {
                        headers: {
                            Authorization: `Bearer ${session.access_token}`,
                        },
                    }
                )

                const result = await response.json()

                if (!response.ok || !result.success || !(result.data && typeof result.data === "object" && !Array.isArray(result.data))) {
                    throw new Error(
                        result.message || "Failed to load analytics."
                    )
                }

                if (!valid()) return
                setAnalytics(result.data)
                try { localStorage.setItem(
                    analyticsCacheKey,
                    JSON.stringify(result.data)
                ) } catch { /* Storage failure must not invalidate a successful request. */ }
            } catch (error) {
                console.error("Analytics cache fetch error:", error)
                if (valid()) setAnalyticsError(error.message)
            } finally {
                if (valid()) setAnalyticsLoading(false)
            }
        }

        const loadActivity = async () => {
            if (activityData.length > 0) return

            const uid = activeUserRef.current
            const valid = () => !cancelled && uid && activeUserRef.current === uid
            try {
                const { data: { session } } = await supabase.auth.getSession()
                if (!valid() || session?.user?.id !== uid || !session?.access_token) return

                const activityCacheKey =
                    `codesync_activity_${session.user.id}`

                try {
                    const cached = JSON.parse(
                        localStorage.getItem(activityCacheKey) || "null"
                    )

                    if (Array.isArray(cached)) {
                        setActivityData(cached)
                        setActivityLoading(false)
                    }
                } catch { }

                const response = await boundedRead(
                    `${API_BASE_URL}/api/verification/activity`,
                    {
                        headers: {
                            Authorization: `Bearer ${session.access_token}`,
                        },
                    }
                )

                const result = await response.json()

                if (!response.ok || !result.success || !(Array.isArray(result.data))) {
                    throw new Error(
                        result.message || "Failed to load activity."
                    )
                }

                if (!valid()) return
                const nextActivity = result.data
                setActivityData(nextActivity)
                try { localStorage.setItem(
                    activityCacheKey,
                    JSON.stringify(nextActivity)
                ) } catch { /* Storage failure must not invalidate a successful request. */ }
            } catch (error) {
                console.error("Activity cache fetch error:", error)
            } finally {
                if (valid()) setActivityLoading(false)
            }
        }

        loadAnalytics()
        loadActivity()
        return () => { cancelled = true }
    }, [currentPage, platformRevision])

    function onIdentityChanged(identity) {
        if (identity.userId !== activeUserRef.current) return
        setProfile(previous => previous ? { ...previous, ...identity } : previous)
        setPlatformRevision(v=>v+1)
        try {
            const key = getProfileCacheKey(identity.userId)
            const cached = JSON.parse(localStorage.getItem(key) || "null")
            if (cached?.userId === identity.userId) {
                localStorage.setItem(key, JSON.stringify({ ...cached, ...identity }))
            }
        } catch {}
    }

    function onPlatformsChanged(nextProfile) {
        if (nextProfile.userId !== activeUserRef.current) return
        window.dispatchEvent(new Event("codesync:recheck-badges"))
        setProfile(previous => ({ ...previous, ...nextProfile }))
        try {
            localStorage.setItem(getProfileCacheKey(nextProfile.userId), JSON.stringify(nextProfile))
            localStorage.removeItem(`codesync_analytics_${nextProfile.userId}`)
            localStorage.removeItem(`codesync_activity_${nextProfile.userId}`)
        } catch {}
        setAnalytics(null)
        setAnalyticsError("")
        setAnalyticsLoading(true)
        setActivityData(nextProfile.activity || [])
        setActivityLoading(false)
        setPlatformRevision(v => v + 1)
    }

    /* ========================================================= */
    /* AUTH INITIALIZATION                                      */
    /* ========================================================= */

    const clearUserState = () => {
        authAttemptRef.current++
        authResolutionRef.current=null
        setSetupProfile({})
        clearFeedback()
        const userId = activeUserRef.current
        activeUserRef.current = null
        recoveryRef.current = null
        setRecoveryUserId(null)
        if (userId) invalidateUserCaches(userId)
        setCurrentPage("login")
        setActivePage("Dashboard")
        setVisitedPages(new Set(["Dashboard"]))
        setProfile(null)
        setImportRunning(false)
        setProfileRefresh(0)
        setAnalytics(null)
        setActivityData([])
        setAnalyticsError("")
        setAnalyticsLoading(true)
        setActivityLoading(true)
        setProfileLoading(false)
    }

    useEffect(() => {
        let disposed = false
        let pending = null
        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
                if (session?.user?.id && activeUserRef.current && session.user.id !== activeUserRef.current) {
                    authAttemptRef.current++
                    activeUserRef.current=null
                    document.documentElement.style.visibility="hidden"
                    window.location.reload()
                    return
                }
                if (event === "SIGNED_OUT") {
                    clearTimeout(pending)
                    clearUserState()
                    return
                }
                if (event === "PASSWORD_RECOVERY" && session?.user?.id) {
                    clearTimeout(pending)
                    authAttemptRef.current++
                    authResolutionRef.current=null
                    recoveryRef.current = session.user.id
                    activeUserRef.current = session.user.id
                    setRecoveryUserId(session.user.id)
                    setCurrentPage("reset-password")
                    setProfileLoading(false)
                    return
                }
                if (recoveryRef.current || new URLSearchParams(window.location.search).get("reset-password") === "true") {
                    setCurrentPage("reset-password")
                    setProfileLoading(false)
                    return
                }
                if (["INITIAL_SESSION", "SIGNED_IN", "USER_UPDATED"].includes(event)) {
                    clearTimeout(pending)
                    if (session) {
                        pending = setTimeout(() => {
                            if (!disposed && !recoveryRef.current) handleAuthenticatedUser(session)
                        }, 0)
                    } else {
                        clearUserState()
                    }
                }
            }
        )
        return () => {
            disposed = true
            authAttemptRef.current++
            authResolutionRef.current=null
            clearTimeout(pending)
            subscription.unsubscribe()
        }
    }, [])

    /* ========================================================= */
    /* LOGIN                                                     */
    /* ========================================================= */

    /* ========================================================= */
    /* PROFILE SETUP                                             */
    /* ========================================================= */

    const handleSetupComplete = () => {
        authResolutionRef.current={uid:activeUserRef.current}
        invalidateUserCaches(activeUserRef.current)
        setProfileLoading(true)
        setProfileRefresh(v => v + 1)
        setCurrentPage("app")
    }

    /* ========================================================= */
    /* LOGOUT                                                    */
    /* ========================================================= */

    const handleLogout = async () => {
        try {
            const { error } = await supabase.auth.signOut({ scope: "local" })
            if (error) throw error
            clearUserState()
            window.location.replace("/login")
        } catch (error) {
            console.error("Logout error:", error)
            toast.error("Unable to sign out. Please try again.")
        }
    }

    /* ========================================================= */
    /* AUTH PAGES                                                */
    /* ========================================================= */

    if (currentPage === "reset-password") {
        const returnToLogin = async () => {
            try {
                const { error } = await supabase.auth.signOut({ scope: "local" })
                if (error) throw error
                window.history.replaceState({}, document.title, window.location.pathname)
                clearUserState()
            } catch (error) {
                console.warn("Could not clear recovery session:", error)
                toast.error("Unable to sign out. Please try again.")
            }
        }

        return (
            <ResetPassword
                recoveryUserId={recoveryUserId}
                onBackToLogin={returnToLogin}
                onPasswordUpdated={returnToLogin}
            />
        )
    }

    if(currentPage==="checking"||currentPage==="auth-error"){
        return <main className="min-h-screen grid place-items-center text-center p-6 bg-background"><div className="flex flex-col items-center gap-4"><img src="/codesync-logo.png" className="w-12 h-12" alt="CodeSync"/><p role="status">{currentPage==="checking"?"Verifying your account…":"Unable to verify your account or profile. Please retry."}</p>{currentPage==="auth-error"&&<div className="flex gap-3"><button className="border border-border rounded-lg px-4 py-2" onClick={()=>location.reload()}>Retry</button><button className="border border-border rounded-lg px-4 py-2" onClick={handleLogout}>Sign out</button></div>}</div></main>
    }

    if (currentPage === "login") {
        return (
            <AuthPage />
        )
    }

    if (currentPage === "setup" || currentPage === "academic-setup") {
        return (
            <ProfileSetup key={activeUserRef.current} academicOnly={currentPage==="academic-setup"} initialProfile={setupProfile} onLogout={handleLogout}
                onComplete={
                    handleSetupComplete
                }
            />
        )
    }

    /* ========================================================= */
    /* DASHBOARD LOADING                                         */
    /* ========================================================= */

    function DashboardLoading() {
        return (
            <div className="min-h-screen bg-background animate-pulse">
                <div className="space-y-8 p-8">
                    {importMarker > 0 && Date.now() - importMarker < 120000 &&
                        <p role="status" className="text-sm font-medium text-muted-foreground">Setting up your dashboard...</p>}

                    {/* Profile Header */}

                    <div className="h-[185px] rounded-2xl border border-border bg-card p-8">

                        <div className="h-8 w-72 rounded bg-muted" />

                        <div className="mt-3 h-5 w-48 rounded bg-muted" />

                        <div className="mt-10 flex gap-4">
                            <div className="h-4 w-16 rounded bg-muted" />
                            <div className="h-4 w-24 rounded bg-muted" />
                            <div className="h-4 w-20 rounded bg-muted" />
                        </div>

                    </div>

                    {/* Quick Stats */}

                    <div className="flex flex-wrap gap-3">

                        {[1, 2, 3, 4].map(
                            (item) => (
                                <div
                                    key={item}
                                    className="h-[44px] w-[220px] rounded-full border border-border bg-card"
                                />
                            )
                        )}

                    </div>

                    {/* Platform Cards */}

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">

                        {[1, 2, 3].map(
                            (item) => (
                                <div
                                    key={item}
                                    className="h-[230px] rounded-2xl border border-border bg-card p-6"
                                >

                                    <div className="flex items-center justify-between">

                                        <div className="flex items-center gap-3">

                                            <div className="h-11 w-11 rounded-xl bg-muted" />

                                            <div className="h-5 w-28 rounded bg-muted" />

                                        </div>

                                        <div className="h-4 w-24 rounded bg-muted" />

                                    </div>

                                    <div className="mt-8 flex justify-between">

                                        <div>

                                            <div className="h-10 w-20 rounded bg-muted" />

                                            <div className="mt-3 h-3 w-28 rounded bg-muted" />

                                        </div>

                                        <div className="w-[140px] space-y-3">

                                            <div className="h-2 rounded bg-muted" />

                                            <div className="h-2 rounded bg-muted" />

                                            <div className="h-2 rounded bg-muted" />

                                        </div>

                                    </div>

                                </div>
                            )
                        )}

                    </div>

                    {/* Rating Progress */}

                    <div>

                        <div className="h-6 w-48 rounded bg-muted" />

                        <div className="mt-3 h-4 w-72 rounded bg-muted" />

                        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">

                            {[1, 2].map(
                                (item) => (
                                    <div
                                        key={item}
                                        className="h-[330px] rounded-2xl border border-border bg-card p-6"
                                    >

                                        <div className="flex items-center justify-between">

                                            <div className="flex items-center gap-3">

                                                <div className="h-11 w-11 rounded-xl bg-muted" />

                                                <div>

                                                    <div className="h-5 w-24 rounded bg-muted" />

                                                    <div className="mt-2 h-3 w-20 rounded bg-muted" />

                                                </div>

                                            </div>

                                            <div className="h-8 w-20 rounded bg-muted" />

                                        </div>

                                        <div className="mt-8 h-[210px] rounded-xl bg-muted/40" />

                                    </div>
                                )
                            )}

                        </div>

                    </div>

                </div>
            </div>
        )
    }

    /* ========================================================= */
    /* APP                                                       */
    /* ========================================================= */

    return (
        <Routes>
            <Route
                path="/privacy-policy"
                element={<PrivacyPolicy />}
            />

            <Route
                path="/terms"
                element={<TermsOfService />}
            />

            {/* ================================================= */}
            {/* PUBLIC STUDENT PROFILE                            */}
            {/* ================================================= */}

            <Route
                path="/student/:username"
                element={
                    <PageMaintenance page="Public profile" onBack={()=>location.assign("/")}><PublicStudentProfile /></PageMaintenance>
                }
            />

            {/* ================================================= */}
            {/* MAIN CODESYNC APP                                 */}
            {/* ================================================= */}

            <Route
                path="*"
                element={
                    <AchievementProvider key={activeUserRef.current} uid={activeUserRef.current} activePage={activePage} profile={profile}>
                    <Layout
                        userId={activeUserRef.current}
                        activePage={
                            activePage
                        }
                        setActivePage={
                            setActivePage
                        }
                        profile={profile}
                        onLogout={
                            handleLogout
                        }
                    >

                        {/* ========================= */}
                        {/* DASHBOARD                 */}
                        {/* ========================= */}

                        {activePage === "Dashboard" && available("Dashboard") && (
                            <>
                                {profileLoading ? (
                                    <DashboardLoading />
                                ) : (
                                    <>
                                        <DashboardHeader
                                            profile={profile}
                                            setActivePage={setActivePage}
                                        />

                                        {(importRunning || hasMissing) && (
                                            <div role="status" className="mx-4 my-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-sm sm:mx-6 md:mx-8">
                                                <div className="font-semibold text-foreground">{importRunning ? "Importing your coding activity..." : "Some platform data is not synced yet"}</div>
                                                <p className="mt-1 text-xs text-muted-foreground">
                                                    {missingPlatforms.length > 0 ? missingPlatforms.map(key => PLATFORM_NAMES[key]).join(", ") + (importRunning ? " — waiting for data." : " — use Sync to try again.") : "Finishing your dashboard and activity history."}
                                                </p>
                                            </div>
                                        )}
                                        <QuickStats
                                            profile={profile}
                                            importing={importRunning}
                                        />

                                        <PlatformCards
                                            profile={profile}
                                            onConnect={() => setActivePage("Student Profile")}
                                            importing={importRunning}
                                        />

                                        <RatingProgress
                                            analytics={analytics}
                                            platforms={profile?.platforms || {}}
                                            loading={analyticsLoading || importRunning}
                                            error={analyticsError}
                                        />

                                        <CodingHeatmap
                                            activityData={activityData}
                                            connectedAccounts={profile?.platforms || {}}
                                            loading={activityLoading || importRunning}
                                        />
                                    </>
                                )}
                            </>
                        )}

                        {/* ========================= */}
                        {/* LEADERBOARD               */}
                        {/* ========================= */}

                        {visitedPages.has("Leaderboard") && available("Leaderboard") && (
                            <div
                                className={activePage === "Leaderboard" ? "" : "hidden"}
                                aria-hidden={activePage !== "Leaderboard"}
                            >
                                <Leaderboard key={JSON.stringify([platformRevision, profile?.username, profile?.name])} />
                            </div>
                        )}

                        {/* ========================= */}
                        {/* STUDENT PROFILE           */}
                        {/* ========================= */}

                        {visitedPages.has("Student Profile") && available("Student Profile") && (
                            <div
                                className={activePage === "Student Profile" ? "" : "hidden"}
                                aria-hidden={activePage !== "Student Profile"}
                            >
                                <StudentProfile onPlatformsChanged={onPlatformsChanged} onIdentityChanged={onIdentityChanged} liveProfile={profile} />
                            </div>
                        )}

                        {/* ========================= */}
                        {/* CONTESTS                  */}
                        {/* ========================= */}

                        {visitedPages.has("Contests") && available("Contests") && (
                            <div
                                className={activePage === "Contests" ? "" : "hidden"}
                                aria-hidden={activePage !== "Contests"}
                            >
                                <Contests key={platformRevision} connectedAccounts={profile?.platforms ?? null} />
                            </div>
                        )}

                        {/* ========================= */}
                        {/* ANALYTICS                 */}
                        {/* ========================= */}

                        {visitedPages.has("Analytics") && available("Analytics") && (
                            <div
                                className={activePage === "Analytics" ? "" : "hidden"}
                                aria-hidden={activePage !== "Analytics"}
                            >
                                <Analytics key={platformRevision} importing={importRunning} />
                            </div>
                        )}

                        {/* ========================= */}
                        {/* SETTINGS                  */}
                        {/* ========================= */}

                        {activePage==="Smart Sheets" && available("Smart Sheets") && <Suspense fallback={<div className="p-6 text-primary">Loading Smart Sheets…</div>}><SmartSheets key={activeUserRef.current} go={setActivePage}/></Suspense>}
                        {activePage==="Smart Learning Roadmap" && available("Smart Learning Roadmap") && <Suspense fallback={<div className="p-6 text-primary">Loading Smart Learning Roadmap…</div>}><Roadmap key={activeUserRef.current} go={setActivePage}/></Suspense>}
                        {section>=0 && available(activePage) && (
                            <Suspense fallback={<div className="p-6 text-primary">Loading Smart Revision…</div>}>
                              <Revision key={activeUserRef.current} userId={activeUserRef.current} section={section} go={i=>setActivePage(pageFor(i))}/>
                            </Suspense>
                        )}

                        {visitedPages.has("Settings") && available("Settings") && (
                            <div
                                className={activePage === "Settings" ? "" : "hidden"}
                                aria-hidden={activePage !== "Settings"}
                            >
                                <Settings
                                    active={activePage === "Settings"}
                                    profile={profile}
                                    onViewProfile={() =>
                                        setActivePage("Student Profile")
                                    }
                                    onLogout={handleLogout}
                                />
                            </div>
                        )}

                        {/* ========================= */}
                        {/* NOTIFICATIONS             */}
                        {/* ========================= */}

                        {visitedPages.has("Notifications") && available("Notifications") && (
                            <div
                                className={activePage === "Notifications" ? "" : "hidden"}
                                aria-hidden={activePage !== "Notifications"}
                            >
                                <Notifications active={activePage === "Notifications"} />
                            </div>
                        )}

                    </Layout>
                    </AchievementProvider>
                }
            />

        </Routes>
    )
}

export default App