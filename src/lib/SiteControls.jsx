import { createContext, useContext, useEffect, useState } from "react"
import { Wrench, RefreshCw, ShieldAlert, LogOut } from "lucide-react"
import { supabase } from "./supabase"
const initial={maintenance:false,registration:true,smart_revision:true,achievements:true,leaderboard:true,public_profiles:true,notifications:true,rewind:true,leetcode:true,codeforces:true,github:true,gfg:true,feedback:true}
const ControlContext=createContext(initial)
export const useSiteControls=()=>useContext(ControlContext)
export function SiteControlsProvider({children}){
 const [settings,change]=useState(initial)
 const [access,setAccess]=useState("checking")
 const [retry,bump]=useState(0)
 useEffect(()=>{
  let live=true,running=false
  async function refresh(){
   if(running||document.hidden)return
   running=true
   try{const {data,error}=await supabase.rpc("cs_site_controls").abortSignal(AbortSignal.timeout(8000))
    if(live&&!error&&data&&typeof data.maintenance==="boolean")change(data)
   }catch{}finally{running=false}
  }
  refresh();const timer=setInterval(refresh,30000)
  document.addEventListener("visibilitychange",refresh)
  return()=>{live=false;clearInterval(timer);document.removeEventListener("visibilitychange",refresh)}
 },[retry])
 useEffect(()=>{
  let live=true,generation=0,lastUid,queued
  async function refresh(session){
   const id=++generation
   try{
    if(session===undefined){const r=await supabase.auth.getSession();if(r.error)throw r.error;session=r.data.session}
    if(!live||id!==generation)return
    const uid=session?.user?.id
    if(!uid){lastUid=null;setAccess("allowed");return}
    if(uid!==lastUid){lastUid=uid;setAccess("checking")}
    const {data,error}=await supabase.rpc("cs_my_student_access").abortSignal(AbortSignal.timeout(8000))
    if(!live||id!==generation)return
    if(error||typeof data!=="boolean")throw new Error("Access check failed")
    setAccess(data?"allowed":"suspended")
   }catch{if(live&&id===generation)setAccess("unavailable")}
  }
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{
   // Avoid awaiting another Supabase auth method in the auth callback.
   clearTimeout(queued);queued=setTimeout(()=>refresh(session),0)
  })
  refresh();const timer=setInterval(()=>refresh(),30000)
  const visible=()=>{if(!document.hidden)refresh()}
  document.addEventListener("visibilitychange",visible)
  return()=>{live=false;generation++;clearTimeout(queued);clearInterval(timer);subscription.unsubscribe();document.removeEventListener("visibilitychange",visible)}
 },[retry])
 const legal=["/privacy-policy","/terms"].includes(window.location.pathname)
 const blocked=settings.maintenance||access!=="allowed"
 return <ControlContext.Provider value={settings}>
 {blocked&&!legal?<main className="min-h-screen bg-background text-foreground grid place-items-center p-6"><div className="max-w-lg w-full rounded-2xl border border-border bg-card p-8 space-y-5 text-center">{settings.maintenance?<Wrench size={40} className="mx-auto text-primary"/>:<ShieldAlert size={40} className="mx-auto text-primary"/>}<h1 className="text-2xl font-bold">{settings.maintenance?"CodeSync maintenance":access==="suspended"?"Account access suspended":access==="checking"?"Checking account access":"Access check unavailable"}</h1><p className="text-muted-foreground whitespace-pre-wrap">{settings.maintenance?settings.message:access==="suspended"?"Your saved data is retained. Contact CodeSync support for assistance.":access==="checking"?"Please wait while we verify your session.":"Please retry in a moment."}</p>{access!=="checking"&&<div className="flex justify-center flex-wrap gap-2"><button onClick={()=>bump(n=>n+1)} className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-primary"><RefreshCw size={16}/> Check again</button>{!settings.maintenance&&<button onClick={()=>supabase.auth.signOut({scope:"local"})} className="flex items-center gap-2 rounded-xl border px-4 py-2"><LogOut size={16}/> Sign out</button>}</div>}<a href="/login?mode=admin" className="inline-flex items-center justify-center gap-2 text-sm text-primary"><ShieldAlert size={16}/> Login as Admin</a><p className="text-xs text-muted-foreground">This page checks automatically every 30 seconds.</p></div></main>:children}
 </ControlContext.Provider>
}
