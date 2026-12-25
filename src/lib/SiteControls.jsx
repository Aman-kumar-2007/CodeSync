import { createContext, useContext, useEffect, useRef, useState } from "react"
import { Wrench, RefreshCw, ShieldAlert, LogOut, LogIn } from "lucide-react"
import { hasPreview } from "./pageMaintenance"
import { supabase } from "./supabase"
import { accountRole, sendToLogin, roleNotice } from "../../admin/src/loginRouting"
const initial={maintenance:false,registration:true,smart_revision:true,achievements:true,leaderboard:true,public_profiles:true,notifications:true,rewind:true,leetcode:true,codeforces:true,github:true,gfg:true,feedback:true,pageMaintenance:{},pageStatusReady:false,preview:[]}
const ControlContext=createContext(initial)
export const useSiteControls=()=>useContext(ControlContext)
export function SiteControlsProvider({children,initialUid}){
 const [settings,change]=useState(initial)
 const [viewerUid,setViewerUid]=useState(initialUid)
 const [showLogin,setShowLogin]=useState(false)
 const viewerRef=useRef(initialUid)
 const [access,setAccess]=useState(initialUid!==undefined?"allowed":"checking")
 const [retry,bump]=useState(0)
 const [statusRetry,bumpStatus]=useState(0)
 useEffect(()=>{
  let live=true,sequence=0,queued,running=false,known=viewerRef.current
  async function refresh(){
   if(running||document.hidden)return
   const n=++sequence;running=true
   try{
    const {data,error}=await supabase.rpc("cs_site_controls_for_me").abortSignal(AbortSignal.timeout(8000))
    if(!live||n!==sequence)return
    if(!error&&data&&typeof data.maintenance==="boolean"){
     const uid=data.previewUid??null
     change({...data,pageMaintenance:data.pageMaintenance||{},preview:uid===known&&uid?data.preview||[]:[],pageStatusReady:true})
    }else{
     // Older backend or failed identity check: public controls only, never retain a stale exception.
     const fallback=await supabase.rpc("cs_site_controls").abortSignal(AbortSignal.timeout(8000))
     if(live&&n===sequence){
      if(!fallback.error&&typeof fallback.data?.maintenance==="boolean")change({...fallback.data,pageMaintenance:fallback.data.pageMaintenance||{},preview:[],pageStatusReady:true})
      else change(old=>({...old,preview:[]}))
     }
    }
   }catch{if(live&&n===sequence)change(old=>({...old,preview:[]}))}
   finally{if(n===sequence)running=false}
  }
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   const uid=session?.user?.id??null
   if(known!==uid){known=uid;viewerRef.current=uid;setViewerUid(uid);setShowLogin(false);sequence++;running=false;change(old=>({...old,preview:[]}))}
   clearTimeout(queued);queued=setTimeout(refresh,0)
  })
  refresh();const timer=setInterval(refresh,15000)
  document.addEventListener("visibilitychange",refresh)
  return()=>{live=false;sequence++;clearTimeout(queued);clearInterval(timer);subscription.unsubscribe();document.removeEventListener("visibilitychange",refresh)}
 },[retry,statusRetry,initialUid])
 // Expiry is enforced locally too, without waiting for the next polling cycle.
 useEffect(()=>{
  const times=(settings.preview||[]).map(g=>g.expires_at===null?Infinity:Date.parse(g.expires_at)).filter(t=>Number.isFinite(t)&&t>Date.now())
  if(!times.length)return
  const timer=setTimeout(()=>change(old=>({...old,preview:(old.preview||[]).filter(g=>g.expires_at===null||Date.parse(g.expires_at)>Date.now())})),Math.min(...times)-Date.now()+20)
  return()=>clearTimeout(timer)
 },[settings.preview])
 useEffect(()=>{
  let live=true,generation=0,lastUid=retry===0?initialUid:undefined,queued,checkedAt=retry===0&&initialUid!==undefined?Date.now():0,inFlightUid=undefined
  async function refresh(session){
   if(new URLSearchParams(window.location.search).get("reset-password")==="true"){setAccess("allowed");return}
   const before=generation
   try{
    if(session===undefined){const r=await supabase.auth.getSession();if(r.error)throw r.error;session=r.data.session}
    if(!live||before!==generation)return
    const uid=session?.user?.id||null
    if(!uid){generation++;lastUid=null;checkedAt=Date.now();inFlightUid=undefined;setAccess("allowed");return}
    if(uid===lastUid&&(inFlightUid===uid||Date.now()-checkedAt<3000))return
    const id=++generation
    if(uid!==lastUid){lastUid=uid;setAccess("checking")}
    inFlightUid=uid
    try {
    const role=await accountRole(supabase)
    if(!live||id!==generation)return
    if(role==="student"){checkedAt=Date.now();setAccess("allowed");return}
    if(role==="suspended"){setAccess("suspended");return}
    setAccess("checking")
    const current=await supabase.auth.getSession()
    if(!live||id!==generation||current.error||current.data.session?.user?.id!==uid)return
    const result=await supabase.auth.signOut({scope:"local"})
    if(result.error)throw result.error
    sendToLogin(role==="admin"?"use-admin":roleNotice(role,"student"),role==="admin"||role==="disabled")
    }catch{if(live&&id===generation){checkedAt=0;setAccess("unavailable")}}finally{if(live&&id===generation)inFlightUid=undefined}
   }catch{if(live&&before===generation){checkedAt=0;setAccess("unavailable")}}
  }
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
   if(event==="USER_UPDATED")return
   // Avoid awaiting another Supabase auth method in the auth callback.
   clearTimeout(queued);queued=setTimeout(()=>refresh(session),0)
  })
  const timer=setInterval(()=>refresh(),30000)
  const visible=()=>{if(!document.hidden)refresh()}
  document.addEventListener("visibilitychange",visible)
  return()=>{live=false;generation++;clearTimeout(queued);clearInterval(timer);subscription.unsubscribe();document.removeEventListener("visibilitychange",visible)}
 },[retry])
 const legal=["/privacy-policy","/terms"].includes(window.location.pathname)
 const recovery=new URLSearchParams(window.location.search).get("reset-password")==="true"
 const globalBlocked=settings.maintenance&&!hasPreview(settings,"global")
 const loginDuringMaintenance=globalBlocked&&viewerUid===null&&showLogin&&access==="allowed"
 const blocked=((globalBlocked&&!loginDuringMaintenance)||access!=="allowed")&&!recovery
 const suspended=access==="suspended",checking=access==="checking"
 return <ControlContext.Provider value={{...settings,refreshPageStatus:()=>bumpStatus(n=>n+1)}}>
 {blocked&&!legal?<main className="min-h-screen bg-background text-foreground grid place-items-center p-6"><div className="max-w-lg w-full rounded-2xl border border-border bg-card p-8 space-y-5 text-center">{globalBlocked&&!suspended?<Wrench size={40} className="mx-auto text-primary"/>:<ShieldAlert size={40} className="mx-auto text-primary"/>}<h1 className="text-2xl font-bold">{suspended?"Account access suspended":globalBlocked?"CodeSync maintenance":checking?"Checking account access":"Access check unavailable"}</h1><p className="text-muted-foreground whitespace-pre-wrap">{suspended?"Your saved data is retained. Contact CodeSync support for assistance.":globalBlocked?settings.message:checking?"Please wait while we verify your session.":"Please retry in a moment."}</p>{!checking&&<div className="flex justify-center flex-wrap gap-2"><button onClick={()=>bump(n=>n+1)} className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-primary"><RefreshCw size={16}/> Check again</button>{globalBlocked&&viewerUid===null?<button onClick={()=>setShowLogin(true)} className="flex items-center gap-2 rounded-xl border px-4 py-2"><LogIn size={16}/> Tester sign-in</button>:<button onClick={async()=>{const {error}=await supabase.auth.signOut({scope:"local"});if(!error)location.replace("/login");else setAccess("unavailable")}} className="flex items-center gap-2 rounded-xl border px-4 py-2"><LogOut size={16}/> Sign out</button>}</div>}<a href="/login?mode=admin" className="inline-flex items-center justify-center gap-2 text-sm text-primary"><ShieldAlert size={16}/> Login as Admin</a><p className="text-xs text-muted-foreground">Page availability is checked automatically every 15 seconds.</p><nav aria-label="Public information" className="flex flex-wrap justify-center gap-3 text-sm"><a className="underline" href="/welcome">About CodeSync</a><a className="underline" href="/privacy-policy">Privacy Policy</a><a className="underline" href="/terms">Terms of Service</a></nav></div></main>:<>{loginDuringMaintenance&&!legal&&<div role="status" className="bg-primary/10 text-foreground px-4 py-2 text-center text-sm">CodeSync is under maintenance. Only authorized testers can access the platform after sign-in.</div>}{children}</>}
 </ControlContext.Provider>
}
