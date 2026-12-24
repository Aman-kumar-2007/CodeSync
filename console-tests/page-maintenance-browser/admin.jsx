import React from "react";
import {createRoot} from "react-dom/client";
import "../../admin/src/style.css";
import Controls from "../../admin/src/PageMaintenanceControls";
const keys=["dashboard","analytics","profile","leaderboard","contests","revision","roadmap","sheets","syncmate","notifications","settings","public_profile"];
let pages=keys.map(page=>({page,enabled:false,message:"",eta:null,revision:0}));
async function api(op,args){
 if(op==="savePageMaintenance"){pages=pages.map(p=>p.page===args.page?{...p,enabled:args.enabled,message:args.message,eta:args.eta,revision:p.revision+1}:p);window.lastSave=args}
 return {pages:structuredClone(pages)};
}
createRoot(document.getElementById("root")).render(<div className={"shell "+(location.search.includes("dark")?"dark":"")}><main><article><Controls api={api}/></article></main></div>);
