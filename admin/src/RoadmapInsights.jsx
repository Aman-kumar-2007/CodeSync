import React, {useEffect,useState} from "react";
import {BookOpen, Users, CheckCircle2, Activity, Search, RefreshCw, ChevronLeft, ChevronRight, ArrowRight, CalendarDays, Map as MapIcon} from "lucide-react";
import "./roadmap-insights.css";

const tracks={dsa:"DSA",cp:"Competitive Programming",frontend:"Frontend",backend:"Backend",fullstack:"Full Stack",custom:"Custom"};
const statuses={not_started:"Not started",in_progress:"In progress",completed:"Completed"};
const num=n=>Number(n||0).toLocaleString("en-IN");
const date=v=>v?new Date(v.length===10?v+"T00:00:00+05:30":v).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Kolkata"}):"—";
const pct=(done,total)=>total?Math.round(100*done/total):0;
function Progress({done,total}) {
  return <div className="ri-progress"><div><b>{num(done)} / {num(total)} topics</b><small>{pct(done,total)}%</small></div><progress aria-label="Topic completion" value={done} max={Math.max(1,total)}/></div>;
}
function Detail({id,api,Modal,close}) {
  const [state,setState]=useState({loading:true}),[retry,bump]=useState(0);
  useEffect(()=>{
    let live=true;setState({loading:true});
    api("roadmapInsightDetail",{id}).then(d=>{
      if(d?.version!==1||!d.roadmap)throw Error("Unexpected roadmap response. Refresh and retry.");
      if(live)setState({road:d.roadmap});
    }).catch(e=>{if(live)setState({error:e.message})});
    return()=>{live=false};
  },[id,retry,api]);
  const r=state.road;
  const topics=r?.topics||[], done=topics.filter(t=>t.status==="done").length;
  const recorded=topics.filter(t=>t.completed_on).sort((a,b)=>b.completed_on.localeCompare(a.completed_on));
  const days=[...new Map(recorded.map(t=>[t.completed_on,recorded.filter(x=>x.completed_on===t.completed_on).length]))];
  return <Modal title="Roadmap details" close={close} wide>
    <div className="ri-detail stack">
      {state.loading?<p role="status">Loading roadmap details…</p>:state.error?<><p role="alert">{state.error}</p><button onClick={()=>bump(x=>x+1)}><RefreshCw/> Retry</button></>:<>
        <div><h2>{r.title}</h2><p>{r.name||r.username||"Student"}{r.name&&r.username?" · @"+r.username:""} · {tracks[r.track]||r.track} · <span className="ri-cap">{r.level}</span></p></div>
        <Progress done={done} total={topics.length}/>
        <div className="ri-summary">
          {[["Created",date(r.created_at)],["Last updated",date(r.updated_at)],["Target date",date(r.target_date)],["Daily / weekly target",r.daily_goal+" / "+r.weekly_goal+" topics"]].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}
        </div>
        <h3>Curriculum</h3>
        <div className="ri-topic-list">{topics.map((t,i)=><div key={i} className="ri-topic"><span className={"ri-topic-icon "+(t.status==="done"?"ri-done":"")}>{t.status==="done"?<CheckCircle2/>:<BookOpen/>}</span><div><b>{t.title||"Untitled topic"}</b><small>{t.phase||"Learning topic"}</small></div><div className="ri-topic-status"><span className={"ri-status "+t.status}>{({done:"Completed",doing:"In progress",todo:"Not started"})[t.status]||"Unknown"}</span>{t.completed_on&&<small>First completion: {date(t.completed_on)}</small>}</div></div>)}</div>
        <h3>Recorded completion activity</h3>
        <p>First recorded completion dates for topics in this saved roadmap, including reopened topics. This is not a full event history.</p>
        {days.length?<div className="ri-activity">{days.map(([day,n])=><div key={day}><CalendarDays/><b>{date(day)}</b><span>{num(n)} {n===1?"topic":"topics"}</span></div>)}</div>:<p>No completion dates recorded yet.</p>}
      </>}
    </div>
  </Modal>;
}
export default function RoadmapInsights({data,loading,search,track,status,page,setSearch,setTrack,setStatus,setPage,refresh,api,Modal}) {
  const [selected,select]=useState(null),[previous,remember]=useState(null);
  useEffect(()=>{if(data)remember(data)},[data]);
  const summary=data||(loading?previous:null);
  const t=summary?.totals;
  const pageCount=Math.max(1,Math.ceil((data?.total||0)/20));
  useEffect(()=>{if(data&&page>pageCount)setPage(pageCount)},[data,page,pageCount,setPage]);
  return <div className="ri-workspace">
    <div className="ri-heading"><div><h1>Roadmap Insights</h1><p>Monitor saved student learning plans and self-reported topic progress.</p></div><button onClick={refresh} disabled={loading}><RefreshCw/> Refresh</button></div>
    <section aria-label="Overall roadmap analytics" className="ri-overview" aria-busy={loading}>
      <div className="ri-overview-title"><h2>Overview</h2><small>All saved roadmaps · {loading&&previous?"Refreshing…":summary?.as_of?date(summary.as_of)+" IST":"Current data"}</small></div>
      <div className="ri-metrics">
        {[[Users,"Students using roadmaps",t?num(t.learners)+" / "+num(t.students):"—","Distinct students / student accounts"],[MapIcon,"Saved roadmaps",t?num(t.roadmaps):"—",t?num(t.in_progress)+" in progress":"All tracks"],[CheckCircle2,"Completed roadmaps",t?num(t.completed_roadmaps):"—",t?num(t.not_started)+" not started":"All topics marked complete"],[BookOpen,"Topic completion",t?(t.topics?pct(t.completed_topics,t.topics)+"%":"—"):"—",t?num(t.completed_topics)+" / "+num(t.topics)+" topics":"Across all saved plans"],[Activity,"Recent completions",t?num(t.recent_completions):"—","First recorded topic completions · last 7 IST days"]].map(([Icon,label,value,sub])=><div className="ri-metric" key={label}><span className="ri-metric-icon"><Icon/></span><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>)}
      </div>
      {summary&&<div className="ri-track-summary">{Object.entries(tracks).map(([k,label])=><button key={k} className={track===k?"ri-track-active":""} aria-pressed={track===k} onClick={()=>setTrack(track===k?"all":k)}>{label}<b>{num(summary.tracks?.[k])}</b></button>)}</div>}
    </section>
    <section className="panel ri-directory">
      <div className="ri-section-head"><div><h2>Student roadmaps</h2><p>One entry per saved roadmap. Select any plan to view its curriculum and activity.</p></div>{data&&<span className="ri-count">{num(data.total)} matching</span>}</div>
      <div className="ri-filters">
        <label><span>Search</span><div className="field"><Search/><input aria-label="Search roadmaps" maxLength={80} placeholder="Student name, username or roadmap" value={search} onChange={e=>setSearch(e.target.value)}/></div></label>
        <label><span>Track</span><select aria-label="Roadmap track" value={track} onChange={e=>setTrack(e.target.value)}><option value="all">All tracks</option>{Object.entries(tracks).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label><span>Progress</span><select aria-label="Roadmap progress" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All progress</option>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <button onClick={()=>{setSearch("");setTrack("all");setStatus("all")}} disabled={!search&&track==="all"&&status==="all"}>Clear filters</button>
      </div>
      <div aria-busy={loading} className="ri-list">{loading?<p className="ri-empty" role="status">Loading roadmaps…</p>:!data?<p className="ri-empty">Roadmap data unavailable. Use Try again above.</p>:!data.rows.length?<div className="ri-empty"><BookOpen/><b>No matching roadmaps</b><p>{search||track!=="all"||status!=="all"?"Try different filters.":"No student roadmaps have been saved yet."}</p></div>:data.rows.map(r=><div className="ri-entry" key={r.id}>
        <div className="ri-identity"><div className="ri-avatar">{(r.name||r.username||"S").slice(0,2).toUpperCase()}</div><div><b>{r.name||r.username||"Student"}</b>{r.name&&r.username&&<small>@{r.username}</small>}<strong>{r.title}</strong><small>{tracks[r.track]||r.track} · <span className="ri-cap">{r.level}</span></small></div></div>
        <div className="ri-entry-progress"><span className={"ri-status "+r.status}>{statuses[r.status]}</span><Progress done={r.completed} total={r.topics}/></div>
        <div className="ri-entry-dates"><small>Created {date(r.created_at)}</small><small>Last completion {date(r.last_completed)}</small><small>{num(r.recent_completions)} recorded in last 7 days</small></div>
        <button aria-label={"View roadmap "+r.title} onClick={()=>select(r.id)}>View roadmap <ArrowRight/></button>
      </div>)}</div>
      {data&&data.total>0&&<div className="ri-pagination"><small>{num((page-1)*20+1)}–{num(Math.min(page*20,data.total))} of {num(data.total)} roadmaps</small><div className="actions"><button aria-label="Previous page" disabled={page<=1} onClick={()=>setPage(page-1)}><ChevronLeft/></button><span>Page {page} of {pageCount}</span><button aria-label="Next page" disabled={page>=pageCount} onClick={()=>setPage(page+1)}><ChevronRight/></button></div></div>}
    </section>
    <p className="ri-note">Progress is self-reported, not a verified coding score. Overview totals include retained roadmaps only; filters affect the list, not the overview. Completion dates are first recorded dates, not a complete historical activity log.</p>
    {selected&&<Detail id={selected} api={api} Modal={Modal} close={()=>select(null)}/>}
  </div>;
}
