import React,{useEffect,useState} from "react";
import OwnershipTransfer from "./OwnershipTransfer";
import {yearLabel} from "../../src/utils/academicStages";
import {ShieldCheck,ShieldAlert,RefreshCw,Database,FileDown,KeyRound,UserCog,History,LockKeyhole,Check,ExternalLink,Archive,ScanLine,UserRound} from "lucide-react";
const stamp=v=>v?new Date(v).toLocaleString("en-IN"):"—";
function downloadJson(data,name){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));
 const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
function useAction(){
 const [busy,lock]=useState(false),[error,err]=useState(""),[notice,msg]=useState("");
 async function run(fn){lock(true);err("");msg("");try{await fn(msg)}catch(e){err(e.message||"Request failed")}finally{lock(false)}}
 return {busy,error,notice,run}
}
function Message({state}){return <>{state.error&&<p className="v7-error" role="alert">{state.error}</p>}{state.notice&&<p className="v7-success" role="status">{state.notice}</p>}</>}
export function RestrictionDialog({Modal,ids,suspended,api,close,onDone}){
 const [reason,setReason]=useState(""),state=useAction();
 return <Modal title={suspended?"Suspend student access":"Reactivate student access"} close={()=>!state.busy&&close()}>
 <form className="stack" onSubmit={e=>{e.preventDefault();state.run(async()=>{const r=await api("studentRestrict",{ids,suspended,reason});onDone(r.updated);close()})}}>
 <div className={"v7-callout "+(suspended?"v7-warning":"")}><ShieldAlert/><div><b>{ids.length} selected {ids.length===1?"student":"students"}</b><p>{suspended?"Protected student API access and syncs stop; accounts and coding history are retained. Paired import devices are revoked.":"Students regain CodeSync access. External import devices may need pairing again."}</p></div></div>
 <label style={{display:"flex",flexDirection:"column",alignItems:"stretch",gap:8,width:"100%"}}>Reason for audit log<textarea style={{display:"block",width:"100%",minWidth:0,boxSizing:"border-box",minHeight:96,resize:"vertical",padding:"12px 14px",border:"1px solid var(--edge)",borderRadius:12,background:"var(--soft)",color:"inherit",font:"inherit"}} rows={3} value={reason} required minLength={5} maxLength={200} onChange={e=>setReason(e.target.value)} placeholder="Explain why this action is required"/></label>
 <Message state={state}/><div className="actions"><button type="button" disabled={state.busy} onClick={close}>Cancel</button><button className="primary" disabled={state.busy||reason.trim().length<5}>{state.busy?"Applying…":suspended?"Confirm suspension":"Confirm reactivation"}</button></div>
 </form></Modal>
}
export function StudentOperations({uid,api,Modal,Table,onRefresh,superuser}){
 const [data,setData]=useState(null),[loadError,err]=useState(""),[revision,reload]=useState(0),[restrict,setRestrict]=useState(null),[sync,setSync]=useState(false),[deletion,setDeletion]=useState(false),[typed,setTyped]=useState(""),[reason,note]=useState(""),state=useAction();
 useEffect(()=>{let active=true;setData(null);err("");api("studentDetails",{uid}).then(v=>active&&setData(v)).catch(e=>active&&err(e.message));return()=>{active=false}},[uid,revision]);
 const refresh=()=>{reload(i=>i+1);onRefresh()};
 if(loadError)return <p role="alert">{loadError}</p>;
 if(!data)return <p>Checking account access…</p>;
 const academic=data.academics;
 return <section className="student-detail-account stack">
 <div className="v7-card stack">
 <div className="student-academic-identity">
 {academic?.avatar?<img src={academic.avatar} alt="" onError={e=>{e.currentTarget.hidden=true}}/>:<span className="student-academic-avatar"><UserRound size={22}/></span>}
 <div><h2>{academic?.name||"Student profile"}</h2><small>Academic details · self-reported</small></div>
 </div>
 {academic?<dl className="student-academic-grid">{[["Institution",academic.college],["Degree / program",academic.degree],["Branch / major",academic.branch],["Academic stage",yearLabel(academic.academicYear)],["Graduation year",academic.graduationYear],["Bio",academic.bio]].map(([label,value])=><div key={label} className={label==="Institution"||label==="Bio"?"student-academic-wide":""}><dt>{label}</dt><dd>{value||"Not set"}</dd></div>)}</dl>:<p>Academic details have not been provided.</p>}
 </div>
 <div className="v7-card stack">
 <div className="row"><h2>Account management</h2><span className={"tag "+(data.suspended?"t3":"t2")}>{data.suspended?"Suspended":"Active"}</span></div>
 {data.restriction&&<div className="v7-callout v7-warning"><ShieldAlert/><div><b>{stamp(data.restriction.at)}</b><p>{data.restriction.reason}</p></div></div>}
 <div className="actions"><button onClick={()=>setRestrict(!data.suspended)}>{data.suspended?<Check/>:<LockKeyhole/>}{data.suspended?"Reactivate":"Suspend"}</button><button disabled={data.suspended} onClick={()=>{setSync(true);note("")}}><RefreshCw/> Sync student</button></div>
 {superuser&&data.suspended&&<button onClick={()=>{setDeletion(true);setTyped("");note("")}}>Request deletion review</button>}
 <Message state={state}/>
 <h3>Connected platforms</h3>
 <div className="student-platform-grid">{data.platforms.length?data.platforms.map(r=><div key={r.platform}><small>{r.platform}</small><b>{r.username}</b><span className={"tag "+(r.verification_status==="VERIFIED"?"t2":"")}>{r.verification_status}</span></div>):<p>No connected platforms.</p>}</div>
 <details className="student-action-history"><summary>Recent account actions ({data.history.length})</summary><Table headers={["Action","Date","Reason"]} rows={data.history.map(r=>[r.action.replaceAll("_"," ").toLowerCase(),stamp(r.at_time),r.reason||"—"])}/></details>
 </div>
 {restrict!==null&&<RestrictionDialog Modal={Modal} ids={[uid]} suspended={restrict} api={api} close={()=>setRestrict(null)} onDone={refresh}/>}
 {deletion&&<Modal title="Request account deletion review" close={()=>!state.busy&&setDeletion(false)}><form className="stack" onSubmit={e=>{e.preventDefault();state.run(async msg=>{await api("studentDeletionReview",{uid,confirm:typed,reason});msg("Deletion review recorded. No account data was removed.");setDeletion(false);refresh()})}}><p>This logs a request for manual review. A Super Admin must verify dependencies, legal retention and a usable backup before permanently deleting an Auth account.</p><small>Student ID: {uid}</small><label>Type student ID<input required value={typed} onChange={e=>setTyped(e.target.value)}/></label><label>Reason<textarea required minLength={5} maxLength={200} value={reason} onChange={e=>note(e.target.value)}/></label><Message state={state}/><button className="primary" disabled={state.busy||typed!==uid||reason.trim().length<5}>Record deletion review</button></form></Modal>}
 {sync&&<Modal title="Request a student sync" close={()=>!state.busy&&setSync(false)}><form className="stack" onSubmit={e=>{e.preventDefault();state.run(async(msg)=>{const r=await api("studentSync",{uid,reason});msg(r.accepted?`Sync completed: ${r.synced} successful, ${r.failed} failed.`:`Sync not admitted: ${String(r.reason||"busy").replaceAll("_"," ")}.`);setSync(false);refresh()})}}><p>This uses the student's existing hourly and daily sync quota. It might take up to a minute.</p><label>Reason<textarea required minLength={5} maxLength={200} value={reason} onChange={e=>note(e.target.value)}/></label><Message state={state}/><button className="primary" disabled={state.busy||reason.trim().length<5}>{state.busy?"Syncing…":"Request sync"}</button></form></Modal>}
 </section>
}
const findings={
 orphan_users:["Deleted account records","Public user rows without a live Auth account. Review dependencies before removal."],
 orphan_activity:["Orphan coding activity","Daily activity whose Auth user no longer exists. Eligible for limited quarantine."],
 orphan_platforms:["Orphan platform connections","Connections without a live Auth account. Review before changing."],
 duplicate_handles:["Duplicate verified handles","Same provider handle linked to multiple users. Possible shared accounts; not proof of abuse."],
 missing_profiles:["Missing student profiles","Students without a profile row. May be onboarding."],
 missing_stats:["Missing platform statistics","Verified connections without a statistics row. Check Sync monitor."],
 negative_activity:["Invalid activity counters","Recorded activity contains a negative counter."]
};
export function Integrity({data,api,Modal,Table}){
 const [report,setReport]=useState(data),[selected,pick]=useState(null),[confirm,setConfirm]=useState(""),[reason,note]=useState(""),state=useAction();
 const [scanBusy,setScanBusy]=useState(false),[scanError,setScanError]=useState("");
 const scanning=React.useRef(false);
 const orphan=report.issues.find(r=>r.key==="orphan_activity")?.count;
 const unavailable=report.issues.filter(r=>r.status==="unavailable"||r.count===null).length;
 const needsReview=report.issues.filter(r=>r.count>0).length;
 async function scan(){
   if(scanning.current)return;
   scanning.current=true;setScanBusy(true);setScanError("");pick(null);
   try{
     const next=await api("integrity");
     if(!Array.isArray(next?.issues)||!Array.isArray(next?.cleanup))throw Error("Invalid scan response. Please retry.");
     setReport(next);
   }catch(e){setScanError(e.message||"Scan failed. Please retry.");}
   finally{scanning.current=false;setScanBusy(false);}
 }
 return <div className="stack v7">
 <section className="panel v7-hero"><div><small>Database integrity</small><h2>{needsReview} {needsReview===1?"check needs":"checks need"} review</h2><p>Last scan {stamp(report.scannedAt)}{unavailable>0?" · "+unavailable+" unavailable":""}</p><button disabled={scanBusy||state.busy} onClick={scan}><ScanLine/> {scanBusy?"Scanning…":"Run scan"}</button></div><Database size={38}/></section>
 {scanError&&<p className="v7-error" role="alert">{scanError} Previous results are retained; run a successful scan before cleanup.</p>}
 {unavailable>0&&<p className="v7-error" role="status">Scan incomplete. Unavailable checks need database review and are not marked clear.</p>}
 <div className="v7-grid">{report.issues.map(r=>{
 const missing=r.status==="unavailable"||r.count===null;
 return <button key={r.key} className="panel v7-finding" onClick={()=>pick(r)}><div className="row"><b>{findings[r.key]?.[0]||r.key}</b><span className={"tag "+(missing||r.count?"t3":"t2")}>{missing?"Unavailable":r.count?"Review":"Clear"}</span></div><strong>{missing?"—":r.count}</strong><p>{findings[r.key]?.[1]}</p><small>{missing?"View check details":"View examples"}</small></button>})}</div>
 <section className="panel stack"><div className="row"><div><h2>Controlled cleanup</h2><p>Only orphan daily activity can be moved to a private quarantine. No identity, profile or platform data is deleted.</p></div><Archive/></div><div className="v7-callout"><ShieldCheck/><p>Requires maintenance mode, valid admin verification and a matching scan count of 1–500. Back up the database first.</p></div>
 <button className="primary" disabled={scanBusy||state.busy||!!scanError||!orphan||orphan>500} onClick={()=>{pick("cleanup");note("");setConfirm("")}}>Review quarantine ({orphan??"—"})</button><Message state={state}/>
 <h3>Quarantine history</h3><Table headers={["Batch","When","Rows"]} rows={report.cleanup.map(r=>[r.batch,stamp(r.at_time),r.rows])}/></section>
 {selected&&selected!=="cleanup"&&<Modal title={findings[selected.key]?.[0]} close={()=>pick(null)}><p>{findings[selected.key]?.[1]}</p>{selected.status==="unavailable"||selected.count===null?<p>This check could not complete. Review the database schema and protected server logs, then run another scan.</p>:<><p>{selected.count} findings; up to 10 examples:</p><div className="v7-examples">{selected.examples?.length?selected.examples.map((r,i)=><code key={i}>{typeof r==="object"?JSON.stringify(r):r}</code>):<p>No examples.</p>}</div></>}</Modal>}
 {selected==="cleanup"&&<Modal title="Quarantine orphan daily activity" close={()=>!state.busy&&pick(null)}><form className="stack" onSubmit={e=>{e.preventDefault();state.run(async msg=>{const r=await api("quarantineActivity",{expected:orphan,confirm,reason});msg(r.count+" rows quarantined. Batch "+r.batch);pick(null);await scan()})}}><p>Move exactly {orphan} orphan activity rows to the private quarantine; live Auth accounts are excluded. A changed scan is rejected.</p><label>Type QUARANTINE<input value={confirm} onChange={e=>setConfirm(e.target.value)} required/></label><label>Reason<textarea value={reason} onChange={e=>note(e.target.value)} required minLength={5} maxLength={200}/></label><Message state={state}/><button className="primary" disabled={state.busy||confirm!=="QUARANTINE"||reason.trim().length<5}>Confirm quarantine</button></form></Modal>}
 </div>
}
export function BackupRecovery({data,api,Table,Modal,refresh}){
 const [open,setOpen]=useState(false),[kind,setKind]=useState("external_backup"),[label,setLabel]=useState(""),[note,setNote]=useState(""),[digest,setDigest]=useState(""),state=useAction();
 return <div className="stack v7">
 <section className="panel v7-hero"><div><small>Recovery readiness</small><h2>Backup & recovery</h2><p>Track operator-reported backups and restore drills. No production restore endpoint.</p></div><Database size={38}/></section>
 <div className="v7-grid"><section className="panel stack"><h2>Database backup</h2><p>Use Supabase backups or a locally managed CLI dump. Keep it encrypted and off-site.</p><a className="v7-link" href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">Open Supabase <ExternalLink size={16}/></a><a className="v7-link" href="https://supabase.com/docs/guides/platform/backups" target="_blank" rel="noreferrer">Backup documentation <ExternalLink size={16}/></a><button onClick={()=>{setOpen(true);setKind("external_backup")}}><History/> Record backup</button></section>
 <section className="panel stack"><h2>Operational snapshot</h2><p>Download settings, record counts and integrity totals. No passwords, tokens, student identifiers or raw data. Not restorable.</p><button className="primary" disabled={state.busy} onClick={()=>state.run(async msg=>{const r=await api("snapshot",{});downloadJson(r,"codesync-operational-"+new Date().toISOString().slice(0,10)+".json");msg("Snapshot generated.");refresh()})}><FileDown/> Download snapshot</button></section>
 <section className="panel stack"><h2>Recovery verification</h2><p>Restore a backup into an isolated project, validate schema, row counts, RLS, Auth and storage, then record the result.</p><button onClick={()=>{setOpen(true);setKind("restore_drill")}}><Check/> Record restore drill</button></section></div>
 <Message state={state}/>
 <section className="panel stack"><div className="row"><h2>Backup and recovery history</h2><button onClick={refresh}><RefreshCw/></button></div><small>Manually reported events are not provider-verified. Snapshot events are recorded by CodeSync.</small><Table headers={["Type","Label","When","Evidence"]} rows={data.map(r=>[r.kind.replaceAll("_"," "),r.label,stamp(r.created_at),<div><p>{r.note}</p>{r.digest&&<code className="v7-digest">{r.digest}</code>}</div>])}/></section>
 {open&&<Modal title={kind==="external_backup"?"Record completed backup":"Record staging restore drill"} close={()=>!state.busy&&setOpen(false)}><form className="stack" onSubmit={e=>{e.preventDefault();state.run(async msg=>{await api("writeRecovery",{kind,label,note,digest:digest.trim()||null});msg("Recovery record saved.");setOpen(false);setLabel("");setNote("");setDigest("");refresh()})}}><p>Enter evidence only after completion. Never include DB credentials, connection URLs or signed backup links.</p><label>Label<input required minLength={3} maxLength={120} value={label} onChange={e=>setLabel(e.target.value)}/></label><label>Verification notes<textarea required minLength={5} maxLength={240} value={note} onChange={e=>setNote(e.target.value)}/></label><label>SHA-256 digest (optional)<input value={digest} onChange={e=>setDigest(e.target.value)} pattern="[a-f0-9]{64}" maxLength={64}/></label><Message state={state}/><button className="primary" disabled={state.busy}>Save record</button></form></Modal>}
 </div>
}
export function AdminAccount({data,db,api,Table,Modal,refresh,me,onRename,dark,setTheme,accent,colors,setAccent}){
 const [name,setName]=useState(data.displayName||me.name),[factors,setFactors]=useState([]),[code,setCode]=useState(""),[factor,setFactor]=useState(""),[password,setPassword]=useState(""),[repeat,setRepeat]=useState(""),[nonce,setNonce]=useState(""),[enrollment,setEnrollment]=useState(null),[confirm,setConfirm]=useState(false),state=useAction();
 const loadFactors=async()=>{const r=await db.auth.mfa.listFactors();if(r.error)throw r.error;const f=r.data.totp||[];setFactors(f);setFactor(old=>f.some(x=>x.id===old)?old:f[0]?.id||"")};
 useEffect(()=>{state.run(async()=>{await loadFactors()})},[]);
 async function fresh(){if(!factor||!/^[0-9]{6}$/.test(code))throw Error("Enter a current authenticator code.");const r=await db.auth.mfa.challengeAndVerify({factorId:factor,code});setCode("");if(r.error)throw r.error;}
 return <div className="stack v7">
 <div className="v7-grid"><section className="panel stack"><div className="row"><h2>Personal profile</h2><UserCog/></div><p>{data.email} · {data.role.replaceAll("_"," ")}</p><form className="stack" onSubmit={e=>{e.preventDefault();state.run(async msg=>{await api("saveAdminName",{name});onRename(name.trim());msg("Profile saved.");refresh()})}}><label>Console display name<input value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={45}/></label><button className="primary" disabled={state.busy}>Save profile</button></form></section>
 <section className="panel stack"><h2>Appearance</h2><div className="actions"><button onClick={()=>setTheme(false)} className={!dark?"primary":""}>Light</button><button onClick={()=>setTheme(true)} className={dark?"primary":""}>Dark</button></div><div className="v7-colors">{colors.map(c=><button key={c} aria-label={"Accent "+c} aria-pressed={accent===c} style={{background:c}} onClick={()=>setAccent(c)}>{accent===c&&<Check/>}</button>)}</div><small>Uses the existing CodeSync theme and device preferences.</small></section></div>
 <Message state={state}/>
 <section className="panel stack"><div className="row"><div><h2>Multi-factor authentication</h2><p>Mandatory for console access; no disable option.</p></div><ShieldCheck/></div><Table headers={["Authenticator","Status"]} rows={factors.map(x=>[x.friendly_name||"Authenticator",x.status])}/>
 <div className="v7-callout"><KeyRound/><p>Verify your current authenticator before changing the password or adding another authenticator.</p></div>
 <div className="tools"><select value={factor} onChange={e=>setFactor(e.target.value)} aria-label="Authenticator">{factors.map(x=><option key={x.id} value={x.id}>{x.friendly_name||"Authenticator"}</option>)}</select><input aria-label="Current authenticator code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" value={code} onChange={e=>setCode(e.target.value)}/><button disabled={state.busy||!factor||code.length!==6} onClick={()=>state.run(async msg=>{await fresh();msg("MFA verified. Admin access is available for 4 hours.")})}>Verify MFA</button></div>
 <button disabled={state.busy||!factor||code.length!==6||!!enrollment} onClick={()=>state.run(async()=>{await fresh();await api("mfaAuthorize");const r=await db.auth.mfa.enroll({factorType:"totp",issuer:"CodeSync",friendlyName:"Console "+Date.now()});if(r.error)throw r.error;setEnrollment(r.data)})}>Add authenticator</button>
 {enrollment&&<Modal title="Verify additional authenticator" close={()=>!state.busy&&setEnrollment(null)}><p>Scan privately. Your existing authenticator stays active.</p><img width={172} alt="Private authenticator QR code" src={enrollment.totp.qr_code}/><form className="stack" onSubmit={e=>{e.preventDefault();const newCode=new FormData(e.currentTarget).get("otp");state.run(async msg=>{const r=await db.auth.mfa.challengeAndVerify({factorId:enrollment.id,code:newCode});if(r.error)throw r.error;setEnrollment(null);await loadFactors();msg("Additional authenticator verified.")})}}><label>New authenticator code<input name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required/></label><Message state={state}/><button className="primary" disabled={state.busy}>Verify and save</button></form></Modal>}</section>
 <section className="panel stack"><h2>Change password</h2><p>Requires valid admin verification. Password goes directly to Supabase Auth, not CodeSync's admin API.</p><form className="stack" onSubmit={e=>{e.preventDefault();state.run(async msg=>{if(password!==repeat)throw Error("Passwords do not match.");await api("passwordAuthorize");const r=await db.auth.updateUser({password,...(nonce?{nonce}:{})});if(r.error)throw r.error;setPassword("");setRepeat("");setNonce("");try{await api("revokeOwnSessions");msg("Password changed; other console sessions revoked.")}catch{msg("Password changed. Reverify MFA and revoke other console sessions separately.")}refresh()})}}><label>New password<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} minLength={12} maxLength={128} required/></label><label>Confirm password<input type="password" autoComplete="new-password" value={repeat} onChange={e=>setRepeat(e.target.value)} required/></label><div className="actions"><button type="button" disabled={state.busy} onClick={()=>state.run(async msg=>{const r=await db.auth.reauthenticate();if(r.error)throw r.error;msg("If required by your Auth configuration, enter the emailed confirmation code.")})}>Request email confirmation</button><input aria-label="Email confirmation code" placeholder="Confirmation code (if required)" value={nonce} onChange={e=>setNonce(e.target.value)}/></div><button className="primary" disabled={state.busy||password.length<12||password!==repeat}>Change password</button></form></section>
 <section className="panel stack"><div className="row"><h2>Console sessions</h2><button disabled={state.busy} onClick={()=>setConfirm(true)}><LockKeyhole/> Revoke other sessions</button></div><Table headers={["Session","MFA","Expiry"]} rows={data.sessions.map(r=>[r.current?"Current session":"Session …"+r.id.slice(-8),r.aal,stamp(r.not_after)])}/><small>Console revocation doesn't globally sign out your student account.</small></section>
 <OwnershipTransfer api={api} db={db} Modal={Modal} me={me}/>
 <section className="panel stack"><h2>Recent account activity</h2><Table headers={["Action","When"]} rows={data.activity.map(r=>[r.action.replaceAll("_"," ").toLowerCase(),stamp(r.at_time)])}/></section>
 {confirm&&<Modal title="Revoke all other console sessions" close={()=>!state.busy&&setConfirm(false)}><p>Other devices must sign in again. This session stays active. Valid admin verification is required.</p><Message state={state}/><button className="primary" disabled={state.busy} onClick={()=>state.run(async msg=>{const r=await api("revokeOwnSessions");msg(r.count+" console sessions revoked.");setConfirm(false);refresh()})}>Confirm revocation</button></Modal>}
 </div>
}
