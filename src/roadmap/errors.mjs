// No browser-side auto-retries: the backend owns quota reservations.
export function roadmapHttpError(status,data) {
 const fallback=status===429?"Too many requests or an AI limit was reached. Please try again later."
  :[502,503,504].includes(status)?"Roadmap service is temporarily unavailable. Please try again later."
  :status===401?"Please sign in again."
  :"Roadmap unavailable. Please retry.";
 return Object.assign(Error(typeof data?.message==="string"&&data.message.trim()?data.message:fallback),{status,code:data?.code});
}
export function roadmapTransportError(error,op) {
 if(["TimeoutError","AbortError"].includes(error?.name)){
   const generation=["create","material"].includes(op);
   return Object.assign(Error(generation?"AI request timed out. Refresh your roadmap before retrying; the server may still be finishing.":"Roadmap request timed out. Please retry."),{code:"ROADMAP_TIMEOUT"});
 }
 return Object.assign(Error("Could not connect to CodeSync. Check your connection and try again."),{code:"ROADMAP_NETWORK"});
}
