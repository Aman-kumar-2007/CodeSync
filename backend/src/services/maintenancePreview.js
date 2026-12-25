const {pages}=require("./pageMaintenance");
const scopes=["global",...pages];
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const id=v=>typeof v==="string"&&uuid.test(v);
const reason=v=>typeof v==="string"&&v.trim().length>=5&&v.length<=180&&!v.includes("\0");
const keys=(b,...names)=>Object.keys(b).length===names.length&&names.every(k=>Object.hasOwn(b,k));
const unique=(arr,max,test)=>Array.isArray(arr)&&arr.length>=1&&arr.length<=max&&arr.every(test)&&new Set(arr.map(v=>v.toLowerCase())).size===arr.length;
function validate(op,b){
 if(op==="previewUsers")return keys(b,"search")&&typeof b.search==="string"&&b.search.trim().length>=2&&b.search.length<=80&&!b.search.includes("\0");
 if(op==="previewAccess")return keys(b,"page")&&Number.isInteger(b.page)&&b.page>=1&&b.page<=99999;
 if(op==="grantPreviewAccess")return keys(b,"ids","scopes","duration","reason")&&unique(b.ids,10,id)&&unique(b.scopes,13,v=>scopes.includes(v))&&["hour","day","week","manual"].includes(b.duration)&&reason(b.reason);
 if(op==="revokePreviewAccess")return keys(b,"uid","scope","reason")&&id(b.uid)&&scopes.includes(b.scope)&&reason(b.reason);
 return false;
}
// Never trust a header, unsigned JWT, supplied UID, local storage, or cache of grants.
async function verifiedScopes(req,db=require("../config/supabase")){
 const token=req.headers?.authorization?.match(/^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/)?.[1];
 if(!token)return new Set();
 const {data,error}=await db.auth.getUser(token);
 if(error||!data?.user)return new Set();
 let claims;
 try{claims=JSON.parse(Buffer.from(token.split(".")[1],"base64url"))}catch{return new Set()}
 if(claims?.sub!==data.user.id||!id(claims.session_id))return new Set();
 const result=await db.rpc("cs_preview_for_session",{p_uid:data.user.id,p_sid:claims.session_id}).abortSignal(AbortSignal.timeout(6000));
 if(result.error||!Array.isArray(result.data))throw Error("Maintenance preview verification unavailable");
 return new Set(result.data.filter(g=>scopes.includes(g.scope)&&(g.expires_at===null||Date.parse(g.expires_at)>Date.now())).map(g=>g.scope));
}
module.exports={scopes,validate,verifiedScopes};
