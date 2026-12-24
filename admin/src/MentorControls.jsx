import {useCallback,useEffect,useState} from "react";
import {Bot,RefreshCw,ShieldCheck} from "lucide-react";
export default function MentorControls({api}){
 const [data,setData]=useState(null),[draft,setDraft]=useState(null),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{setBusy(true);setError("");try{const result=await api("mentorSettings");setData(result);setDraft(result)}catch(e){setError(e.message)}finally{setBusy(false)}},[api]);
 useEffect(()=>{refresh()},[refresh]);
 const update=(key,value)=>setDraft(d=>({...d,[key]:value}));
 async function save(e){e.preventDefault();setBusy(true);setError("");setNotice("");try{const result=await api("saveMentorSettings",{enabled:draft.enabled,daily_messages:draft.daily_messages,daily_calls:draft.daily_calls,shared_calls:draft.shared_calls,revision:data.revision,reason:reason.trim()});setData(result);setDraft(result);setReason("");setNotice("AI Mentor settings saved.")}catch(e){setError(e.message)}finally{setBusy(false)}}
 const today=data?.days?.find(d=>d.day===data.today)||{calls:0,messages:0,completed:0};
 return <section className="panel stack"><div className="row"><div><h2><Bot/> AI Mentor</h2><p>Separate student chat limits and aggregate usage. Private conversations are not visible to admins.</p></div><button onClick={refresh} disabled={busy}><RefreshCw/> Refresh</button></div>
 {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
 {!draft?<p>{busy?"Loading AI Mentor controls…":"Apply the AI Mentor migration to enable controls."}</p>:<>
 <div className="control-overview"><div><small>Students today</small><b>{data.activeStudents}</b></div><div><small>Messages / completed</small><b>{today.messages} / {today.completed}</b></div><div><small>Provider calls today</small><b>{today.calls} / {data.shared_calls}</b></div></div>
 <form className="stack" onSubmit={save}><label className="control-toggle"><span><b>Enable AI Mentor</b><small>Allow new chat responses. Paused students retain access to their history. Requires recent MFA.</small></span><input type="checkbox" role="switch" checked={draft.enabled} onChange={e=>update("enabled",e.target.checked)}/></label>
 <div className="control-grid">{[["daily_messages","Messages per student / IST day",50],["daily_calls","Provider calls per student / IST day",150],["shared_calls","Shared provider calls / IST day",2000]].map(([k,label,max])=><label key={k} className="control-select"><b>{label}</b><input aria-label={label} type="number" min={1} max={max} required value={draft[k]} onChange={e=>update(k,Number(e.target.value))}/></label>)}</div>
 <small>Every admitted message and every provider retry counts. Limits are independent of Roadmap AI.</small><input aria-label="Reason for AI Mentor settings change" required minLength={5} maxLength={180} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Reason for audit log"/><button className="primary" disabled={busy||reason.trim().length<5||draft.daily_calls<draft.daily_messages}><ShieldCheck/> Save AI Mentor settings</button></form>
 <h3>Last 7 days (IST)</h3><div style={{overflowX:"auto"}}><table><thead><tr><th>Date</th><th>Messages</th><th>Completed</th><th>Provider calls</th></tr></thead><tbody>{data.days.length?data.days.map(d=><tr key={d.day}><td>{d.day}</td><td>{d.messages}</td><td>{d.completed}</td><td>{d.calls}</td></tr>):<tr><td colSpan="4">No usage yet.</td></tr>}</tbody></table></div></>}
 </section>
}
