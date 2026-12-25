import assert from "node:assert/strict";
import {accountRole,roleNotice,clearStaged,moveStudent,LOGIN_INTENT,installHistoryGuard} from "../admin/src/loginRouting.js";
import {ADMIN_STORAGE_KEY} from "../admin/src/adminSession.js";
for(const role of ["student","admin","disabled","suspended","invalid"]){
 assert.equal(await accountRole({rpc:name=>({abortSignal:async()=>{assert.equal(name,"cs_my_login_role");return{data:role}}})}),role)
}
await assert.rejects(accountRole({rpc:()=>({abortSignal:async()=>({data:"unexpected"})})}));
assert.equal(roleNotice("student","admin"),"denied");
assert.equal(roleNotice("admin","student"),"use-admin");
assert.equal(roleNotice("admin","admin"),null);
assert.equal(roleNotice("student","student"),null);
assert.equal(roleNotice("disabled","admin"),"disabled");
assert.equal(roleNotice("suspended","student"),"suspended");
const calls=[];
const session={access_token:"access",refresh_token:"refresh",user:{id:"student"}};
const storage={removeItem:key=>calls.push(["remove",key])};
const source={auth:{stopAutoRefresh:async()=>calls.push("stop"),getSession:async()=>({data:{session}}),signOut:async()=>{calls.push("source-signout");return{}}}};
const target={auth:{getSession:async()=>({data:{session:null}}),setSession:async tokens=>{calls.push(["target",tokens]);return{data:{session}}}}};
await moveStudent(source,target,storage);
assert.deepEqual(calls,["stop",["target",{access_token:"access",refresh_token:"refresh"}],["remove",ADMIN_STORAGE_KEY],["remove",ADMIN_STORAGE_KEY+"-code-verifier"],["remove",ADMIN_STORAGE_KEY+"-user"],["remove",ADMIN_STORAGE_KEY+"-flows-code-verifier"],["remove",LOGIN_INTENT]]);
calls.length=0;
await assert.rejects(moveStudent(source,{auth:{...target.auth,setSession:async()=>({error:true})}},storage));
assert(!calls.some(c=>Array.isArray(c)&&c[0]==="remove"));
calls.length=0; await clearStaged(source,storage); assert(calls.includes("source-signout"));
const events={}; const doc={documentElement:{style:{}}};let reload=false;
installHistoryGuard({addEventListener:(k,v)=>events[k]=v,location:{reload:()=>reload=true}},doc);
events.pagehide({persisted:true});assert.equal(doc.documentElement.style.visibility,"hidden");
events.pageshow({persisted:true});assert(reload);
console.log("PASS: verified role routing, wrong mode, session handoff, failed transfer, BFCache revalidation");
