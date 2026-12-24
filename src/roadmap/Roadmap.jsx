import {useEffect,useRef,useState} from "react";
import {ArrowRight, ArrowUpRight, BookOpen, Brain, CalendarDays, Check, CheckCircle2, ChevronRight, Circle, Clock3, Code2, Compass, GitBranch, GraduationCap, Layers, ListChecks, Map, Plus, RefreshCw, Route, Settings2, Sparkles, Target, Trophy, X, Trash2, Server, Monitor, Bell, AlertCircle, LoaderCircle} from "lucide-react";
import {roadmapRequest} from "./api";
import {labels,milestones,statuses,summarize,nextTopic,humanDate,workload} from "./model";
import {toast,confirmAction} from "../feedback/store";
import {useSiteControls} from "../lib/SiteControls";
import CodeSyncLoader from "../components/CodeSyncLoader";
import "./roadmap.css";
const icons={dsa:Code2,cp:Trophy,frontend:Monitor,backend:Server,fullstack:Layers,custom:Route};
const defaultSettings={title:"",daily_goal:1,weekly_goal:5,target_date:null,reminders:false};
const safeLink=url=>typeof url==="string"&&url.startsWith("https://");
function Bar({n,total,label}){
 const percent=Math.min(100,total?Math.round(n/total*100):0);
 return <div className="lr-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}><span style={{width:percent+"%"}}/></div>;
}
function PlanDialog({mode,tracks,initial,close,save,busy,today}){
 const ref=useRef(null), [track,setTrack]=useState(initial?.track||mode.track||"dsa"),[level,setLevel]=useState(initial?.level||"beginner");
 const [form,setForm]=useState(()=>initial?Object.fromEntries(Object.keys(defaultSettings).map(k=>[k,initial[k]])):{...defaultSettings,title:tracks.find(t=>t.id===(mode.track||"dsa"))?.title||""});
 const [topics,setTopics]=useState("");
 const [error,setError]=useState("");
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return()=>{if(dialog.open)dialog.close()}},[]);
 const change=(k,v)=>setForm(f=>({...f,[k]:v}));
 const selectTrack=id=>{setTrack(id);change("title",tracks.find(t=>t.id===id)?.title||"My learning roadmap")};
 async function submit(e){
  e.preventDefault();setError("");
  try{
   const payload=initial?{...form,id:initial.id,version:initial.version}:{...form,track,level,...(track==="custom"?{topics:topics.split("\n").map(t=>t.trim()).filter(Boolean)}:{})};
   if(!await save(initial?"settings":"create",payload)){setError("Another request is in progress. Please retry.");return;}
   close();
  }catch(e){setError(e.message)}
 }
 return <dialog ref={ref} className="lr-dialog" aria-labelledby="lr-dialog-title" onCancel={e=>{e.preventDefault();if(!busy)close()}}>
   <form onSubmit={submit} aria-busy={busy}>
    <div className="lr-dialog-head"><div className="lr-dialog-heading"><span className="lr-dialog-mark">{initial?<Settings2 size={20}/>:<Sparkles size={20}/>}</span><div><h2 id="lr-dialog-title">{initial?"Roadmap settings":"Build your learning roadmap"}</h2><p>{initial?"Adjust targets without losing progress.":"Choose a track, your experience and a manageable pace."}</p></div></div><button type="button" className="lr-icon" aria-label="Close" onClick={close} disabled={busy}><X/></button></div>
    <div className="lr-dialog-body"><fieldset className="lr-dialog-fields" disabled={busy}>
    {!initial&&<><fieldset><legend>Learning track</legend><div className="lr-track-picker">{[...tracks,{id:"custom",title:"Custom roadmap"}].map(t=>{const Icon=icons[t.id];return <button key={t.id} type="button" aria-pressed={track===t.id} onClick={()=>selectTrack(t.id)}><Icon size={18}/>{labels[t.id]}</button>})}</div></fieldset>
    </>}
    <div className="lr-form-grid lr-name-grid">
    {!initial&&<label>Current level<select value={level} onChange={e=>setLevel(e.target.value)}><option value="beginner">Beginner — learn foundations</option><option value="intermediate">Intermediate — build confidence</option><option value="advanced">Advanced — faster pace and challenges</option></select></label>}
    <label>Roadmap name<input required maxLength={80} value={form.title} onChange={e=>change("title",e.target.value)}/></label>
    </div>
    {!initial&&track==="custom"&&<label>Topics (one per line)<textarea value={topics} onChange={e=>setTopics(e.target.value)} rows={5} maxLength={4800} required placeholder={"Java basics\nObject-oriented programming\nSpring Boot REST API"}/><small>{topics.split("\n").filter(t=>t.trim()).length}/40 topics</small></label>}
    <div className="lr-form-grid">
     <label>Topics per day<select value={form.daily_goal} onChange={e=>change("daily_goal",Number(e.target.value))}>{[1,2,3,4,5].map(n=><option key={n}>{n}</option>)}</select></label>
     <label>Topics per week<input type="number" min={1} max={25} required value={form.weekly_goal} onChange={e=>change("weekly_goal",Number(e.target.value))}/></label>
    </div>
    <label>Target date (optional)<input type="date" min={today} value={form.target_date||""} onChange={e=>change("target_date",e.target.value||null)}/></label>
    <label className="lr-switch"><Bell size={18}/><span>Daily in-app reminder <small>After 7 PM IST, if your daily goal is incomplete.</small></span><input type="checkbox" checked={form.reminders} onChange={e=>change("reminders",e.target.checked)}/></label>
    </fieldset></div>
    <div className="lr-dialog-footer">
     {error&&<div role="alert" className="lr-dialog-error"><AlertCircle size={18}/><span>{error}</span></div>}
     {busy?<p className="lr-dialog-hint" role="status">{initial?"Saving your settings…":"Gemini is preparing your learning path. This may take up to a minute."}</p>:!initial&&<p className="lr-dialog-hint"><Sparkles size={15}/> AI personalizes your path. Topic lessons generate when opened.</p>}
     <div className="lr-dialog-actions"><button type="button" className="lr-secondary" onClick={close} disabled={busy}>Cancel</button><button type="submit" className="lr-primary" disabled={busy}>{busy?<LoaderCircle className="lr-dialog-spin" size={18}/>:initial?<Check size={17}/>:<Sparkles size={17}/>} {busy?(initial?"Saving…":"Generating…"):initial?"Save changes":"Generate roadmap"}{!busy&&!initial&&<ArrowRight size={17}/>}</button></div>
    </div>
   </form>
 </dialog>;
}
function TopicDetails({step,plan,evidence,busy,mutate,go}){
 const [importing,setImporting]=useState(false), [result,setResult]=useState("");
 const [lesson,setLesson]=useState(null),[loading,setLoading]=useState(false),[lessonError,setLessonError]=useState("");
 const requestId=useRef(0);
 async function loadLesson(){
  const seq=++requestId.current;
  setLoading(true);setLessonError("");
  try{const r=await roadmapRequest("material",{id:plan.id,version:plan.version,step:step.id});if(seq===requestId.current)setLesson(r.content)}
  catch(e){if(seq===requestId.current)setLessonError(e.message)}
  finally{if(seq===requestId.current)setLoading(false)}
 }
 useEffect(()=>{setLesson(null);setLessonError("");const timer=step.ai?setTimeout(loadLesson,180):null;return()=>{clearTimeout(timer);requestId.current++}},[plan.id,step.id]);
 const resources=lesson?.resources||step.resources,problems=lesson?.problems||step.problems;
 useEffect(()=>{setResult("")},[step.id,plan.id]);
 const matched=problems.filter(p=>evidence?.matched?.includes(p.url.replace(/\/$/,""))).length;
 async function send(){
  setImporting(true);setResult("");
  try{const data=await roadmapRequest("revision",{id:plan.id,version:plan.version,step:step.id});setResult(data.added+" added · "+(data.total-data.added)+" already in library");toast.success("Practice questions added to Smart Revision.");}
  catch(e){setResult(e.message);toast.error(e.message)}
  finally{setImporting(false)}
 }
 return <section className="lr-card lr-detail">
  <button className="lr-text-button lr-back-path" onClick={()=>document.getElementById("lr-learning-path")?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"})}>Back to learning path</button>
  <div className="lr-detail-top"><span className={"lr-state "+step.status}>{statuses[step.status]}</span><span className="lr-muted lr-inline"><Clock3 size={14}/>{workload(step.minutes)} estimated</span></div>
  <h2>{step.title}</h2><p className="lr-topic-task">{step.task}</p>
  {step.tags.length>0&&<div className="lr-tags">{step.tags.map(t=><span key={t}>{t}</span>)}</div>}
  {step.ai&&loading&&<div className="lr-detail-part" role="status"><CodeSyncLoader label="Preparing your AI lesson…" compact/></div>}
  {step.ai&&lessonError&&<div className="lr-detail-part"><p role="alert" className="lr-error">{lessonError}</p><button className="lr-secondary" disabled={loading} onClick={loadLesson}><RefreshCw size={16}/> Retry lesson</button></div>}
  {lesson&&<>
    <div className="lr-detail-part"><h3><ListChecks size={17}/> Key concepts</h3><ul className="lr-ai-list">{lesson.subtopics.map(t=><li key={t}>{t}</li>)}</ul></div>
    <div className="lr-detail-part"><h3><BookOpen size={17}/> AI learning articles</h3>{lesson.articles.map(a=><details className="lr-ai-detail" key={a.title}><summary>{a.title}</summary><p>{a.body}</p></details>)}</div>
    <div className="lr-detail-part"><h3><GraduationCap size={17}/> Step-by-step tutorials</h3>{lesson.tutorials.map(a=><details className="lr-ai-detail" key={a.title}><summary>{a.title}</summary><p>{a.body}</p></details>)}</div>
  </>}
  {resources.length>0&&<div className="lr-detail-part"><h3><BookOpen size={17}/> Learn</h3>{resources.filter(r=>safeLink(r.url)).map(r=><a key={r.url} className="lr-link-row" href={r.url} target="_blank" rel="noopener noreferrer"><span>{r.label}{r.kind&&<small>{r.kind}</small>}</span><ArrowUpRight size={16}/></a>)}</div>}
  {problems.length>0&&<div className="lr-detail-part"><h3><Code2 size={17}/> Practice</h3>{problems.filter(p=>safeLink(p.url)).map(p=><a key={p.url} className="lr-link-row" href={p.url} target="_blank" rel="noopener noreferrer"><span>{p.title}<small>{p.platform} · {p.difficulty}</small></span><ArrowUpRight size={16}/></a>)}
   {evidence?.available&&<small className="lr-muted">{matched}/{problems.length} already in your revision library (not verified solves).</small>}
   <button className="lr-secondary lr-wide" disabled={busy||importing} onClick={send}><Brain size={17}/>{importing?"Adding…":"Add to Smart Revision"}</button>
   {result&&<p role="status" className="lr-muted">{result}</p>}
   <button className="lr-text-button" onClick={()=>go("Smart Revision · Question Library")}>Open revision library <ChevronRight size={15}/></button>
  </div>}
  {lesson&&<><div className="lr-detail-part"><h3><Code2 size={17}/> Original practice exercises ({lesson.exercises.length})</h3><p className="lr-muted">AI-generated tasks, separate from platform problems and verified solves.{!problems.length&&["dsa","cp"].includes(plan.track)?" No matching platform problems were verified for this lesson.":""}</p>{lesson.exercises.map(p=><details className="lr-ai-detail" key={p.title}><summary>{p.title}<small className="lr-ai-difficulty">{p.difficulty}</small></summary><p>{p.task}</p></details>)}</div><div className="lr-detail-part"><h3><Layers size={17}/> Stage project / challenge</h3><p className="lr-topic-task">{lesson.project}</p><small className="lr-muted">AI learning material may contain mistakes; check references and test your work.</small></div></>}
  <div className="lr-detail-part lr-topic-controls"><h3><ListChecks size={17}/> Record your progress</h3><div className="lr-status-actions">
   {Object.entries(statuses).map(([key,label])=><button key={key} className={step.status===key?"selected":""} aria-pressed={step.status===key} disabled={busy||importing||step.status===key} onClick={()=>mutate("progress",{id:plan.id,version:plan.version,step:step.id,status:key})}>{key==="done"?<Check/>:key==="doing"?<Clock3/>:<Circle/>}{label}</button>)}
  </div><small>Mark complete after learning and practice. Roadmap progress is self-reported, not a verified score.</small></div>
 </section>;
}
export default function Roadmap({go}){
 const flags=useSiteControls(),[data,setData]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false),[selected,setSelected]=useState(null),[topic,setTopic]=useState(null),[modal,setModal]=useState(null),[filter,setFilter]=useState("all");
 const guard=useRef(false),generation=useRef(0);
 async function load(){
  if(guard.current)return;
  const id=++generation.current;setError("");
  try{const next=await roadmapRequest();if(id!==generation.current)return;setData(next);setSelected(old=>next.plans.some(p=>p.id===old)?old:next.plans[0]?.id||null)}
  catch(e){if(id===generation.current)setError(e.message)}
 }
 useEffect(()=>{if(flags.smart_revision)load();return()=>{generation.current++}},[flags.smart_revision]);
 async function mutate(op,payload,fromDialog=false){
  if(guard.current)return false;
  guard.current=true;setBusy(true);setError("");generation.current++;
  try{
   const state=await roadmapRequest(op,payload);
   setData(old=>({...old,...state}));
   if(op==="create"){setSelected(state.selected);setTopic(null);setFilter("all")}
   if(op==="delete"){setSelected(state.plans[0]?.id||null);setTopic(null)}
   if(op==="progress"){
    const won=(state.milestones||[]).filter(b=>!data.milestones.some(old=>old.badge===b.badge));
    toast.success(won.length?"Learning milestone unlocked!":"Learning progress saved.",{celebrate:won.length>0});
    window.dispatchEvent(new Event("codesync:inbox-changed"));
   }else toast.success(op==="delete"?"Roadmap removed.":op==="create"?"Your learning roadmap is ready.":"Roadmap settings saved.");
   return true;
  }catch(e){if(fromDialog)throw e;setError(e.message);toast.error(e.message);return false}
  finally{guard.current=false;setBusy(false)}
 }
 const plan=data?.plans.find(p=>p.id===selected)||data?.plans[0];
 const rec=plan&&nextTopic(plan,data.evidence);
 const step=plan&&(plan.steps.find(s=>s.id===topic)||rec?.step||plan.steps[0]);
 const stats=plan&&summarize(plan,data.today,data.week_start);
 const phases=plan?[...new Set(plan.steps.map(s=>s.phase))]:[];
 const verified=data?.evidence?.platforms||[];
 const suggested=verified.some(a=>a.platform==="CODEFORCES"&&Number(a.rating)>0)?"cp":verified.some(a=>["LEETCODE","GFG"].includes(a.platform)&&Number(a.problems)>0)?"dsa":verified.some(a=>a.platform==="GITHUB")?"frontend":"dsa";
 const jumpToTopic=id=>{
   setTopic(id);
   if(window.matchMedia("(max-width: 760px)").matches)requestAnimationFrame(()=>document.getElementById("lr-topic-panel")?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"}));
 };
 function choosePlan(id){setSelected(id);setTopic(null);setFilter("all")}
 async function remove(){
  if(await confirmAction("Delete this roadmap and its current progress? Earned learning milestones are retained.",{title:"Delete roadmap",confirmLabel:"Delete",danger:true}))await mutate("delete",{id:plan.id,version:plan.version});
 }
 if(!flags.smart_revision)return <div className="lr-shell"><section className="lr-card lr-empty"><AlertCircle/><h2>Learning tools are temporarily paused</h2><p>Your saved roadmap progress is retained.</p></section></div>;
 if(!data&&!error)return <CodeSyncLoader label="Loading your learning roadmap"/>;
 if(!data)return <div className="lr-shell"><section className="lr-card lr-empty"><AlertCircle/><h2>Could not load your roadmap</h2><p role="alert">{error}</p><button className="lr-primary" onClick={load}><RefreshCw/> Retry</button></section></div>;
 return <main className="lr-shell">
  <section className="lr-hero">
   <div className="lr-hero-content"><span className="lr-kicker"><Compass size={17}/> Smart Learning Roadmap</span><h1>{plan?plan.title:"Build skills, one step at a time."}</h1><p>{plan?labels[plan.track]+" · "+plan.level+" level · "+stats.percent+"% complete": "Follow a personalized learning path, practice the right problems and track your progress."}</p>
    <div className="lr-hero-actions"><button className="lr-primary" disabled={data.plans.length>=5||busy} onClick={()=>setModal({track:suggested})}><Plus size={18}/> New roadmap</button>{plan&&<button className="lr-secondary" disabled={busy} onClick={()=>setModal({edit:true})}><Settings2 size={17}/> Plan settings</button>}<button className="lr-icon lr-hero-refresh" disabled={busy} onClick={load} aria-label="Refresh roadmap" title="Refresh roadmap"><RefreshCw size={18}/></button></div>
   </div>
   {plan?<div className="lr-orbit" style={{"--lr-percent":stats.percent+"%"}} aria-label={stats.percent+" percent complete"}><div><strong>{stats.percent}%</strong><small>{stats.completed}/{plan.steps.length} topics</small></div></div>:<div className="lr-hero-icon"><Route/></div>}
  </section>
  {error&&<div className="lr-message" role="alert"><AlertCircle size={18}/><span>{error}</span><button className="lr-secondary" disabled={busy} onClick={load}>Refresh</button></div>}
  {!plan&&verified.length>0&&<section className="lr-card lr-profile-signal"><div><h2><Compass size={18}/> Starting point</h2><p>Based on connected account snapshots, try {labels[suggested]}. This does not mark any topic complete.</p></div><div className="lr-tags">{verified.map(a=><span key={a.platform}>{a.platform} · {a.platform==="GITHUB"?(a.contributions??"—")+" recorded contributions":a.platform==="CODEFORCES"?(a.rating??"—")+" rating":(a.problems??"—")+" solved"}</span>)}</div></section>}
  {!plan?<section className="lr-discover"><div className="lr-section-title"><h2>Choose your learning track</h2><p>Each guided track includes learning objectives and an actionable path.</p></div><div className="lr-track-grid">{[...data.tracks,{id:"custom",title:"Create your own",description:"Design a path for any skill",topics:null}].map(t=>{const Icon=icons[t.id];return <button className="lr-card lr-discover-card" key={t.id} onClick={()=>setModal({track:t.id})}><span className={"lr-track-icon lr-"+t.id}><Icon/></span><h3>{t.title}</h3><p>{t.description}</p><span className="lr-discover-bottom">{t.id==="custom"?"Up to 40 custom topics":"Personalized AI path"}<ArrowRight size={18}/></span></button>})}</div></section>:<>
   <section className="lr-plan-tabs" aria-label="Your roadmaps">{data.plans.map(p=>{const Icon=icons[p.track];return <button key={p.id} aria-pressed={p.id===plan.id} onClick={()=>choosePlan(p.id)}><Icon size={17}/><span>{p.title}</span></button>})}<small>{data.plans.length}/5 plans</small></section>
   <section className="lr-metrics">
    {[[Target,"Today's target",stats.daily,plan.daily_goal],[CalendarDays,"Weekly target",stats.weekly,plan.weekly_goal]].map(([Icon,label,n,total])=><div className="lr-card lr-metric" key={label}><span className="lr-metric-icon"><Icon/></span><div><small>{label}</small><strong>{n}<span> / {total}</span></strong><Bar n={n} total={total} label={label}/></div></div>)}
    <div className="lr-card lr-metric"><span className="lr-metric-icon"><Clock3/></span><div><small>Remaining workload</small><strong>{workload(stats.remaining)}</strong><small>Estimated study time</small></div></div>
    <div className="lr-card lr-metric"><span className="lr-metric-icon"><GraduationCap/></span><div><small>{stats.percent===100?"Roadmap status":"Estimated finish"}</small><strong className="lr-date-value">{stats.percent===100?"Completed":humanDate(stats.finish)}</strong><small>{plan.target_date?"Target: "+humanDate(plan.target_date):"Based on your goal pace"}</small>{stats.percent<100&&plan.target_date&&stats.finish>plan.target_date&&<small className="lr-warning">Pace may miss target</small>}</div></div>
   </section>
   <section className="lr-next lr-card"><span className="lr-next-icon"><Sparkles/></span><div><small>{rec?"Recommended next step":"Learning path completed"}</small><h2>{rec?.step.title||"Great work — you've completed every topic."}</h2><p>{rec?.reason||"Revisit weak topics or create your next roadmap."}</p></div>{rec&&<button className="lr-primary" onClick={()=>{setTopic(rec.step.id);setFilter("all");requestAnimationFrame(()=>document.getElementById("lr-topic-panel")?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"nearest"}))}}>Continue <ArrowRight size={16}/></button>}</section>
   <div className="lr-content">
    <section className="lr-card lr-path" id="lr-learning-path"><div className="lr-path-header"><div><h2><Map size={20}/> Learning path</h2><p>Choose a topic to see resources, practice and progress.</p></div><select aria-label="Filter learning path" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All topics</option><option value="todo">Not started</option><option value="doing">In progress</option><option value="done">Completed</option></select></div>
     {phases.map(phase=>{const group=plan.steps.filter(s=>s.phase===phase),visible=group.filter(s=>filter==="all"||s.status===filter);if(!visible.length)return null;return <div className="lr-phase" key={phase}><div className="lr-phase-head"><h3>{phase}</h3><small>{group.filter(s=>s.status==="done").length}/{group.length}</small></div><div className="lr-timeline">{visible.map(s=>{const State=s.status==="done"?CheckCircle2:s.status==="doing"?Clock3:Circle;return <button key={s.id} className={"lr-node "+s.status+(step?.id===s.id?" selected":"")} aria-pressed={step?.id===s.id} onClick={()=>jumpToTopic(s.id)}><span className="lr-node-dot"><State size={19}/></span><span className="lr-node-card"><span><b>{s.title}</b><small>{workload(s.minutes)} · {s.ai?"AI lesson":s.problems.length? s.problems.length+" practice questions":statuses[s.status]}</small></span><ChevronRight size={16}/></span></button>})}</div></div>})}
     {!plan.steps.some(s=>filter==="all"||s.status===filter)&&<p className="lr-muted">No topics with this status.</p>}
    </section>
    <div id="lr-topic-panel"><TopicDetails key={plan.id+":"+step.id} step={step} plan={plan} evidence={data.evidence} busy={busy} mutate={mutate} go={go}/></div>
   </div>
   <section className="lr-card lr-milestones"><div className="lr-section-title"><h2><Trophy size={19}/> Learning milestones</h2><p>Earned through guided roadmap activity; separate from verified coding badges.</p></div>{flags.achievements?<div className="lr-milestone-grid">{Object.entries(milestones).map(([id,m])=>{const earned=data.milestones.find(x=>x.badge===id);return <div key={id} className={"lr-milestone "+(earned?"earned":"")}><span className="lr-milestone-icon">{earned?<Trophy/>:<Target/>}</span><div><b>{m.title}</b><p>{m.description}</p><small>{earned?"Earned":"Not yet earned"}</small></div></div>})}</div>:<p>Learning achievements are paused.</p>}</section>
   <footer className="lr-footer"><p>Goals use IST dates and Monday-start weeks. Reopening a topic does not count it twice. AI generates the curriculum and topic lessons; next-step recommendations use available revision history. Roadmap progress does not change verified rankings.</p><button className="lr-danger" disabled={busy} onClick={remove}><Trash2 size={16}/> Delete roadmap</button></footer>
  </>}
  {modal&&<PlanDialog mode={modal} tracks={data.tracks} initial={modal.edit?plan:null} close={()=>setModal(null)} save={(op,payload)=>mutate(op,payload,true)} busy={busy} today={data.today}/>}
 </main>;
}
