// Recover only known invalid authentication state. A network, quota, or
// permission error is not evidence that a stored session should be deleted.
const terminalCodes = new Set([
  "session_not_found", "session_expired", "refresh_token_not_found",
  "refresh_token_already_used", "bad_jwt", "user_not_found",
]);
export function isDeadSession(error) {
  return !!error && (terminalCodes.has(error.code) || error.name === "AuthSessionMissingError");
}
export function studentStorageKey(url) {
  return "sb-" + new URL(url).hostname.split(".")[0] + "-auth-token";
}
const get = (storage, key) => storage?.getItem(key) ?? null;

// The SDK normally removes expired state itself. Only if a definitive error
// persists do we remove the exact matching auth entry, never other site data.
// Re-read on changes rather than erase tokens written by another tab.
export async function readSession(auth, storage, key) {
  const before = get(storage, key);
  const first = await auth.getSession();
  if (!first.error) {
    const session = first.data?.session ?? null;
    return { session, recovered: !session && before !== null && get(storage,key) === null };
  }
  if (!isDeadSession(first.error)) throw first.error;
  const secondBefore = get(storage,key);
  const second = await auth.getSession();
  if (!second.error) return { session: second.data?.session ?? null, recovered: !second.data?.session };
  if (!isDeadSession(second.error)) throw second.error;
  if (get(storage,key) !== secondBefore) throw second.error;
  if (secondBefore !== null && storage && key) {
    storage.removeItem(key);
    storage.removeItem(key+"-user");
  }
  const final = await auth.getSession();
  if (final.error) throw final.error;
  return { session: final.data?.session ?? null, recovered: !final.data?.session };
}

export function isGoogleIntent(intent) {
  return intent === "admin-google" || intent === "student-google";
}
export function hasOAuthReturn(url) {
  const params = new URLSearchParams(url.hash.slice(1));
  return ["code","error","error_code","access_token","refresh_token","oauth"].some(key =>
    url.searchParams.has(key) || params.has(key));
}
// The allowlisted callback is preferred. If Supabase falls back to the site
// root, the same tab's staging intent + SDK PKCE verifier are still required.
export function callbackKind(href, intent) {
  const url = new URL(href);
  if (url.searchParams.get("reset-password") === "true") return "none";
  const path = url.pathname.replace(/\/$/, "") || "/";
  if (path === "/auth/callback") return isGoogleIntent(intent) ? "managed" : "orphan";
  if (path === "/" && hasOAuthReturn(url)) {
    if (isGoogleIntent(intent)) return "managed";
    // Do not interfere with existing implicit recovery/identity flows.
    if (url.searchParams.has("code")) return "orphan";
  }
  return "none";
}
