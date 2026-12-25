import assert from "node:assert/strict";
import {adminAuthOptions,resumeAdmin,sessionDenied,ADMIN_STORAGE_KEY} from "../admin/src/adminSession.js";
const storage={};
assert.deepEqual(adminAuthOptions(storage),{persistSession:true,storage,storageKey:ADMIN_STORAGE_KEY,autoRefreshToken:true,detectSessionInUrl:false,flowType:"pkce"});
function fixture({session=true,aal="aal2",factors=[{id:"verified",status:"verified"}],denied="",status=403}={}){
 const calls=[];
 const auth={getSession:async()=>({data:{session:session?{user:{id:"staff",email:"admin@example.test"}}:null}}),
 mfa:{getAuthenticatorAssuranceLevel:async()=>({data:{currentLevel:aal}}),listFactors:async()=>({data:{totp:factors}})}};
 const api=async op=>{calls.push(op);if(op===denied)throw Object.assign(Error("Denied"),{status});return op==="me"?{id:"staff",role:"SUPER_ADMIN",displayName:"Test Admin"}:true};
 return {auth,api,calls};
}
for(const [options,mode,calls] of [
 [{session:false},"password",[]],
 [{aal:"aal1"},"mfa",["check"]],
 [{aal:"aal1",factors:[]},"enroll",["check"]],
 [{aal:"aal2"},"console",["check","me"]],
]){
 const x=fixture(options); const result=await resumeAdmin(x.auth,x.api);assert.equal(result.mode,mode);assert.deepEqual(x.calls,calls);
 if(mode==="console")assert.equal(result.staff.name,"Test Admin");
}
for(const [denied,status] of [["check",403],["me",403],["check",401],["me",503]]){
 const x=fixture({denied,status});await assert.rejects(resumeAdmin(x.auth,x.api),e=>sessionDenied(e)===(status!==503));
}
const wrong=fixture();
await assert.rejects(resumeAdmin(wrong.auth,async op=>op==="check"?true:{id:"other",role:"SUPER_ADMIN"}),sessionDenied);
await assert.rejects(resumeAdmin(wrong.auth,async()=>false),sessionDenied);
// Expired AAL2 must challenge again without losing the underlying login.
const expired=fixture();
const result=await resumeAdmin(expired.auth,async op=>{
 if(op==="me")throw Object.assign(Error("Verify again"),{status:403,code:"MFA_EXPIRED"});
 return true;
});
assert.equal(result.mode,"mfa");assert.equal(result.factor.id,"verified");
console.log("Admin session: no session, MFA required, enrollment, AAL2 resume, membership denial, revoked session and retry passed");
