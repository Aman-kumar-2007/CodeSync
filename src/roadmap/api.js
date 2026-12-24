import {supabase} from "../lib/supabase";
const base=(import.meta.env.VITE_API_URL||"https://codesync-su2x.onrender.com").replace(/\/$/,"")+"/api/roadmap";
export async function roadmapRequest(op="",body){
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw Error("Please sign in again.");
 const response=await fetch(base+(op?"/"+op:""),{
 method:body?"POST":"GET",cache:"no-store",signal:AbortSignal.timeout(["create","material"].includes(op)?75000:30000),
 headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},
 ...(body?{body:JSON.stringify(body)}:{})
 });
 const data=await response.json().catch(()=>null);
 if(!response.ok||!data)throw Object.assign(Error(data?.message||"Roadmap unavailable. Please retry."),{status:response.status});
 return data;
}
