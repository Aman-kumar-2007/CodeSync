import React,{useState,useEffect,useRef} from "react";
import {createRoot} from "react-dom/client";
import "../../admin/src/style.css";
import SettingsWorkspace from "../../admin/src/SettingsWorkspace";
import PlatformControls from "../../admin/src/PlatformControls";
const keys=["dashboard","analytics","profile","leaderboard","contests","revision","roadmap","sheets","syncmate","notifications","settings","public_profile"];
let maintenance=keys.map(page=>({page,enabled:false,message:"",eta:null,revision:0}));
let mentor={enabled:true,daily_messages:15,daily_calls:30,shared_calls:200,revision:0,today:"2026-12-25",activeStudents:3,days:[{day:"2026-12-25",calls:6,messages:4,completed:3}]};
let sheets={problems:Array.from({length:25},(_,i)=>({id:"lc:problem-"+i,external_key:"problem-"+i,title:"Problem "+i,platform:"LeetCode",difficulty:"Easy",topic:"Arrays",url:"https://leetcode.com/problems/problem-"+i+"/"})),sheets:Array.from({length:12},(_,i)=>({id:"sheet-"+i,title:"Collection "+i,description:"DSA",published:i!==0,revision:0,ids:["lc:problem-"+i]}))};
let site={maintenance:false,registration:true,smart_revision:true,achievements:true,leaderboard:true,public_profiles:true,notifications:true,rewind:true,leetcode:true,codeforces:true,github:true,gfg:true,feedback:true,awards:true,auto_sync:true,sync_hours:6,manual_daily:48,hours:12,cache_seconds:30,run_retention:30,message:"Maintenance in progress",revision:0,nextSync:"2026-12-25T08:00:00Z"};
window.calls=[];
async function api(op,args={}){
 window.calls.push({op,args});
 if(op==="pageMaintenance")return {pages:structuredClone(maintenance)};
 if(op==="savePageMaintenance"){maintenance=maintenance.map(p=>p.page===args.page?{...p,enabled:args.enabled,message:args.message,eta:args.eta,revision:p.revision+1}:p);return {pages:structuredClone(maintenance)}}
 if(op==="mentorSettings")return structuredClone(mentor);
 if(op==="saveMentorSettings"){mentor={...mentor,...args,revision:mentor.revision+1};return structuredClone(mentor)}
 if(op==="sheetsAdmin")return structuredClone(sheets);
 if(op==="savePublicSheet"){sheets.sheets=args.id?sheets.sheets.map(s=>s.id===args.id?{...args,revision:s.revision+1}:s):[...sheets.sheets,{...args,id:"new-sheet",revision:0}];return structuredClone(sheets)}
 if(op==="addSheetProblem"){sheets.problems.push(args);return structuredClone(sheets)}
 throw Error("Unknown mock API: "+op);
}
function Modal({title,children,close}){
 const ref=useRef(null);useEffect(()=>{const node=ref.current;node.showModal();return()=>node.close()},[]);
 return <dialog ref={ref} onCancel={e=>{e.preventDefault();close()}}><div className="panel stack"><h2>{title}</h2>{children}</div></dialog>;
}
function App(){
 const [active,setActive]=useState("general"),[data,setData]=useState(site);
 const save=(op,args)=>{window.calls.push({op,args});site={...site,...args,revision:site.revision+1};setData(site)};
 return <div className={"shell "+(location.search.includes("dark")?"dark":"")}><aside><div className="brand">CodeSync</div></aside><main><header><div className="crumb"><h2>Platform settings</h2></div></header><article><SettingsWorkspace active={active} onChange={setActive} api={api} renderPlatform={view=><PlatformControls key={data.revision} view={view} d={data} busy={false} save={save} Modal={Modal}/>}/></article></main></div>;
}
createRoot(document.getElementById("root")).render(<App/>);
