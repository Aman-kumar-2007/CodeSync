import {useEffect,useId,useRef} from "react";
import {ShieldCheck,X} from "lucide-react";
import "./confirmAction.css";

// Native dialog element, styled in the console theme (no browser confirm popup).
export default function ConfirmAction({title,children,confirmLabel="Confirm",onCancel,onConfirm,busy=false,icon:Icon=ShieldCheck}){
 const ref=useRef(null),label=useId(),description=useId();
 useEffect(()=>{const dialog=ref.current;const previous=document.activeElement;dialog.showModal();return()=>{dialog.close();if(previous?.isConnected)previous.focus()}},[]);
 return <dialog ref={ref} className="cs-confirm-dialog" aria-labelledby={label} aria-describedby={description}
 onCancel={e=>{e.preventDefault();if(!busy)onCancel()}} onClick={e=>{if(e.target===ref.current&&!busy)onCancel()}}>
  <div className="panel stack cs-confirm-panel">
   <div className="cs-confirm-top"><span className="cs-confirm-icon"><Icon size={22}/></span><button type="button" aria-label="Close confirmation" disabled={busy} onClick={onCancel}><X size={18}/></button></div>
   <h2 id={label}>{title}</h2><div id={description} className="stack cs-confirm-content">{children}</div>
   <div className="cs-confirm-actions"><button type="button" autoFocus disabled={busy} onClick={onCancel}>Cancel</button><button type="button" className="primary" disabled={busy} onClick={onConfirm}>{confirmLabel}</button></div>
  </div>
 </dialog>;
}
