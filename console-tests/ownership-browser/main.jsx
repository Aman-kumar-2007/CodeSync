import React,{useEffect,useRef} from "react";
import {createRoot} from "react-dom/client";
import OwnershipTransfer from "../../admin/src/OwnershipTransfer";
import "../../admin/src/style.css";
const incoming=location.search.includes("incoming");
let transfer=incoming?{id:"transfer",sender_email:"owner@example.test",recipient_email:"staff@example.test",direction:"incoming",state:"pending",reason:"Approved handover",expires_at:new Date(Date.now()+86400000).toISOString()}:null;
window.calls=[];
const api=async(op,args)=>{window.calls.push({op,args});if(op==="ownershipStatus")return {canRequest:!incoming,transfer};if(op==="ownershipRequest"){transfer={id:"transfer",sender_email:"owner@example.test",recipient_email:args.email,direction:"outgoing",state:"pending",reason:args.reason,expires_at:new Date(Date.now()+86400000).toISOString()};return {state:"pending"}}if(op==="ownershipCancel"){transfer.state="cancelled";return {state:"cancelled"}}if(op==="ownershipAccept")return {state:"accepted",signInAgain:true};throw Error(op)};
const db={auth:{mfa:{listFactors:async()=>({data:{totp:[{id:"verified",status:"verified",friendly_name:"Test authenticator"}]}}),challengeAndVerify:async({code})=>{window.calls.push({op:"verify"});return code==="123456"?{data:{}}:{error:Error("Invalid authenticator code")}}}}};
function Modal({title,close,children}){const ref=useRef();useEffect(()=>{const el=ref.current;el.showModal();return()=>el.close()},[]);return <dialog ref={ref} aria-label={title} onCancel={e=>{e.preventDefault();close()}}><div className="panel stack"><h2>{title}</h2><button type="button" onClick={close}>Close</button>{children}</div></dialog>}
createRoot(document.getElementById("root")).render(<div className={"shell "+(location.search.includes("dark")?"dark":"")}><aside><div className="brand">CodeSync</div></aside><main><article><OwnershipTransfer api={api} db={db} Modal={Modal}/></article></main></div>);
