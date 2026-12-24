import {supabase} from "../lib/supabase";
import {roadmapHttpError,roadmapTransportError} from "./errors.mjs";
const base=(import.meta.env.VITE_API_URL||"https://codesync-su2x.onrender.com").replace(/\/$/,"")+"/api/roadmap";
export async function roadmapRequest(op="",body){
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw Error("Please sign in again.");
 let response;
 try{response=await fetch(base+(op?"/"+op:""),{
 method:body?"POST":"GET",cache:"no-store",signal:AbortSignal.timeout(["create","material"].includes(op)?75000:30000),
 headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},
 ...(body?{body:JSON.stringify(body)}:{})
 });}catch(error){throw roadmapTransportError(error,op)}
 let data;try{data=await response.json()}catch(error){if(["TimeoutError","AbortError"].includes(error?.name)||error instanceof TypeError)throw roadmapTransportError(error,op);data=null}
 if(!response.ok||!data)throw roadmapHttpError(response.status,data);
 return data;
}
