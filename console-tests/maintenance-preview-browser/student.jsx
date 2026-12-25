import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import "../../src/index.css";
import {SiteControlsProvider,useSiteControls} from "../../src/lib/SiteControls";
import PageMaintenance from "../../src/components/PageMaintenance";
import {supabase} from "../../src/lib/supabase";
const uid="10000000-0000-4000-8000-000000000005",normal="10000000-0000-4000-8000-000000000006";
const cb=new Set();let viewer=location.search.includes("anon")?null:uid;
window.state={maintenance:location.search.includes("global"),message:"Global maintenance",revision:1,smart_revision:true,leaderboard:true,public_profiles:true,notifications:true,pageMaintenance:{sheets:{enabled:true,message:"Sheets paused",eta:null},roadmap:{enabled:true,message:"Roadmap paused",eta:null}},preview:[{scope:"sheets",expires_at:null}]};
window.refresh=()=>document.dispatchEvent(new Event("visibilitychange"));
window.identity=v=>{viewer=v==="normal"?normal:v==="tester"?uid:null;for(const f of cb)f("SIGNED_IN",viewer?{user:{id:viewer}}:null)};
supabase.auth.getSession=async()=>({data:{session:viewer?{user:{id:viewer}}:null}});
supabase.auth.onAuthStateChange=f=>{cb.add(f);queueMicrotask(()=>cb.has(f)&&f("INITIAL_SESSION",viewer?{user:{id:viewer}}:null));return {data:{subscription:{unsubscribe:()=>cb.delete(f)}}}};
const chain=data=>({abortSignal:async()=>({data}),then(resolve){return Promise.resolve({data}).then(resolve)}});
supabase.rpc=op=>op==="cs_my_login_role"?chain("student"):chain({...window.state,previewUid:viewer,preview:viewer===uid?window.state.preview:[]});
function Demo(){const [page,set]=useState("Smart Sheets");const flags=useSiteControls();return <main className="p-5"><button onClick={()=>set("Smart Sheets")}>Open sheets</button><button onClick={()=>set("Smart Learning Roadmap")}>Open roadmap</button><button onClick={()=>window.identity("tester")}>Simulate login</button><PageMaintenance page={page}><h1>Live content: {page}</h1></PageMaintenance><button onClick={()=>flags.refreshPageStatus()}>Refresh status</button></main>}
document.documentElement.dataset.theme=location.search.includes("dark")?"dark":"light";
createRoot(document.getElementById("root")).render(<SiteControlsProvider initialUid={viewer}><Demo/></SiteControlsProvider>);
