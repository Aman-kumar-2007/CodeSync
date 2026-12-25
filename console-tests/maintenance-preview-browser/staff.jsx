import React,{useRef,useEffect} from "react";
import {createRoot} from "react-dom/client";
import "../../admin/src/style.css";
import StaffControls from "../../admin/src/StaffControls";
const me={id:"protected"};
const d=[{uid:me.id,email:"protected@example.test",access_level:"SUPER_ADMIN",enabled:true,sessions:1,student_account:true}];
const candidates={"student@example.test":{id:"student",email:"student@example.test",student_account:true},"staff@example.test":{id:"staff",email:"staff@example.test",student_account:false},"unknown@example.test":{id:"unknown",email:"unknown@example.test"}};
async function api(op,args){if(op==="stafflookup")return candidates[args.email]?[candidates[args.email]]:[];throw Error(op)}
function Modal({title,close,children}){const ref=useRef();useEffect(()=>{ref.current.showModal()},[]);return <dialog ref={ref}><section className="panel stack"><h2>{title}</h2><button onClick={close}>Close</button>{children}</section></dialog>}
const Table=({headers,rows})=><table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>;
createRoot(document.getElementById("root")).render(<div className={"shell "+(location.search.includes("dark")?"dark":"")}><aside><div className="brand">CodeSync</div></aside><main><article><StaffControls d={d} me={me} busy={false} api={api} save={(op,args)=>{window.lastStaff={op,args}}} Modal={Modal} Table={Table}/></article></main></div>);
