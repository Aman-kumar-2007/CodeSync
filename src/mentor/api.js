import {supabase} from "../lib/supabase";
const base=(import.meta.env.VITE_API_URL||"https://codesync-su2x.onrender.com").replace(/\/$/,"")+"/api/mentor";
async function request(path,{method="GET",body,signal}={}){
 const {data:{session},error}=await supabase.auth.getSession();
 if(error||!session?.access_token)throw Error("Please sign in again.");
 const timer=AbortSignal.timeout(body?85000:20000);
 const response=await fetch(base+path,{method,signal:signal?AbortSignal.any([signal,timer]):timer,cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,...(body?{"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
 if(!response.ok){const data=await response.json().catch(()=>null);throw Object.assign(Error(data?.message||"SyncMate unavailable. Try again later."),{status:response.status})}
 return response;
}
export async function listChats(){return (await request("")).json()}
export async function history(id){return (await request("/history/"+encodeURIComponent(id))).json()}
export async function deleteChat(id){return (await request("/history/"+encodeURIComponent(id),{method:"DELETE"})).json()}
export async function streamChat(body,signal,onFrame){
 const response=await request("/chat",{method:"POST",body,signal});
 if(!response.headers.get("content-type")?.includes("application/x-ndjson")||!response.body)throw Error("SyncMate stream unavailable.");
 const reader=response.body.getReader(),decoder=new TextDecoder();let buffer="",done=false;
 const process=line=>{if(line.length>120000)throw Error("SyncMate response too large.");if(!line.trim())return;const f=JSON.parse(line);if(f.type==="error")throw Object.assign(Error(f.message),{status:f.status,code:f.code,partialSaved:f.partialSaved===true});if(f.type==="done")done=true;onFrame(f)};
 try{
  while(true){const result=await reader.read();if(result.done)break;buffer+=decoder.decode(result.value,{stream:true});let i;while((i=buffer.indexOf("\n"))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);process(line);if(done)return}if(buffer.length>120000)throw Error("SyncMate response too large.")}
  buffer+=decoder.decode();if(buffer.trim())process(buffer);
  if(!done)throw Error("Reply was interrupted. Refresh your conversation before retrying.");
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
