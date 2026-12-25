import { ADMIN_STORAGE_KEY } from "./adminSession.js";
import { readSession, isDeadSession } from "./authRecovery.js";
export const LOGIN_NOTICE = "codesync-login-notice-v1";
export const LOGIN_INTENT = "codesync-login-intent-v1";
const roles = ["admin","student","suspended","disabled","invalid"];
export const messages = {
  denied: "This account does not have active admin access. Use Student Login for a student account.",
  "use-admin": "This is a staff account. Please use Admin Login and complete MFA.",
  disabled: "This staff account is disabled. Contact CodeSync support.",
  suspended: "This account is suspended. Contact CodeSync support.",
  expired: "Your session expired. Please sign in again.",
  oauth: "Google sign-in was not completed. Please try again.",
  "signed-out": "Signed out successfully.",
  unavailable: "Account verification is unavailable. Please try again.",
};
export function loginPath(admin = false) { return admin ? "/login?mode=admin" : "/login"; }
export function sendToLogin(reason, admin = false) {
  if (messages[reason]) sessionStorage.setItem(LOGIN_NOTICE,reason);
  else sessionStorage.removeItem(LOGIN_NOTICE);
  location.replace(loginPath(admin));
}
export async function accountRole(client) {
  const {data,error} = await client.rpc("cs_my_login_role").abortSignal(AbortSignal.timeout(12000));
  if (error) throw Object.assign(Error("Account verification unavailable. Please try again."), {code:error.code});
  if (!roles.includes(data)) throw Error("Account verification unavailable. Please try again.");
  return data;
}
// Expired JWTs can be rejected before the role RPC executes. Attempt one
// SDK refresh, then require the same authoritative role check again.
export async function restoredRole(client, expectedUserId) {
  try { return await accountRole(client); }
  catch (error) {
    if (!["PGRST301","PGRST303","bad_jwt"].includes(error.code)) throw error;
    const refreshed = await client.auth.refreshSession();
    if (refreshed.error) { if (isDeadSession(refreshed.error)) return "invalid"; throw refreshed.error; }
    if (!refreshed.data?.session) return "invalid";
    if (expectedUserId && refreshed.data.session.user?.id !== expectedUserId) throw Error("Account changed. Please retry.");
    return accountRole(client);
  }
}
export function noticeTone(notice) {
  if (notice === messages["signed-out"]) return "success";
  if (notice === messages.expired || /too many attempts|try again in a minute/i.test(notice)) return "warning";
  return "error";
}
export function roleNotice(role, expected) {
  if (role === "invalid") return "expired";
  if (role === "disabled" || role === "suspended") return role;
  if (expected === "admin" && role !== "admin") return "denied";
  if (expected === "student" && role !== "student") return "use-admin";
  return null;
}
export function discardStage(storage) {
  storage.removeItem(ADMIN_STORAGE_KEY);
  storage.removeItem(ADMIN_STORAGE_KEY+"-code-verifier");
  storage.removeItem(ADMIN_STORAGE_KEY+"-user");
  storage.removeItem(ADMIN_STORAGE_KEY+"-flows-code-verifier");
  for(let i=(storage.length||0)-1;i>=0;i--){
    const key=storage.key(i);
    if(key?.startsWith(ADMIN_STORAGE_KEY+"-flow")&&key.endsWith("-code-verifier"))storage.removeItem(key);
  }
  storage.removeItem(LOGIN_INTENT);
}
export async function clearStaged(client, storage = sessionStorage) {
  try { await client.auth.signOut({scope:"local"}); }
  finally {
    try { await client.auth.stopAutoRefresh(); }
    finally { discardStage(storage); }
  }
}
// Transfer only after verified student role. Signing out source after setSession
// would revoke the very same refresh token, so discard only staging storage.
export async function moveStudent(source, target, storage = sessionStorage, studentAuthStorage, studentKey) {
  await source.auth.stopAutoRefresh();
  const {data,error}=await source.auth.getSession();
  if(error||!data?.session)throw Error("Session expired. Please sign in again.");
  const {access_token,refresh_token,user}=data.session;
  const previous=await readSession(target.auth,studentAuthStorage,studentKey);
  if(previous.session && previous.session.access_token!==access_token){
    const signedOut=await target.auth.signOut({scope:"local"});
    if(signedOut.error)throw signedOut.error;
  }
  const result=await target.auth.setSession({access_token,refresh_token});
  if(result.error||result.data?.session?.user?.id!==user.id)throw Error("Unable to establish student session.");
  discardStage(storage);
}
export function installHistoryGuard(win = window, doc = document) {
  win.addEventListener("pagehide", e=>{if(e.persisted)doc.documentElement.style.visibility="hidden";});
  win.addEventListener("pageshow", e=>{if(e.persisted){doc.documentElement.style.visibility="hidden";win.location.reload();}});
}
