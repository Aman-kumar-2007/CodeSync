import { supabase } from "../lib/supabase";
const base =
  (
    import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com"
  ).replace(/\/$/, "") + "/api/";
export async function request(path = "", body, method = body ? "POST" : "GET") {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error("Please sign in again.");
  const r = await fetch(
    base + (path.startsWith("lc-import/") ? "" : "revision/") + path,
    {
      method,
      headers: {
        Authorization: "Bearer " + session.access_token,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(60000),
    },
  );
  const data = await r.json().catch(() => null);
  if (!r.ok || !data)
    throw Error(data?.message || "Request failed. Check deployment and retry.");
  return data;
}

const calendarTransaction = "codesync_google_calendar_transaction";

export async function startCalendarConnection() {
  const { url, state, binding } = await request("google/connect", {});
  if (!state || !binding)
    throw Error("Calendar connection was not completed. Please reconnect.");
  sessionStorage.setItem(calendarTransaction, JSON.stringify({ state, binding }));
  window.location.assign(url);
}

export function takeCalendarCallback() {
  const url = new URL(window.location.href);
  const params = new URLSearchParams(url.hash.slice(1));
  const code = params.get("calendarCode"), state = params.get("calendarState");
  if (!code && !state && !url.searchParams.has("calendar")) return;
  url.hash = "";
  url.searchParams.delete("calendar");
  // Remove the code from the URL before making any completion request.
  window.history.replaceState(window.history.state, "", url);
  try {
    const pending = JSON.parse(sessionStorage.getItem(calendarTransaction));
    if (code && state && pending?.state === state && pending.binding) {
      sessionStorage.removeItem(calendarTransaction);
      return { code, state, binding: pending.binding };
    }
  } catch {}
  return null;
}
