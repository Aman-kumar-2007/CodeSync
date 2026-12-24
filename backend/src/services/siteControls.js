// Cache only successful reads; settings propagate within 15 seconds per backend process.

let cache = null, at = 0, pending = null;
async function controls() {
  if (cache && Date.now()-at<15000) return cache;
  if (!pending) pending=(async()=>{
    const {data,error}=await require("../config/supabase").rpc("cs_site_controls").abortSignal(AbortSignal.timeout(6000));
    if(error || !data || typeof data.maintenance!=="boolean" || typeof data.revision!=="number") throw Error("Platform controls unavailable");
    cache=data;at=Date.now();return cache;
  })().finally(()=>{pending=null});
  return pending;
}
function invalidate(){at=0;cache=null}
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
 if(c.maintenance)return blocked(res,c.message,"MAINTENANCE");
 const prefix=(x)=>p===x||p.startsWith(x+"/");
 const rules=[["/sheets","smart_revision"],["/roadmap","smart_revision"],["/revision","smart_revision"],["/lc-import","smart_revision"],["/achievements","achievements"],["/leaderboard","leaderboard"],["/students","public_profiles"],["/notifications","notifications"]];
 for(const [path,flag] of rules)if(prefix(path)&&!c[flag])return blocked(res,"This feature is temporarily paused.");
 if(req.method==="GET"&&prefix("/profile")&&!["/profile/me","/profile/"].includes(p)&&/^\/profile\/[^/]+$/.test(p)&&!c.public_profiles)return blocked(res,"Public profiles are temporarily paused.");
 const provider=p.match(/^\/verification\/(leetcode|codeforces|gfg|github)\/(start|verify|callback)$/)?.[1];
 if(provider&&!providerEnabled(c,provider.toUpperCase()))return blocked(res,"This platform integration is temporarily paused.");
 if(prefix("/lc-import")&&!c.leetcode)return blocked(res,"LeetCode integration is temporarily paused.");
 if(prefix("/platform-sync")&&req.method==="POST"&&!providers.some(v=>providerEnabled(c,v)))return blocked(res,"All platform syncs are paused.");
 next();
 }catch{return blocked(res,"Platform controls unavailable. Please try again.","CONTROLS_UNAVAILABLE")}
}
module.exports={controls,invalidate,gate,providerEnabled};
