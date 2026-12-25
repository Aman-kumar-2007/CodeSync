// Cache only successful reads; settings propagate within 15 seconds per backend process.

let cache = null, at = 0, pending = null, generation = 0;
async function controls() {
  if (cache && Date.now()-at<15000) return cache;
  if (!pending) {
    const version=generation;
    const request=(async()=>{
    const {data,error}=await require("../config/supabase").rpc("cs_site_controls").abortSignal(AbortSignal.timeout(6000));
    if(error || !data || typeof data.maintenance!=="boolean" || typeof data.revision!=="number") throw Error("Platform controls unavailable");
    if(version!==generation)return controls();
    cache=data;at=Date.now();return data;
  })().finally(()=>{if(pending===request)pending=null});
    pending=request;
  }
  return pending;
}
function invalidate(){generation++;at=0;cache=null;pending=null}
const providers=["LEETCODE","CODEFORCES","GITHUB","GFG"];
function providerEnabled(c,provider){return providers.includes(provider)&&c[provider.toLowerCase()]===true}
function blocked(res,message,code="FEATURE_PAUSED"){
 return res.set("Cache-Control","no-store").status(503).json({success:false,message,code});
}
async function gate(req,res,next){
 try{
 if(req.method==="OPTIONS")return next();
 const p=req.path.toLowerCase().replace(/\/+$/,"");
 if(p==="/health")return next();
 const c=await controls();
 // Sign-in remains available during maintenance so selected testers can authenticate.
 // Authentication itself does not grant access to any student data or feature.
 if(p==="/auth/login"&&req.method==="POST")return next();
 const pages=require("./pageMaintenance").apiPages(req,p);
 const paused=pages.filter(page=>c.pageMaintenance?.[page]?.enabled===true);
 // Live per-request lookup only when an exception would actually be needed.
 const grants=(c.maintenance||paused.length)?await require("./maintenancePreview").verifiedScopes(req):new Set();
 req.maintenancePreviewScopes=grants;
 if(c.maintenance&&!grants.has("global"))return blocked(res,c.message,"MAINTENANCE");
 for(const page of paused){
  const status=c.pageMaintenance?.[page];
  if(!grants.has(page))return res.set("Cache-Control","no-store").status(503).json({success:false,code:"PAGE_MAINTENANCE",page,message:status.message||"This page is temporarily under maintenance. Your saved data is retained.",estimatedRecovery:status.eta||null});
 }
 const prefix=(x)=>p===x||p.startsWith(x+"/");
 const rules=[["/sheets","smart_revision"],["/roadmap","smart_revision"],["/revision","smart_revision"],["/lc-import","smart_revision"],["/achievements","achievements"],["/leaderboard","leaderboard"],["/students","public_profiles"],["/notifications","notifications"]];
 for(const [path,flag] of rules)if(prefix(path)&&!c[flag])return blocked(res,"This feature is temporarily paused.");
 if(["GET","HEAD"].includes(req.method)&&prefix("/profile")&&!["/profile/me","/profile/"].includes(p)&&/^\/profile\/[^/]+$/.test(p)&&!c.public_profiles)return blocked(res,"Public profiles are temporarily paused.");
 const provider=p.match(/^\/verification\/(leetcode|codeforces|gfg|github)\/(start|verify|callback)$/)?.[1];
 if(provider&&!providerEnabled(c,provider.toUpperCase()))return blocked(res,"This platform integration is temporarily paused.");
 if(prefix("/lc-import")&&!c.leetcode)return blocked(res,"LeetCode integration is temporarily paused.");
 if(prefix("/platform-sync")&&req.method==="POST"&&!providers.some(v=>providerEnabled(c,v)))return blocked(res,"All platform syncs are paused.");
 next();
 }catch{return blocked(res,"Platform controls unavailable. Please try again.","CONTROLS_UNAVAILABLE")}
}
module.exports={controls,invalidate,gate,providerEnabled};
