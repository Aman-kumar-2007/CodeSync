// Only fixed same-origin routes are used. The PKCE verifier stays in the admin SDK's
// tab-scoped storage, separate from student auth. Never accept tokens from the URL.
export const ADMIN_PATH = "/admin";
export const ADMIN_LOGIN_PATH = "/login?mode=admin";
export const ADMIN_OAUTH_PATH = "/admin?oauth=1";

export const OAUTH_CALLBACK_PATH = "/auth/callback";

export async function startAdminGoogle(auth, origin, navigate = url => location.replace(url)) {
  const previous = await auth.getSession();
  if (previous.error) throw previous.error;
  if (previous.data.session) {
    const signedOut = await auth.signOut({ scope: "local" });
    if (signedOut.error) throw signedOut.error;
  }
  const result = await auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: new URL(OAUTH_CALLBACK_PATH, origin).href,
      queryParams: { prompt: "select_account" },
      skipBrowserRedirect: true,
    },
  });
  if (result.error) throw result.error;
  if (!result.data?.url) throw Error("Google sign-in unavailable.");
  navigate(result.data.url);
}

// Explicit exchange once, before any membership or MFA decision. An error/canceled
// callback must never continue with an unrelated previous session.
export async function finishAdminOAuth(auth, href, replaceUrl, cleanPath = ADMIN_PATH) {
  const url = new URL(href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const callback = url.searchParams.has("oauth") || url.searchParams.has("code") ||
    url.searchParams.has("error") || url.searchParams.has("error_code") ||
    url.searchParams.has("access_token") || url.searchParams.has("refresh_token") ||
    hash.has("error") || hash.has("error_code") || hash.has("access_token") ||
    hash.has("refresh_token");
  if (!callback) return false;
  const codes = url.searchParams.getAll("code");
  const flows = url.searchParams.getAll("sb_flow_id");
  const failed = flows.length>1 || url.searchParams.has("error") || url.searchParams.has("error_code") ||
    url.searchParams.has("access_token") || url.searchParams.has("refresh_token") ||
    hash.has("error") || hash.has("error_code") || hash.has("access_token") ||
    hash.has("refresh_token") || codes.length !== 1 || !codes[0];
  // Remove provider parameters immediately, including in the error case.
  replaceUrl(cleanPath);
  if (failed) throw Error("Google sign-in was not completed.");
  const {data,error} = flows.length ? await auth.exchangeCodeForSession(codes[0],{flowId:flows[0]}) : await auth.exchangeCodeForSession(codes[0]);
  if (error || !data?.session) throw Error("Google session could not be verified. Start sign-in again.");
  return true;
}
