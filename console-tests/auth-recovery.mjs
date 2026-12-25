import assert from "node:assert/strict";
import { callbackKind, readSession, studentStorageKey, isDeadSession } from "../admin/src/authRecovery.js";
import { restoredRole, noticeTone, messages } from "../admin/src/loginRouting.js";
const root="https://codesync.example";
for (const intent of ["student-google","admin-google"]) {
  assert.equal(callbackKind(root+"/?code=new",intent),"managed");
  assert.equal(callbackKind(root+"/auth/callback?code=new",intent),"managed");
  assert.equal(callbackKind(root+"/?error=access_denied",intent),"managed");
  assert.equal(callbackKind(root+"/?reset-password=true&code=reset",intent),"none");
  assert.equal(callbackKind(root+"/dashboard?code=unrelated",intent),"none");
}
assert.equal(callbackKind(root+"/?code=old",null),"orphan");
assert.equal(callbackKind(root+"/auth/callback?code=old","student-password"),"orphan");
assert.equal(callbackKind(root+"/?reset-password=true#access_token=x",null),"none");
assert.equal(callbackKind(root+"/#access_token=legacy",null),"none");
const key=studentStorageKey("https://sample.supabase.co");
assert.equal(key,"sb-sample-auth-token");
const invalid={code:"refresh_token_not_found"};
const good={user:{id:"student"},access_token:"valid"};
const success=session=>({data:{session},error:null});
const fail=error=>({error,data:{session:null}});
function storage(value="stale"){
  const entries=new Map([[key,value],[key+"-user","old user"],["codesync-theme","dark"],["unrelated","keep"]]);
  return {getItem:k=>entries.get(k)??null,removeItem:k=>entries.delete(k),setItem:(k,v)=>entries.set(k,v)};
}
let st=storage("valid");
assert.deepEqual(await readSession({getSession:async()=>success(good)},st,key),{session:good,recovered:false});
assert.equal(st.getItem(key),"valid");
st=storage();
let calls=0;
assert.deepEqual(await readSession({getSession:async()=>++calls<3?fail(invalid):success(null)},st,key),{session:null,recovered:true});
assert.equal(calls,3);assert.equal(st.getItem(key),null);assert.equal(st.getItem(key+"-user"),null);
assert.equal(st.getItem("codesync-theme"),"dark");assert.equal(st.getItem("unrelated"),"keep");
st=storage();calls=0;
assert.equal((await readSession({getSession:async()=>{if(++calls===1){st.removeItem(key);return fail(invalid)}return success(null)}},st,key)).recovered,true);
for(const error of [{status:503},{status:429},{status:403},{name:"AuthRetryableFetchError"},new Error("offline")]){
  st=storage();calls=0;assert.equal(isDeadSession(error),false);
  await assert.rejects(readSession({getSession:async()=>{calls++;return fail(error)}},st,key));
  assert.equal(calls,1);assert.equal(st.getItem(key),"stale");
}
st=storage();calls=0;
assert.deepEqual(await readSession({getSession:async()=>{if(++calls===1){st.setItem(key,"new");return fail(invalid)}return success(good)}},st,key),{session:good,recovered:false});
assert.equal(st.getItem(key),"new");
st=storage();calls=0;
await assert.rejects(readSession({getSession:async()=>{if(++calls===2)st.setItem(key,"new");return fail(invalid)}},st,key));
assert.equal(st.getItem(key),"new");
let checks=0,refreshes=0;
const client={rpc:()=>({abortSignal:async()=>++checks===1?{error:{code:"PGRST301"},status:401}:{data:"student"}}),
auth:{refreshSession:async()=>{refreshes++;return success(good)}}};
assert.equal(await restoredRole(client,"student"),"student");assert.equal(refreshes,1);assert.equal(checks,2);
checks=0;await assert.rejects(restoredRole(client,"different"));
const offline={rpc:()=>({abortSignal:async()=>({error:{code:"network"},status:503})}),auth:{refreshSession:async()=>{throw Error("should not refresh")}}};
await assert.rejects(restoredRole(offline));
assert.equal(noticeTone(messages["use-admin"]),"error");
assert.equal(noticeTone(messages.denied),"error");
assert.equal(noticeTone(messages.expired),"warning");
assert.equal(noticeTone(messages["signed-out"]),"success");
console.log("PASS: managed and orphan OAuth paths, recovery link preservation, bounded stale session recovery, transient errors, tab-race guard, server role recheck, notice severity");
