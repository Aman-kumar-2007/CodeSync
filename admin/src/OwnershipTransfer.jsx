import {useCallback,useEffect,useState,useRef} from "react";
import {ShieldCheck,ArrowRightLeft,Clock,RefreshCw,LockKeyhole} from "lucide-react";
import "./ownershipTransfer.css";
const date=v=>new Date(v).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST";
export default function OwnershipTransfer({api,db,Modal,me}){
 const [data,setData]=useState(null),[error,setError]=useState(""),[email,setEmail]=useState(""),[reason,setReason]=useState(""),[action,setAction]=useState(null),[factors,setFactors]=useState([]),[factor,setFactor]=useState(""),[code,setCode]=useState(""),[typed,setTyped]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const locked=useRef(false);
 const load=useCallback(async()=>{try{setData(await api("ownershipStatus"))}catch(e){setError(e.message)}},[api]);
 useEffect(()=>{load();const timer=setInterval(()=>{if(!document.hidden&&!locked.current)load()},30000);return()=>clearInterval(timer)},[load]);
 const t=data?.transfer, pending=t?.state==="pending",done=notice==="accepted";
 async function open(kind){
  if(locked.current)return;
  setError("");setNotice("");setCode("");setTyped("");setFactors([]);setFactor("");
  setAction({kind,id:t?.id,email:email.trim(),reason:reason.trim()});
  try{const r=await db.auth.mfa.listFactors();if(r.error)throw r.error;const verified=(r.data.totp||[]).filter(x=>x.status==="verified");setFactors(verified);setFactor(verified[0]?.id||"");if(!verified.length)throw Error("Set up a verified authenticator first.")}catch(e){setError(e.message)}
 }
 const wording=action?.kind==="request"?"REQUEST":action?.kind==="accept"?"ACCEPT":"CANCEL";
 async function submit(e){
  e.preventDefault();if(locked.current||!action||!factor||!/^\d{6}$/.test(code)||typed!==wording)return;
  locked.current=true;setBusy(true);setError("");
  try{
   const r=await db.auth.mfa.challengeAndVerify({factorId:factor,code});setCode("");if(r.error)throw r.error;
   const {kind,id,email,reason}=action;
   const response=await api(kind==="request"?"ownershipRequest":kind==="accept"?"ownershipAccept":"ownershipCancel",kind==="request"?{email,reason}:{id});
   setAction(null);setNotice(response.state);setEmail("");setReason("");
   if(response.state!=="accepted")await load();
  }catch(e){setCode("");setError(e.message||"Transfer failed.");}
  finally{setBusy(false);locked.current=false}
 }
 return <section className="panel stack ownership-panel">
  <div className="row ownership-heading"><div><h2><ArrowRightLeft size={19}/> Transfer ownership</h2><p>Securely hand over Super Admin access to another verified staff member.</p></div><button type="button" disabled={busy||done} onClick={()=>{setError("");load()}}><RefreshCw size={16}/> Refresh</button></div>
  {done?<div className="v7-callout" role="status"><ShieldCheck/><div><b>Ownership accepted</b><p>Both accounts' existing console sessions were revoked. Sign in again to use your new Super Admin role.</p><button className="primary" onClick={()=>window.location.reload()}>Sign in again</button></div></div>:<>
  {error&&!action&&<p role="alert" className="v7-error">{error}</p>}
  {notice&&!done&&<p role="status" className="v7-success">{notice==="pending"?"Transfer requested. Recipient must accept in Admin Settings.":"Transfer cancelled."}</p>}
  {t&&<div className="ownership-status stack"><div className="row"><b>{t.direction==="incoming"?"Incoming transfer":"Outgoing transfer"}</b><span className={"tag "+(pending?"t3":t.state==="accepted"?"t2":"t3")}>{t.state}</span></div><div className="ownership-person"><div><small>Current owner</small><b>{t.sender_email}</b></div><ArrowRightLeft/><div><small>Proposed owner</small><b>{t.recipient_email}</b></div></div><p>{t.reason}</p><small><Clock size={14}/> Expires {date(t.expires_at)}</small>{pending&&<div className="actions">{t.direction==="incoming"&&<button type="button" className="primary" onClick={()=>open("accept")}>Accept ownership</button>}<button type="button" onClick={()=>open("cancel")}>{t.direction==="incoming"?"Decline":"Cancel request"}</button></div>}</div>}
  {data?.canRequest&&!pending&&<form className="stack" onSubmit={e=>{e.preventDefault();open("request")}}>
   <div className="v7-callout"><ShieldCheck/><p>First grant the recipient Admin or Moderator access in Staff access. They must have a separate verified non-student account and their own authenticator.</p></div>
   <label>Recipient's verified staff email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254} placeholder="staff@example.com"/></label>
   <label>Reason for audit log<textarea value={reason} onChange={e=>setReason(e.target.value)} required minLength={5} maxLength={200} rows={2} placeholder="Explain why ownership is being transferred"/></label>
   <small>Request expires after 24 hours. Your access remains unchanged until acceptance. On acceptance, your staff access is disabled and both users must sign in again.</small>
   <button className="primary" disabled={busy||!email.trim()||reason.trim().length<5}><LockKeyhole size={16}/> Request transfer</button>
  </form>}
  {data&&!data.canRequest&&!pending&&<p>No pending transfer addressed to your account.</p>}
  {!data&&!error&&<p>Loading ownership status…</p>}
  </>}
  {action&&<Modal title={action.kind==="request"?"Request ownership transfer":action.kind==="accept"?"Accept Super Admin ownership":"Cancel ownership transfer"} close={()=>{if(!busy){setAction(null);setCode("");setTyped("");setError("")}}}>
   <form className="stack ownership-dialog" onSubmit={submit}>
    <p>{action.kind==="request"?("Transfer to "+action.email+"? Your access remains active until the recipient accepts."):action.kind==="accept"?"Accept full Super Admin responsibility? The former owner will lose console access and both accounts must sign in again.":"Close this pending transfer without changing any roles?"}</p>
    <label>Authenticator<select aria-label="Ownership authenticator" value={factor} onChange={e=>setFactor(e.target.value)} disabled={busy}>{factors.map(f=><option key={f.id} value={f.id}>{f.friendly_name||"Authenticator"}</option>)}</select></label>
    <label>Current authenticator code<input aria-label="Ownership authenticator code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value)} disabled={busy} required/></label>
    <label>Type {wording} to confirm<input autoComplete="off" value={typed} onChange={e=>setTyped(e.target.value)} disabled={busy} required/></label>
    {error&&<p role="alert" className="v7-error">{error}</p>}
    <button className="primary" disabled={busy||!factor||!/^\d{6}$/.test(code)||typed!==wording}>{busy?"Verifying…":"Verify and "+(action.kind==="request"?"request":action.kind==="accept"?"accept":"cancel")}</button>
   </form>
  </Modal>}
 </section>
}
