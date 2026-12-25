import React,{useState,useEffect,useRef} from "react";
import {createRoot} from "react-dom/client";
import "../../admin/src/style.css";
import RoadmapInsights from "../../admin/src/RoadmapInsights";
const rows=Array.from({length:26},(_,i)=>({id:String(i),title:i===0?"Spring Boot for Backend Development":"DSA roadmap "+i,name:i===0?"Aman Example":"Student "+i,username:"learner"+i,track:i===0?"custom":"dsa",level:"beginner",topics:4,completed:i===0?1:0,status:i===0?"in_progress":"not_started",created_at:"2026-12-24T12:00:00Z",last_completed:i===0?"2026-12-24":null,recent_completions:i===0?1:0}));
window.calls=[];
async function api(op,args){
  window.calls.push({op,args});
  if(op==="roadmapInsightDetail")return {version:1,roadmap:{...rows.find(r=>r.id===args.id),daily_goal:1,weekly_goal:2,target_date:null,topics:[{title:"Dependency injection",phase:"Foundations",status:"done",completed_on:"2026-12-24"},{title:"Spring MVC",phase:"Web APIs",status:"todo"}]}};
  throw Error("Unexpected operation");
}
function Modal({title,close,children,wide}){
 const ref=useRef(null);useEffect(()=>{const m=ref.current;m.showModal();return()=>m.close()},[]);
 return <dialog ref={ref} className={wide?"wide-modal":undefined} onCancel={e=>{e.preventDefault();close()}}><div className="panel stack"><div className="row"><h2>{title}</h2><button onClick={close} aria-label="Close">Close</button></div>{children}</div></dialog>;
}
function App(){
 const [search,setSearch]=useState(""),[track,setTrack]=useState("all"),[status,setStatus]=useState("all"),[page,setPage]=useState(1),[tick,refresh]=useState(0),[data,setData]=useState(null);
 useEffect(()=>{setData(null);const timer=setTimeout(()=>{const filtered=rows.filter(r=>(track==="all"||r.track===track)&&(status==="all"||r.status===status)&&[r.title,r.name,r.username].some(v=>v.toLowerCase().includes(search.toLowerCase())));window.calls.push({op:"roadmapInsights",args:{page,search,track,status}});setData({version:1,as_of:"2026-12-25",total:filtered.length,rows:filtered.slice((page-1)*20,page*20),tracks:{dsa:25,custom:1},totals:{students:35,learners:26,roadmaps:26,in_progress:1,not_started:25,completed_roadmaps:0,topics:104,completed_topics:1,recent_completions:1}})},100);return()=>clearTimeout(timer)},[page,search,track,status,tick]);
 return <div className={"shell "+(location.search.includes("dark")?"dark":"")}><aside><div className="brand">CodeSync</div></aside><main><header><h2>Roadmap Insights</h2></header><article><RoadmapInsights data={data} loading={!data} search={search} track={track} status={status} page={page} setSearch={v=>{setSearch(v);setPage(1)}} setTrack={v=>{setTrack(v);setPage(1)}} setStatus={v=>{setStatus(v);setPage(1)}} setPage={setPage} refresh={()=>refresh(v=>v+1)} api={api} Modal={Modal}/></article></main></div>;
}
createRoot(document.getElementById("root")).render(<App/>);
