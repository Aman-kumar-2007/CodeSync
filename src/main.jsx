import FeedbackHost from "./feedback/FeedbackHost"
import { StrictMode, useEffect, useState } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import "./index.css"
import "./motion/motion.css"
import App from "./App.jsx"
import AuthPage from "./components/AuthPage.jsx"
import {SiteControlsProvider} from "./lib/SiteControls"
import { supabase, STUDENT_STORAGE_KEY } from "./lib/supabase"
import { getAdminClient } from "../admin/src/adminClient"
import { finishAdminOAuth, OAUTH_CALLBACK_PATH } from "../admin/src/adminOAuth"
import { ADMIN_STORAGE_KEY } from "../admin/src/adminSession"
import { accountRole, restoredRole, clearStaged, moveStudent, installHistoryGuard, LOGIN_INTENT, LOGIN_NOTICE, messages, roleNotice, sendToLogin } from "../admin/src/loginRouting"

import { callbackKind, readSession, isDeadSession } from "../admin/src/authRecovery"

const savedTheme=localStorage.getItem("codesync-theme")||"light"
document.documentElement.dataset.theme=savedTheme==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):savedTheme
installHistoryGuard()
const initialUrl=new URL(location.href)
if(initialUrl.pathname==="/login"&&initialUrl.searchParams.has("reason")){
    const reason=initialUrl.searchParams.get("reason")
    if(messages[reason])sessionStorage.setItem(LOGIN_NOTICE,reason)
    initialUrl.searchParams.delete("reason")
    history.replaceState(history.state,"",initialUrl.pathname+initialUrl.search)
}

// Only check the authenticated identity; never trust the login tab or query string.
let bootPromise
let bootStudentUid=undefined
const legal=()=>["/privacy-policy","/terms"].includes(location.pathname)
const recovery=()=>new URLSearchParams(location.search).get("reset-password")==="true"
function boot(){
    if(bootPromise)return bootPromise
    bootPromise=(async()=>{
        const callback = callbackKind(location.href,sessionStorage.getItem(LOGIN_INTENT))
        if(callback==="orphan"){
            // A replayed or orphaned code is never exchanged. Preserve existing
            // valid sessions and remove the code from browser history.
            sessionStorage.setItem(LOGIN_NOTICE,"oauth")
            if(location.pathname!=="/"){location.replace("/");return "moving"}
            history.replaceState(null,"","/")
        }
        if(callback==="managed"){
            const admin=getAdminClient()
            const intent=sessionStorage.getItem(LOGIN_INTENT)
            const expected=intent==="admin-google"?"admin":"student"
            try{
                if(!["admin-google","student-google"].includes(intent)){
                    // A revisited callback must not exchange a code or revoke a valid session.
                    location.replace("/");return "moving"
                }
                if(!await finishAdminOAuth(admin.auth,location.href,path=>history.replaceState(null,"",path),OAUTH_CALLBACK_PATH))throw Error("Missing callback")
                const role=await accountRole(admin)
                const rejected=roleNotice(role,expected)
                if(rejected){await clearStaged(admin);sendToLogin(rejected,expected==="admin");return "moving"}
                if(role==="student")await moveStudent(admin,supabase,sessionStorage,localStorage,STUDENT_STORAGE_KEY)
                else sessionStorage.removeItem(LOGIN_INTENT)
                location.replace(role==="admin"?"/admin":"/")
            }catch{await clearStaged(admin).catch(()=>{});sendToLogin("oauth",expected==="admin")}
            return "moving"
        }
        if(legal()||recovery())return "student"
        const adminMode=location.pathname==="/login"&&new URLSearchParams(location.search).get("mode")==="admin"
        // On browser Back/Forward, an existing valid staff session wins in this tab.
        if(sessionStorage.getItem(ADMIN_STORAGE_KEY)){
            const admin=getAdminClient()
            const {session,recovered}=await readSession(admin.auth,sessionStorage,ADMIN_STORAGE_KEY)
            if(recovered){await clearStaged(admin).catch(()=>{});sessionStorage.setItem(LOGIN_NOTICE,"expired")}
            if(session){
                const intent=sessionStorage.getItem(LOGIN_INTENT)
                const role=await restoredRole(admin,session.user?.id)
                if(role==="admin"&&!intent){location.replace("/admin");return "moving"}
                // Do not resume a partially completed password attempt.
                await clearStaged(admin)
                if(role==="disabled"||role==="invalid")sessionStorage.setItem(LOGIN_NOTICE,roleNotice(role,"admin"))
            }
        }
        const {session,recovered}=await readSession(supabase.auth,localStorage,STUDENT_STORAGE_KEY)
        if(recovered)sessionStorage.setItem(LOGIN_NOTICE,"expired")
        if(session){
            const role=await restoredRole(supabase,session.user?.id)
            if(role==="student"){
                if(callback==="orphan")sessionStorage.removeItem(LOGIN_NOTICE)
                bootStudentUid=session.user.id
                if(location.pathname==="/login")history.replaceState(history.state,"","/")
                return "student"
            }
            // A legacy staff session in student storage must never reach onboarding.
            // Require a fresh login rather than copying a persistent staff token.
            if(role==="admin"||role==="disabled"||role==="invalid"){
                const result=await supabase.auth.signOut({scope:"local"})
                if(result.error){
                    if(!isDeadSession(result.error))throw result.error
                    const cleared=await readSession(supabase.auth,localStorage,STUDENT_STORAGE_KEY)
                    if(cleared.session)throw result.error
                }
                const reason=role==="admin"?"use-admin":roleNotice(role,"student")
                sendToLogin(reason,role!=="invalid");return "moving"
            }
            // Suspended students may view the existing access-blocked screen.
            return "student"
        }
        bootStudentUid=null
        return adminMode?"admin-login":"student"
    })()
    return bootPromise
}
function Entry(){
    const [view,setView]=useState("checking")
    const [retry,bump]=useState(0)
    useEffect(()=>{
        let live=true
        boot().then(v=>{if(live)setView(v)}).catch(()=>{if(live)setView("retry")})
        return()=>{live=false}
    },[retry])
    if(view==="checking"||view==="moving"||view==="retry")return <main className="min-h-screen grid place-items-center bg-background text-foreground"><div className="flex flex-col items-center gap-4 text-center p-6"><img src="/codesync-logo.png" alt="CodeSync" className="w-12 h-12"/><p role={view==="retry"?"alert":"status"} className={view==="retry"?"text-red-600 dark:text-red-400":""}>{view==="retry"?messages.unavailable:"Verifying your session…"}</p>{view==="retry"&&<button className="rounded-lg border border-border px-4 py-2" onClick={()=>{bootPromise=null;setView("checking");bump(x=>x+1)}}>Retry Login</button>}</div></main>
    if(view==="admin-login")return <><AuthPage adminMode/><FeedbackHost/></>
    return <SiteControlsProvider initialUid={bootStudentUid}><App/><FeedbackHost/></SiteControlsProvider>
}
createRoot(document.getElementById("root")).render(<StrictMode><BrowserRouter><Entry/></BrowserRouter></StrictMode>)
