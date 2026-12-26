import {supabase} from "../lib/supabase";
const base=(import.meta.env.VITE_API_URL||"https://codesync-su2x.onrender.com").replace(/\/$/,"")+"/api/sheets";
export async function sheetsRequest(op="",body,{signal}={}){
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw Error("Please sign in again.");
 const r=await fetch(base+(op?"/"+op:""),{method:body?"POST":"GET",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",signal:signal?AbortSignal.any([signal,AbortSignal.timeout(30000)]):AbortSignal.timeout(30000)});
 const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Error(data?.message||"Smart Sheets unavailable. Please retry.");return data;
}
