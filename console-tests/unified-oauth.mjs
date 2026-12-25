import assert from "node:assert/strict";
import {startAdminGoogle,finishAdminOAuth,ADMIN_PATH,ADMIN_LOGIN_PATH,ADMIN_OAUTH_PATH,OAUTH_CALLBACK_PATH} from "../admin/src/adminOAuth.js";
const origin="https://codesync.example";
const calls=[];
const auth={
 getSession:async()=>({data:{session:{access_token:"old-test"}}}),
 signOut:async args=>{calls.push(["logout",args]);return{};},
 signInWithOAuth:async args=>{calls.push(["oauth",args]);return{data:{url:"https://provider.example/authorize"}};},
 exchangeCodeForSession:async code=>{calls.push(["exchange",code]);return{data:{session:{}}};},
};
await startAdminGoogle(auth,origin,url=>calls.push(["replace",url]));
assert.deepEqual(calls,[["logout",{scope:"local"}],["oauth",{provider:"google",options:{redirectTo:origin+OAUTH_CALLBACK_PATH,queryParams:{prompt:"select_account"},skipBrowserRedirect:true}}],["replace","https://provider.example/authorize"]]);
const clean=path=>calls.push(["clean",path]);
await finishAdminOAuth(auth,origin+OAUTH_CALLBACK_PATH+"?code=neutral",clean,OAUTH_CALLBACK_PATH);
assert.deepEqual(calls.slice(-2),[["clean",OAUTH_CALLBACK_PATH],["exchange","neutral"]]);
await finishAdminOAuth(auth,origin+ADMIN_OAUTH_PATH+"&code=one-use",clean);
assert.deepEqual(calls.slice(-2),[["clean",ADMIN_PATH],["exchange","one-use"]]);
for(const suffix of ["/admin?oauth=1","/admin?oauth=1&error=access_denied","/admin?code=a&code=b","/admin?code=a&access_token=x","/admin#access_token=x","/admin?oauth=1#refresh_token=x"]){
 const before=calls.length;
 await assert.rejects(finishAdminOAuth(auth,origin+suffix,clean));
 assert.deepEqual(calls.slice(before),[["clean",ADMIN_PATH]]);
}
const n=calls.length;
await finishAdminOAuth(auth,origin+ADMIN_PATH,clean);assert.equal(calls.length,n);
await assert.rejects(finishAdminOAuth({...auth,exchangeCodeForSession:async()=>({error:Error("expired code")})},origin+"/admin?code=bad",clean));
await assert.rejects(startAdminGoogle({...auth,signOut:async()=>({error:Error("offline")})},origin));
assert.equal(ADMIN_LOGIN_PATH,"/login?mode=admin");
console.log("Unified OAuth: same-origin callback, old session cleanup, explicit PKCE exchange, error/cancel/duplicate token rejection, no callback on reload passed");
