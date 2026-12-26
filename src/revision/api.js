import { supabase } from "../lib/supabase";
const base =
  (
    import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com"
  ).replace(/\/$/, "") + "/api/";
export async function request(path = "", body, method = body ? "POST" : "GET") {
  const {
    data: { session }, error,
  } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw Error("Please sign in again.");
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
