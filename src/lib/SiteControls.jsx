import { createContext, useContext, useEffect, useState } from "react"
import { Wrench, RefreshCw } from "lucide-react"
import { supabase } from "./supabase"
const initial={maintenance:false,registration:true,smart_revision:true,achievements:true,leaderboard:true,public_profiles:true,notifications:true,rewind:true,leetcode:true,codeforces:true,github:true,gfg:true,feedback:true}
const ControlContext=createContext(initial)
export const useSiteControls=()=>useContext(ControlContext)
export function SiteControlsProvider({children}){
 const [settings,change]=useState(initial)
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
 const legal=["/privacy-policy","/terms"].includes(window.location.pathname)
 return <ControlContext.Provider value={settings}>
 {settings.maintenance&&!legal?<main className="min-h-screen bg-background text-foreground grid place-items-center p-6"><div className="max-w-lg w-full rounded-2xl border border-border bg-card p-8 space-y-5 text-center"><Wrench size={40} className="mx-auto text-primary"/><h1 className="text-2xl font-bold">CodeSync maintenance</h1><p className="text-muted-foreground whitespace-pre-wrap">{settings.message}</p><button onClick={()=>bump(n=>n+1)} className="mx-auto flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-primary"><RefreshCw size={16}/> Check again</button><p className="text-xs text-muted-foreground">This page checks automatically every 30 seconds.</p></div></main>:children}
 </ControlContext.Provider>
}
