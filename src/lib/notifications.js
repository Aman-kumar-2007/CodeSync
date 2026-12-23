import { useCallback, useEffect, useRef, useState } from "react"
import { supabase } from "./supabase"

const api = (import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com").replace(/\/$/, "")
const changeEvent = "codesync:inbox-changed"
export async function notificationRequest(path, options = {}) {
    const {data:{session},error} = await supabase.auth.getSession()
    if (error || !session?.access_token) throw Error("Please sign in again.")
    const response = await fetch(api + "/api/" + path, {
        ...options, cache:"no-store", signal:AbortSignal.timeout(20000),
        headers:{Authorization:"Bearer "+session.access_token, ...(options.body ? {"Content-Type":"application/json"} : {})},
    })
    const result = await response.json().catch(()=>null)
    if (!response.ok || !result?.success) throw Error(result?.message || "Request unavailable. Please retry.")
    return result.data
}
const empty = {notifications:[], unreadCount:0, totalCount:0, offset:0}
export function useInbox(enabled = true, offset = 0) {
    const [data,setData] = useState(empty)
    const [loading,setLoading] = useState(enabled)
    const [error,setError] = useState("")
    const [busy,setBusy] = useState(false)
    const generation = useRef(0)
    const mutation = useRef(false)
    const refresh = useCallback(async (quiet = false) => {
        if (!enabled || mutation.current) return
        const id = ++generation.current
        if (!quiet) setLoading(true)
        try {
            const next = await notificationRequest("notifications?offset="+offset)
            if(id===generation.current){setData(next);setError("")}
        } catch(e) {
            if(id===generation.current)setError(e.message)
        } finally {if(id===generation.current)setLoading(false)}
    },[enabled,offset])
    useEffect(()=>{
        if (!enabled) {setData(empty);setLoading(false);setError("");return}
        refresh()
        const update = () => {if(!document.hidden)refresh(true)}
        const timer = setInterval(update,60000)
        window.addEventListener("focus", update)
        window.addEventListener(changeEvent,update)
        document.addEventListener("visibilitychange",update)
        return ()=>{generation.current++;clearInterval(timer);window.removeEventListener("focus",update);window.removeEventListener(changeEvent,update);document.removeEventListener("visibilitychange",update)}
    },[enabled,refresh])
    const act = async (path,method) => {
        if (mutation.current || !enabled) return false
        mutation.current=true
        setBusy(true)
        const id=++generation.current
        try {
            const next=await notificationRequest("notifications"+path,{method})
            if (id===generation.current) {
                if(offset===0)setData(next)
                else setData(d=>({...d, unreadCount:next.unreadCount,totalCount:next.totalCount}))
                setError("")
            }
            return true
        } finally {
            mutation.current=false
            setBusy(false)
            setLoading(false)
            window.dispatchEvent(new Event(changeEvent))
        }
    }
    return {...data,loading,error,busy,refresh,act}
}
