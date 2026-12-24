const pages=["dashboard","analytics","profile","leaderboard","contests","revision","roadmap","sheets","syncmate","notifications","settings","public_profile"];
const isPage=v=>pages.includes(v);
const validText=(v,max)=>typeof v==="string"&&v.length<=max&&!v.includes("\0");
const validEta=v=>v===null||(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v&&v>="2000-01-01T00:00:00.000Z"&&v<="2100-01-01T00:00:00.000Z");
function validate(op,b){
 if(op==="pageMaintenance")return Object.keys(b).length===0;
 return Object.keys(b).length===6&&isPage(b.page)&&typeof b.enabled==="boolean"&&validText(b.message,500)&&validEta(b.eta)&&Number.isSafeInteger(b.revision)&&b.revision>=0&&validText(b.reason,180)&&b.reason.trim().length>=5;
}
// Only exclusive student operations are gated. Shared reads/onboarding and scheduled jobs remain available.
function apiPages(req,p){
 const prefix=x=>p===x||p.startsWith(x+"/");
 const ownRead=req.method==="GET"||req.method==="HEAD";
 const mapped=[["/sheets","sheets"],["/roadmap","roadmap"],["/mentor","syncmate"],["/revision","revision"],["/contests","contests"],["/notifications","notifications"],["/preferences","settings"],["/students","public_profile"]];
 const result=mapped.filter(([path])=>prefix(path)).map(([,key])=>key);
 if(prefix("/leaderboard")&&!(ownRead&&p==="/leaderboard"&&req.query?.rankOnly==="1"))result.push("leaderboard");
 if(ownRead&&/^\/profile\/[^/]+$/.test(p)&&p!=="/profile/me")result.push("public_profile");
 if(!ownRead&&(prefix("/profile/me")||p==="/achievements/featured"))result.push("profile");
 if(["/lc-import/status","/lc-import/code","/lc-import/library"].includes(p))result.push("revision");
 if(p==="/platform-sync/sync")result.push("dashboard");
 // Explicit cross-workspace revision imports obey both switches.
 const decoded=p.replace(/%[0-9a-f]{2}/gi,part=>String.fromCharCode(parseInt(part.slice(1),16)));
 if(decoded==="/sheets/revision"||decoded==="/roadmap/revision"||decoded==="/sheets/v2/revision")result.push("revision");
 return result;
}
module.exports={pages,validate,apiPages};
