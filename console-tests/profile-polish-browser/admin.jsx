import React,{useEffect,useRef} from "react";
import {createRoot} from "react-dom/client";
import "../../admin/src/style.css";
import {PerformanceSummary,PerformanceNote} from "../../admin/src/Performance";
import {StudentOperations} from "../../admin/src/AdminOperations";
const uid="10000000-0000-4000-8000-000000000001";
const data={suspended:false,academics:{name:"Aman Example",college:"Example University",degree:"B.Tech",branch:"CSE",academicYear:8,graduationYear:2028,bio:"Building useful student tools"},platforms:["CODEFORCES","GITHUB","LEETCODE","GFG"].map(platform=>({platform,username:"aman_example",verification_status:"VERIFIED"})),history:[{action:"STUDENT_SYNC_REQUEST",at_time:"2026-12-25",reason:"Testing"}]};
function Modal({title,close,children,student}){const ref=useRef();useEffect(()=>{ref.current.showModal()},[]);return <dialog className={student?"student-detail-modal":undefined} ref={ref}><div className="panel stack"><div className={student?"row student-detail-header":"row"}><h2>{title}</h2><button onClick={close}>Close</button></div>{children}</div></dialog>}
function Table({headers,rows}){return <table><thead><tr>{headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={i}>{r.map((c,j)=><td key={j}>{c}</td>)}</tr>)}</tbody></table>}
function Demo(){return <div className={"shell "+(location.search.includes("dark")?"dark":"")}><Modal title="Aman Example" student close={()=>{}}><div className="student-detail-grid"><div className="student-detail-performance stack"><small>{uid}</small><h2>30 active days out of 30</h2><PerformanceSummary r={{questions:549,lc_solved:549,cf_solved:0,gfg_solved:0,github_contributions:480,github_repositories:4,lc_rating:1500,cf_rating:900,lc_contests:9,cf_contests:2,current_streak:20,max_streak:23,score:1098,rank:2,active_days:30,period_submissions:82,period_github_contributions:388}} days={30}/><p>Development · 20</p><p>CP · 12</p><p>DSA · 30</p><PerformanceNote days={30}/></div><StudentOperations uid={uid} api={async()=>data} Modal={Modal} Table={Table} onRefresh={()=>{}} superuser/></div></Modal></div>}
createRoot(document.getElementById("root")).render(<Demo/>)
