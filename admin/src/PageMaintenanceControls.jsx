import {useCallback,useEffect,useState} from "react";
import {Wrench,RefreshCw,ShieldCheck} from "lucide-react";
import "./pageMaintenance.css";
const labels={dashboard:"Dashboard",analytics:"Analytics",profile:"Student Profile",leaderboard:"Leaderboard",contests:"Contests",revision:"Smart Revision (all sections)",roadmap:"Smart Learning Roadmap",sheets:"Smart Sheets",syncmate:"SyncMate (page and chatbot)",notifications:"Notifications",settings:"Settings",public_profile:"Public Student Profiles"};
const toLocal=eta=>eta?new Date(Date.parse(eta)+330*60000).toISOString().slice(0,16):"";
const toUtc=eta=>eta?new Date(eta+":00+05:30").toISOString():null;
export default function PageMaintenanceControls({api}){
 const [rows,setRows]=useState(null),[selected,select]=useState("dashboard"),[draft,setDraft]=useState(null),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
 function choose(data,key){const row=data.find(p=>p.page===key);setDraft(row?{...row,eta:toLocal(row.eta)}:null);setReason("");}
 const refresh=useCallback(async()=>{setBusy(true);setError("");setNotice("");try{const r=await api("pageMaintenance");setRows(r.pages);select("dashboard");choose(r.pages,"dashboard")}catch(e){setError(e.message)}finally{setBusy(false)}},[api]);
 useEffect(()=>{refresh()},[refresh]);
 const saved=rows?.find(r=>r.page===selected);
 const dirty=!!(draft&&saved&&(draft.enabled!==saved.enabled||draft.message!==saved.message||draft.eta!==toLocal(saved.eta)));
 const update=(key,value)=>setDraft(d=>({...d,[key]:value}));
 async function save(e){
  e.preventDefault();
  if(!dirty||busy||reason.trim().length<5)return;
  setBusy(true);setError("");setNotice("");
  try{
   const r=await api("savePageMaintenance",{page:selected,enabled:draft.enabled,message:draft.message.trim(),eta:toUtc(draft.eta),revision:saved.revision,reason:reason.trim()});
   setRows(r.pages);choose(r.pages,selected);setNotice(labels[selected]+(draft.enabled?" is now paused.":" maintenance is off."));
  }catch(e){setError(e.message)}finally{setBusy(false)}
 }
 return <section className="panel stack page-maintenance-controls">
  <div className="row"><div><h2><Wrench/> Page maintenance</h2><p>Pause individual student pages without shutting down CodeSync. Admin access and scheduled platform sync stay available.</p></div><button type="button" onClick={refresh} disabled={busy}><RefreshCw/> Refresh</button></div>
  {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {!rows?<p>{busy?"Loading page controls…":"Page maintenance controls unavailable."}</p>:<>
   <div className="pm-grid" aria-label="Student page statuses">{Object.entries(labels).map(([key,label])=>{const row=rows.find(r=>r.page===key);return <button type="button" key={key} disabled={busy||!row} aria-pressed={selected===key} onClick={()=>{if(!dirty||window.confirm("Discard unsaved page changes?")){select(key);choose(rows,key);setNotice("");setError("")}}}><span>{label}</span><small className={row?.enabled?"pm-paused":"pm-available"}>{row?.enabled?"Maintenance on":"Maintenance off"}</small></button>})}</div>
   {draft&&<form className="stack pm-editor" onSubmit={save}>
    <h3>{labels[selected]}</h3>
    <label className="control-toggle"><span><b>Maintenance mode</b><small>On prevents students from opening this page and using its dedicated APIs.</small></span><input type="checkbox" role="switch" checked={draft.enabled} onChange={e=>update("enabled",e.target.checked)} disabled={busy}/></label>
    <label className="control-message"><b>Student message (optional)</b><textarea rows={3} maxLength={500} value={draft.message} onChange={e=>update("message",e.target.value)} placeholder="We are improving this page. Please check back soon." disabled={busy}/><small>{draft.message.length}/500 characters — publicly visible when maintenance is on.</small></label>
    <label className="control-select"><b>Estimated recovery (optional, IST)</b><input type="datetime-local" min="2000-01-01T05:30" max="2100-01-01T05:30" value={draft.eta} onChange={e=>update("eta",e.target.value)} disabled={busy}/><small>Informational only. Turn maintenance off manually when ready.</small></label>
    <label className="control-select"><b>Reason for audit log</b><input required minLength={5} maxLength={180} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Why this page is changing" disabled={busy}/></label>
    <div className="actions"><button type="button" disabled={!dirty||busy} onClick={()=>choose(rows,selected)}>Discard</button><button className="primary" disabled={!dirty||busy||reason.trim().length<5}><ShieldCheck/> {draft.enabled?"Save maintenance":"Save availability"}</button></div>
    <small>Requires fresh MFA. Existing feature controls and global maintenance take priority. Shared account/data operations remain available to other pages.</small>
   </form>}
  </>}
 </section>
}
