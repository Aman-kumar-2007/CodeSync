export const sources=[
 {name:"Striver A2Z DSA",author:"takeUforward",url:"https://takeuforward.org/prep-hub/strivers-a2z-dsa-sheet"},
 {name:"NeetCode 150",author:"NeetCode",url:"https://neetcode.io/practice/practice/neetcode-150"},
 {name:"CSES Problem Set",author:"CSES",url:"https://cses.fi/problemset/"}
];
export const solved=p=>p.manual||p.verified||p.imported;
export const credit=p=>p.verified?"Platform verified":p.imported?"Extension import":p.manual?"Manual":"Not solved";
export const normalize=s=>String(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
export function matchesTopic(p,query){
 const q=normalize(query);if(!q)return true;
 const terms=q.split(" ").filter(t=>t.length>2&&!["and","the","with","for","intro","introduction","basics","advanced"].includes(t));
 const hay=normalize(p.topic+" "+p.title);
 return terms.some(t=>hay.includes(t.replace(/s$/,"")));
}
export function openSheetTopic(go,topic){try{sessionStorage.setItem("codesync:sheet-topic",String(topic||"").slice(0,120))}catch{}go("Smart Sheets")}
export const hint=p=>"Help me approach "+p.title+" ("+p.platform+"). Give one conceptual hint about "+p.topic+" at a time, without giving away the full solution. Ask me to share the relevant problem details if needed. "+p.url;
