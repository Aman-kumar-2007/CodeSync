import {useEffect,useRef,useState,useCallback} from "react";
import {ShieldCheck,Search,Users,RefreshCw,UserRound,Clock,Trash2,X,ChevronLeft,ChevronRight} from "lucide-react";
import ConfirmAction from "./ConfirmAction";
const durationLabels={hour:"1 hour",day:"24 hours",week:"7 days",manual:"Until manually revoked"};
const date=v=>v?new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST":"Until revoked";
function Student({row}){return <span className="preview-student">{row.avatar?<img src={row.avatar} alt="" onError={e=>{e.currentTarget.hidden=true}}/>:<span className="preview-avatar"><UserRound size={16}/></span>}<span><b>{row.name||row.username||"Student"}</b><small>{row.username?"@"+row.username:row.uid||row.id}</small></span></span>}
export default function PreviewAccessControls({api,labels,selectedPage}){
 const scopes={global:"Full website maintenance",...labels};
 const [query,setQuery]=useState(""),[results,setResults]=useState([]),[searching,setSearching]=useState(false),[searchError,setSearchError]=useState(""),[picked,pick]=useState([]),[checked,check]=useState([selectedPage]),[duration,setDuration]=useState("day"),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[data,setData]=useState(null),[page,setPage]=useState(1),[revoke,setRevoke]=useState(null),[revokeReason,setRevokeReason]=useState("");
 const [confirmation,setConfirmation]=useState(null);
 const request=useRef(0);
 const load=useCallback(async(p=1)=>{const n=++request.current;try{const r=await api("previewAccess",{page:p});if(n===request.current){setData(r);setPage(p)}}catch(e){if(n===request.current)setError(e.message)}},[api]);
 useEffect(()=>{load();return()=>{request.current++}},[load]);
 useEffect(()=>{let alive=true;setResults([]);setSearchError("");setSearching(false);if(query.trim().length<2)return;setSearching(true);const timer=setTimeout(()=>{api("previewUsers",{search:query.trim()}).then(r=>{if(alive)setResults(r.students||[])}).catch(e=>{if(alive)setSearchError(e.message)}).finally(()=>{if(alive)setSearching(false)})},300);return()=>{alive=false;clearTimeout(timer)}},[api,query]);
 function toggle(id){check(old=>old.includes(id)?old.filter(v=>v!==id):[...old,id])}
 function reviewGrant(e){e.preventDefault();if(busy||!picked.length||!checked.length||reason.trim().length<5)return;setConfirmation({ids:picked.map(p=>p.id),names:picked.map(p=>p.name||p.username),scopes:[...checked],duration,reason:reason.trim()})}
 async function grant(){if(busy||!confirmation)return;const {names,...payload}=confirmation;setConfirmation(null);setBusy(true);setError("");setNotice("");try{const r=await api("grantPreviewAccess",payload);setNotice("Saved "+r.updated+" preview permissions.");pick([]);setReason("");await load(1)}catch(e){setError(e.message)}finally{setBusy(false)}}
 async function revokeGrant(e){e.preventDefault();if(!revoke||busy||revokeReason.trim().length<5)return;setBusy(true);setError("");setNotice("");try{await api("revokePreviewAccess",{uid:revoke.uid,scope:revoke.scope,reason:revokeReason.trim()});setRevoke(null);setRevokeReason("");setNotice("Preview permission revoked.");await load(1)}catch(e){setError(e.message)}finally{setBusy(false)}}
 return <div className="preview-workspace stack">
  <div className="preview-intro"><ShieldCheck/><div><b>Maintenance Preview Access</b><p>Allow selected students to test during maintenance. Each permission is independent of feature controls and account security. Global maintenance still pauses synchronization and background jobs.</p></div></div>
  {error&&<p role="alert" className="v7-error">{error}</p>}{notice&&<p role="status" className="v7-success">{notice}</p>}
  <div className="preview-layout">
   <form className="pm-editor stack" onSubmit={reviewGrant}>
    <h3><Users size={17}/> Grant access</h3>
    <label className="pm-search"><Search/><input aria-label="Find preview students" maxLength={80} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search by name or username"/></label>
    {searchError&&<small role="alert">{searchError}</small>}
    {query.trim().length>=2&&<div className="preview-search-results">{searching?<small>Searching…</small>:results.length?results.map(r=><button key={r.id} type="button" disabled={picked.some(p=>p.id===r.id)||picked.length>=10||busy} onClick={()=>pick(p=>[...p,r])}><Student row={r}/></button>):<small>No eligible students found.</small>}</div>}
    {picked.length>0&&<div className="preview-picks">{picked.map(r=><button type="button" key={r.id} disabled={busy} onClick={()=>pick(p=>p.filter(x=>x.id!==r.id))}>{r.name||r.username}<X size={13}/></button>)}</div>}
    <small>{picked.length}/10 students selected</small>
    <b>Access scope</b><div className="preview-scopes">{Object.entries(scopes).map(([id,name])=><label key={id} className={id==="global"?"preview-global":""}><input type="checkbox" checked={checked.includes(id)} disabled={busy} onChange={()=>toggle(id)}/><span>{name}</span></label>)}</div>
    <small>Full website access bypasses only global maintenance. If a specific page is also paused, select that page too.</small>
    <label className="control-select"><b>Duration</b><select value={duration} onChange={e=>setDuration(e.target.value)} disabled={busy}>{Object.entries(durationLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
    <label className="control-select"><b>Reason for audit log</b><input required minLength={5} maxLength={180} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Example: test roadmap changes" disabled={busy}/></label>
    <button className="primary" disabled={busy||!picked.length||!checked.length||reason.trim().length<5}><ShieldCheck size={16}/> Grant preview access</button>
    <small>Requires verified admin access. Granting the same permission replaces its expiry. Use a dedicated test account where possible.</small>
   </form>
   <section className="stack preview-grants"><div className="row"><div><h3>Granted permissions</h3><small>{data?data.active+" active · "+data.total+" total":"Loading…"}</small></div><button type="button" disabled={busy} onClick={()=>load(page)}><RefreshCw size={16}/> Refresh</button></div>
    {revoke&&<form className="preview-revoke stack" onSubmit={revokeGrant}><b>Revoke {scopes[revoke.scope]} for {revoke.name||revoke.username||"student"}?</b><label>Audit reason<input value={revokeReason} required minLength={5} maxLength={180} onChange={e=>setRevokeReason(e.target.value)}/></label><div className="actions"><button type="button" disabled={busy} onClick={()=>setRevoke(null)}>Cancel</button><button className="primary" disabled={busy||revokeReason.trim().length<5}>Confirm revoke</button></div></form>}
    {data?.grants?.length?data.grants.map(g=><div key={g.uid+g.scope} className="preview-grant"><Student row={g}/><div className="preview-grant-info"><span className={"tag "+(g.status==="active"?"t2":"t3")}>{g.status}</span><b>{scopes[g.scope]}</b><small><Clock size={12}/> {date(g.expires_at)}</small></div><button type="button" aria-label={"Revoke "+scopes[g.scope]+" for "+(g.name||g.username||g.uid)} disabled={busy} onClick={()=>{setRevoke(g);setRevokeReason("")}}><Trash2 size={15}/></button></div>):data?<div className="preview-empty"><ShieldCheck size={25}/><b>No permissions yet</b><p>Select a student and scope to grant preview access.</p></div>:null}
    {!!data&&data.total>25&&<div className="row"><button type="button" disabled={page<=1||busy} onClick={()=>load(page-1)}><ChevronLeft/> Previous</button><small>Page {page} / {Math.ceil(data.total/25)}</small><button type="button" disabled={page*25>=data.total||busy} onClick={()=>load(page+1)}>Next <ChevronRight/></button></div>}
   </section>
  </div>
  {confirmation&&<ConfirmAction title="Confirm preview access" confirmLabel="Grant access" onCancel={()=>setConfirmation(null)} onConfirm={grant}>
   <p>Review these permissions before granting access. Existing matching permissions will be replaced.</p>
   <div className="cs-confirm-summary"><div><small>Students ({confirmation.ids.length})</small><b>{confirmation.names.join(", ")}</b></div><div><small>Access scope</small><b>{confirmation.scopes.map(s=>scopes[s]).join(", ")}</b></div><div><small>Duration</small><b>{durationLabels[confirmation.duration]}</b></div><div><small>Audit reason</small><b>{confirmation.reason}</b></div></div>
  </ConfirmAction>}
 </div>
}
