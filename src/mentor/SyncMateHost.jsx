import {lazy,Suspense,useEffect,useState} from "react";
import {Bot} from "lucide-react";
import "./mentor.css";
const Mentor=lazy(()=>import("./Mentor"));
const known=new Set(["Dashboard","Analytics","Smart Learning Roadmap","Smart Sheets","Contests","Leaderboard","Student Profile","Settings","Notifications","SyncMate"]);
export const pageLabel=page=>page?.startsWith("Smart Revision")?"Smart Revision":known.has(page)?page:"Other";
export default function SyncMateHost({activePage,go}){
 const full=activePage==="SyncMate";
 const [open,setOpen]=useState(false),[loaded,setLoaded]=useState(full);
 useEffect(()=>{if(full||open)setLoaded(true)},[full,open]);
 const visible=full||open;
 function expand(){setOpen(false);go("SyncMate")}
 return <>
  {!full&&!open&&<button type="button" className="syncmate-launcher" aria-label="Open SyncMate" title="Open SyncMate" onClick={()=>{setLoaded(true);setOpen(true)}}><Bot size={27}/></button>}
  {(loaded||visible)&&<div className={full?"syncmate-host-full":open?"syncmate-host-floating":"syncmate-host-hidden"} aria-hidden={!visible} inert={!visible?true:undefined}>
   <Suspense fallback={<div className="syncmate-loading">Loading SyncMate… {open&&!full&&<button onClick={()=>setOpen(false)}>Close</button>}</div>}>
    <Mentor full={full} visible={visible} page={pageLabel(activePage)} onExpand={expand} onClose={()=>setOpen(false)}/>
   </Suspense>
  </div>}
 </>
}
