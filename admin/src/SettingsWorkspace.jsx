import {useEffect,useRef,useState} from "react";
import {SlidersHorizontal,Wrench,Bot,Layers,Activity} from "lucide-react";
import PageMaintenanceControls from "./PageMaintenanceControls";
import MentorControls from "./MentorControls";
import SheetControls from "./SheetControls";
import "./settingsWorkspace.css";
const tabs=[["general","Platform controls",SlidersHorizontal],["maintenance","Page maintenance",Wrench],["mentor","SyncMate",Bot],["sheets","Smart Sheets",Layers],["sync","Sync & limits",Activity]];
const panelFor=id=>["general","sync"].includes(id)?"platform":id;
export default function SettingsWorkspace({active="general",onChange,api,renderPlatform}){
 const current=tabs.some(([id])=>id===active)?active:"general",panel=panelFor(current);
 const [visited,setVisited]=useState(()=>new Set([panel]));
 const buttons=useRef([]);
 useEffect(()=>{setVisited(old=>old.has(panel)?old:new Set([...old,panel]))},[panel]);
 function select(id){if(id!==current){onChange(id);window.scrollTo({top:0,behavior:"instant"})}}
 function navigate(e,i){let next;if(e.key==="ArrowRight")next=(i+1)%tabs.length;else if(e.key==="ArrowLeft")next=(i+tabs.length-1)%tabs.length;else if(e.key==="Home")next=0;else if(e.key==="End")next=tabs.length-1;else return;e.preventDefault();select(tabs[next][0]);buttons.current[next]?.focus()}
 const panels=[["platform",()=>renderPlatform(current==="sync"?"sync":"general")],["maintenance",()=> <PageMaintenanceControls api={api}/>],["mentor",()=> <MentorControls api={api}/>],["sheets",()=> <SheetControls api={api}/>]];
 return <div className="settings-workspace"><div className="settings-tabbar" role="tablist" aria-label="Platform settings sections">{tabs.map(([id,label,Icon],i)=><button key={id} ref={el=>{buttons.current[i]=el}} type="button" role="tab" id={"settings-tab-"+id} aria-selected={current===id} aria-controls={"settings-panel-"+panelFor(id)} tabIndex={current===id?0:-1} onKeyDown={e=>navigate(e,i)} onClick={()=>select(id)}><Icon aria-hidden="true"/><span>{label}</span></button>)}</div>
 {panels.map(([id,render])=><section key={id} id={"settings-panel-"+id} role="tabpanel" aria-labelledby={"settings-tab-"+(id==="platform"?(current==="sync"?"sync":"general"):id)} hidden={panel!==id} className="settings-tabpanel">{(panel===id||visited.has(id))&&render()}</section>)}</div>;
}
