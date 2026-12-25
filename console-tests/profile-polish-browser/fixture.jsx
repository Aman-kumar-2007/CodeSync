import React,{useRef,useEffect,useState} from "react";
import {createRoot} from "react-dom/client";
import "../../src/index.css";
import Story from "../../src/rewind/Story";
import Poster from "../../src/rewind/Poster";
import {summarize} from "../../src/rewind/data";
import {dna} from "../../src/rewind/dna";
import {supabase} from "../../src/lib/supabase";
const mode=new URLSearchParams(location.search).get("mode");
const theme=new URLSearchParams(location.search).get("theme");
document.documentElement.dataset.theme=theme||"light";
const userId="10000000-0000-4000-8000-000000000001";
const p={userId,name:"Aman Example",username:"aman",solved:549,contests:9,score:1098,platforms:{LEETCODE:{username:"aman"},GITHUB:{username:"aman"},CODEFORCES:{username:"aman"}},activity:Array.from({length:320},(_,i)=>({date:new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10),LEETCODE:i%8,GITHUB:i%4,CODEFORCES:i%3}))};
supabase.auth.getSession=async()=>({data:{session:{access_token:"fake",user:{id:userId}}}});
window.fetch=async()=>Response.json({success:true,currentUserRank:2});
const d=summarize(p,2026);
const badges=[{id:"a",name:"Iron Rhythm · 2026",rarity:"Mythic",icon:"flame"},{id:"b",name:"Code Warrior",rarity:"Legendary",icon:"code"},{id:"c",name:"Champion",rarity:"Exclusive",icon:"crown"}];
function Demo(){const [visible,set]=useState(true);return mode==="poster"?<div style={{maxWidth:550,margin:"auto"}}><Poster d={d} profile={p} dna={dna(d)} rank={2} badges={badges} awardStatus="No badges" replay={()=>{}}/></div>:visible?<Story profile={p} year={2026} close={()=>set(false)}/>:<button onClick={()=>set(true)}>Open</button>}
createRoot(document.getElementById("root")).render(<Demo/>);
