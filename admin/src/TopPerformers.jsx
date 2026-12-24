import React,{useState} from "react";
import {CodeXml,GitBranch,CalendarDays,ChevronLeft,ChevronRight,Info,UserRound,RefreshCw,Activity} from "lucide-react";
import "./topPerformers.css";

export function istToday(){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const get=k=>parts.find(p=>p.type===k).value;return get("year")+"-"+get("month")+"-"+get("day");
}
function dateLabel(s){return new Date(s+"T00:00:00Z").toLocaleDateString("en-IN",{timeZone:"UTC",day:"numeric",month:"short",year:"numeric"})}
function timestamp(s){return s?new Date(s).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" IST":"Unavailable"}
function name(r){return r.full_name?.trim()||r.username||"Unknown student"}
function photo(s,id){try{
 const url=new URL(s),origin=new URL(import.meta.env.VITE_SUPABASE_URL).origin;
 // Only the existing student profile-photo bucket, not arbitrary user-defined hosts.
 const path="/storage/v1/object/public/profile-images/"+id+"/";
 return url.protocol==="https:"&&url.origin===origin&&url.pathname.startsWith(path)&&/^profile\.(jpg|png|webp)$/.test(url.pathname.slice(path.length))?url.href:null
 }catch{return null}}
function Avatar({r,large=false}){
 const [failed,setFailed]=useState(false),src=photo(r.profile_image,r.id);
 return <span className={"tp-avatar "+(large?"tp-avatar-big":"")}>{src&&!failed?<img src={src} alt="" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:<span aria-hidden="true">{name(r).slice(0,2).toUpperCase()||<UserRound/>}</span>}</span>
}
const fmt=n=>Number(n||0).toLocaleString("en-IN",{maximumFractionDigits:2});
const sourceNames={LEETCODE:"LeetCode",CODEFORCES:"Codeforces",GITHUB:"GitHub"};
const evidenceLabels={ready:"Used in score",duplicate_handle:"Shared verified handle — excluded",verification_missing:"Verification timestamp missing",incomplete_calendar:"Incomplete calendar",stale_or_missing:"Stale or missing activity"};
function Breakdown({r,coder,days}){
 const consistencyMax=coder?80:70,depthMax=100-consistencyMax;
 return <details className="tp-detail"><summary>Score breakdown &amp; evidence</summary>
 <div className="tp-breakdown">
  {[[r.consistency,consistencyMax,"Consistency"],[r.depth,depthMax,"Capped activity"]].map(([n,max,label])=><div key={label}><div className="tp-between"><span>{label}</span><b>{fmt(n)} / {max}</b></div><div className="tp-meter"><span style={{width:Math.min(100,Number(n)/max*100)+"%"}}/></div></div>)}
  <div className="tp-between"><span>{coder?"Daily max submissions (not solves)":"Recorded contributions"}</span><b>{fmt(r.recorded_units)}</b></div>
  <div className="tp-between"><span>Recorded dates</span><b>{r.recorded_days}/{days}{coder?" (sparse)":""}</b></div>
  <small>Latest usable activity refresh: {timestamp(r.last_refresh)}</small>
  {r.evidence.map(s=><div className="tp-evidence" key={s.platform}><b>{sourceNames[s.platform]||s.platform}</b><small>{evidenceLabels[s.status]} · {s.recordedDays} recorded dates · {timestamp(s.refreshedAt)}</small></div>)}
 </div></details>
}
function Category({result,coder,kind,days,minimum}){
 const Icon=coder?CodeXml:GitBranch,title=(coder?"Coder":"Developer")+" of the "+kind[0].toUpperCase()+kind.slice(1),rows=result.rows||[],leaders=rows.filter(r=>r.position===1),c=result.coverage||{};
 return <section className="panel tp-category">
  <div className="tp-category-head"><span className="tp-icon"><Icon size={22}/></span><div><h2>{title}</h2><p>{coder?"Recorded DSA submission activity":"Recorded GitHub contribution activity"}</p></div></div>
  {leaders.length ? <div className="tp-leaders">
    {result.leaderCount>1&&<p className="tp-tie">Joint top performers · {result.leaderCount} tied at rank 1{result.leaderCount>10?" (first 10 shown)":""}</p>}
    {leaders.map(r=><div className="tp-leader" key={r.id}><Avatar r={r} large/><div><h3>{name(r)}</h3>{r.username&&<small>@{r.username}</small>}</div><div className="tp-score"><strong>{fmt(r.score)}</strong><small> / 100</small></div><div className="tp-leader-stats"><span><b>{r.active_days}/{days}</b><small>Active days</small></span><span><b>{r.ready_sources}</b><small>Usable source{r.ready_sources===1?"":"s"}</small></span></div><Breakdown r={r} coder={coder} days={days}/></div>)}
  </div>:<div className="tp-empty"><Activity size={28}/><h3>No eligible performer</h3><p>At least {minimum} active days and usable verified evidence are needed. Try another period or check sync coverage.</p></div>}
  <div className="tp-coverage"><h3>Data coverage</h3><div className="tp-coverage-grid">{[["Eligible",c.eligible],["No supported verified account",c.unsupported],["Missing / stale evidence",c.insufficient_evidence],["Below minimum activity",c.insufficient_activity]].map(([label,n])=><div key={label}><b>{fmt(n)}</b><small>{label}</small></div>)}</div><small>{fmt(c.considered)} current non-suspended students considered. {fmt(c.duplicate_handles)} with shared verified handles excluded from the affected source.{coder&&c.gfg_only>0?" "+c.gfg_only+" GFG-only students cannot be ranked using the current historical data.":""}</small></div>
  <h3>Top 10 rankings</h3>
  {rows.length?<ol className="tp-ranking">{rows.map(r=><li key={r.id}><div className="tp-rankline"><b>#{r.position}</b><Avatar r={r}/><div className="tp-name"><strong>{name(r)}</strong><small>{r.active_days} active days</small></div><strong>{fmt(r.score)}</strong></div><Breakdown r={r} coder={coder} days={days}/></li>)}</ol>:<p className="tp-muted">No rankings for this period.</p>}
 </section>
}
function step(anchor,kind,delta){
 const d=new Date(anchor+"T00:00:00Z");
 if(kind==="week")d.setUTCDate(d.getUTCDate()+delta*7);
 else if(kind==="month"){d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+delta)}
 else{d.setUTCMonth(0,1);d.setUTCFullYear(d.getUTCFullYear()+delta)}
 return d.toISOString().slice(0,10);
}
export default function TopPerformers({data,kind,anchor,setKind,setAnchor,loading,refresh}){
 const today=istToday(),next=step(anchor,kind,1),prev=step(anchor,kind,-1);
 return <div className="tp-page">
 <section className="panel tp-toolbar">
  <div><h2>Top Performers</h2><p>Admin-only activity rankings. No awards or changes to leaderboard scores.</p></div>
  <div className="tp-controls"><div role="group" aria-label="Performance period" className="tp-segments">{["week","month","year"].map(k=><button key={k} type="button" aria-pressed={kind===k} className={kind===k?"tp-selected":""} onClick={()=>setKind(k)}>{k[0].toUpperCase()+k.slice(1)}</button>)}</div>
   <label className="tp-date"><CalendarDays size={17}/><input aria-label="Select a date in the period" type="date" min="2000-01-01" max={today} value={anchor} onChange={e=>{if(e.target.value&&e.target.value<=today&&e.target.value>="2000-01-01")setAnchor(e.target.value)}}/></label>
   <button title="Previous period" aria-label="Previous period" disabled={prev<"2000-01-01"} onClick={()=>setAnchor(prev)}><ChevronLeft/></button><button title="Next period" aria-label="Next period" disabled={data?data.ongoing:next>today} onClick={()=>setAnchor(next>today?today:next)}><ChevronRight/></button><button onClick={()=>setAnchor(today)}>Current</button>
   <button aria-label="Refresh performers" title="Refresh performers" disabled={loading} onClick={refresh}><RefreshCw/></button>
  </div>
  {data&&<div className="tp-period"><b>{dateLabel(data.start)} – {dateLabel(data.end)}</b><span>{data.ongoing?"In progress · ":"Historical · "}through {dateLabel(data.through)} · IST · {data.elapsedDays} days</span></div>}
 </section>
 {data&&<><section className="tp-note"><Info size={20}/><div><b>Evidence-based activity, not code quality</b><p>Coder ranking uses verified LeetCode and Codeforces submission calendars (not accepted solves). GFG historical dates are not reliable enough to compare. Developer ranking uses GitHub's dated contributions, not verified commit or PR quality. Sparse coding records are provisional; GitHub requires all calendar dates. Current period is provisional.</p></div></section>
 <div className="tp-grid"><Category result={data.coder} coder kind={kind} days={data.elapsedDays} minimum={data.minimumDays}/><Category result={data.developer} kind={kind} days={data.elapsedDays} minimum={data.minimumDays}/></div>
 <section className="panel tp-method"><h2>How scoring works</h2><p>Consistency = active days ÷ elapsed period days × 80 (coder) or 70 (developer). The remaining 20 or 30 points use capped daily contribution/submission activity. Daily units 0, 1, 2, 3, 4 and 5+ earn depth credits 0, 1, 1.5, 1.75, 1.875 and 2, respectively. Repeated activity has diminishing returns; only the highest verified coding source per day counts. An equal published score shares rank; the list displays at most 10 people, even across a tie. Closed periods require a calendar refresh after the period ends. Missing or stale sources are not fabricated. Shared current handles are excluded; this cannot detect every bot or low-quality activity.</p><small>Computed {timestamp(data.calculatedAt)} · based on stored evidence, not live upstream requests.</small></section></>}
 {loading&&<p role="status" className="tp-muted">Calculating recorded activity…</p>}
 </div>
}
