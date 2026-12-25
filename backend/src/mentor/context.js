// Explicit opt-in. No account handles, IDs, emails, revision notes, URLs or raw submission data.
const short=(s,n)=>typeof s==="string"?s.slice(0,n):"";
const number=x=>typeof x==="number"&&Number.isFinite(x)?x:null;
const summarizeRoadmaps=state=>(state?.plans||[]).slice(0,5).map(p=>({
 title:short(p.title,80),track:short(p.track,30),level:short(p.level,30),total:p.steps.length,
 completed:p.steps.filter(s=>s.status==="done").length,
 next:p.steps.filter(s=>s.status!=="done").slice(0,3).map(s=>({title:short(s.title,120),minutes:number(s.minutes)})),
 daily:p.daily_goal,weekly:p.weekly_goal,target:p.target_date
}));
const summarizeRevision=stats=>({library:stats.rows.length,overdue:stats.overdue,dueToday:stats.queue.length,
 weak:stats.topics.filter(t=>t.weak||t.weekWeak).slice(0,12).map(t=>short(t.tag,60)),revisionStreak:stats.current});
async function readContext(uid,db,core,globalPreview=false){
 const flags=await core.get(db.rpc("cs_site_controls"));
 if(!flags||(flags.maintenance&&!globalPreview))return null;
 const jobs=[
  flags.smart_revision?core.snapshot(uid,false).then(async data=>summarizeRevision((await core.model).analyze(data))):Promise.resolve(null),
  flags.smart_revision?core.get(db.rpc("cs_roadmap_apply",{p_uid:uid,p_op:"list",p_payload:{}})).then(summarizeRoadmaps):Promise.resolve(null),
  (async()=>{
   const accounts=await core.get(db.from("platform_accounts").select("id,platform").eq("user_id",uid).eq("verification_status","VERIFIED").limit(12));
   if(!accounts.length)return [];
   const stats=await core.get(db.from("platform_stats").select("platform_account_id,problems_solved,current_rating,contributions").in("platform_account_id",accounts.map(a=>a.id)).limit(12));
   return accounts.filter(a=>flags[a.platform.toLowerCase()]===true).map(a=>{const v=stats.find(s=>s.platform_account_id===a.id);return {platform:short(a.platform,20),solved:number(v?.problems_solved),rating:number(v?.current_rating),contributions:number(v?.contributions)}});
  })()
 ];
 const result=await Promise.allSettled(jobs);
 const get=i=>result[i].status==="fulfilled"?result[i].value:null;
 return {revision:get(0),roadmaps:get(1),platforms:get(2)};
}
module.exports={readContext,summarizeRoadmaps,summarizeRevision};
