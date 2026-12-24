const uuid=v=>typeof v==="string"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v);
const str=(v,max,min=0)=>typeof v==="string"&&v.length<=max&&v.trim().length>=min&&!v.includes("\0");
const only=(b,keys)=>b&&typeof b==="object"&&!Array.isArray(b)&&Object.keys(b).every(k=>keys.includes(k));
const id=v=>typeof v==="string"&&/^(lc:[a-z0-9-]{1,120}|cf:[0-9]{1,8}-[A-Z][A-Z0-9]{0,4}|cses:[0-9]{1,8})$/.test(v);
const ids=v=>Array.isArray(v)&&v.length<=500&&v.every(id)&&new Set(v).size===v.length;
const revision=v=>Number.isSafeInteger(v)&&v>=0;
const base=b=>str(b.title,100,1)&&str(b.description,300)&&ids(b.ids)&&((b.id===null&&b.revision===null)||(uuid(b.id)&&revision(b.revision)));
function student(op,b){
 if(op==="progress")return only(b,["id","manual","bookmarked","notes"])&&id(b.id)&&Object.keys(b).length>1&&(!("manual" in b)||typeof b.manual==="boolean")&&(!("bookmarked" in b)||typeof b.bookmarked==="boolean")&&(!("notes" in b)||str(b.notes,10000));
 if(op==="save")return only(b,["id","revision","title","description","ids"])&&base(b);
 if(op==="delete")return only(b,["id","revision"])&&uuid(b.id)&&revision(b.revision);
 return op==="revision"&&only(b,["id"])&&id(b.id);
}
function v2(op,b){
 if(op==="browse")return only(b,["scope","page","q","topic","difficulty","platform","status","roadmap"])&&
  (b.scope===undefined||["all","bookmarks","due"].includes(b.scope)||uuid(b.scope))&&
  (b.page===undefined||Number.isInteger(b.page)&&b.page>=1&&b.page<=100)&&
  (b.q===undefined||str(b.q,120))&&(b.topic===undefined||str(b.topic,60))&&(b.roadmap===undefined||str(b.roadmap,120))&&
  (b.difficulty===undefined||["","Easy","Medium","Hard","Unrated"].includes(b.difficulty))&&
  (b.platform===undefined||["","LeetCode","Codeforces","CSES"].includes(b.platform))&&
  (b.status===undefined||["","pending","attempted","solved","review"].includes(b.status));
 if(op==="update")return only(b,["id","status","bookmarked","notes"])&&id(b.id)&&Object.keys(b).length>1&&
  (!("status" in b)||["pending","attempted","solved","review"].includes(b.status))&&
  (!("bookmarked" in b)||typeof b.bookmarked==="boolean")&&(!("notes" in b)||str(b.notes,10000));
 if(op==="goal")return only(b,["target"])&&Number.isInteger(b.target)&&b.target>=1&&b.target<=30;
 return op==="reviewed"&&only(b,["id"])&&id(b.id);
}
function admin(op,b){
 if(op==="sheetsAdmin")return only(b,[]);
 if(!str(b?.reason,180,5))return false;
 if(op==="savePublicSheet")return only(b,["id","revision","title","description","ids","published","reason"])&&base(b)&&typeof b.published==="boolean"&&(!b.published||b.ids.length>0);
 if(op==="addSheetProblem"){
   if(!only(b,["id","external_key","platform","url","title","topic","difficulty","reason"])||!id(b.id)||!str(b.title,160,1)||!str(b.topic,60,1)||!["Easy","Medium","Hard","Unrated"].includes(b.difficulty)||typeof b.external_key!=="string")return false;
   const k=b.external_key;
   return (b.platform==="LeetCode"&&b.id==="lc:"+k&&b.url==="https://leetcode.com/problems/"+k+"/")||(b.platform==="Codeforces"&&b.id==="cf:"+k&&b.url==="https://codeforces.com/problemset/problem/"+k.replace("-","/"))||(b.platform==="CSES"&&b.id==="cses:"+k&&b.url==="https://cses.fi/problemset/task/"+k+"/");
 }
 return false;
}
module.exports={student,admin,v2};
