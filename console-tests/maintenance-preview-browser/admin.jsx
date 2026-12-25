import React from "react";
import {createRoot} from "react-dom/client";
import "../../admin/src/style.css";
import Controls from "../../admin/src/PageMaintenanceControls";
const keys=["dashboard","analytics","profile","leaderboard","contests","revision","roadmap","sheets","syncmate","notifications","settings","public_profile"];
let pages=keys.map(page=>({page,enabled:false,message:"",eta:null,revision:0})),grants=[];
const student={id:"10000000-0000-4000-8000-000000000005",name:"Tester Example",username:"tester"};
async function api(op,args){
 if(op==="previewUsers")return {students:[student]};
 if(op==="previewAccess")return {grants:structuredClone(grants),total:grants.length,active:grants.length};
 if(op==="grantPreviewAccess"){window.lastGrant=args;grants=args.scopes.map(scope=>({scope,uid:student.id,name:student.name,username:student.username,status:"active",expires_at:null}));return {updated:grants.length}}
 if(op==="revokePreviewAccess"){window.lastRevoke=args;grants=grants.filter(g=>g.scope!==args.scope);return {updated:1}}
 if(op==="savePageMaintenance"){pages=pages.map(p=>p.page===args.page?{...p,...args,revision:p.revision+1}:p);window.lastSave=args}
 return {pages:structuredClone(pages)};
}
createRoot(document.getElementById("root")).render(<div className={"shell "+(location.search.includes("dark")?"dark":"")}><aside><div className="brand">CodeSync</div></aside><main><article><Controls api={api}/></article></main></div>);
