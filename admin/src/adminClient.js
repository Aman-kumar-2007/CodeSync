import { createClient } from "@supabase/supabase-js";
import { adminAuthOptions } from "./adminSession.js";

let client;
export function getAdminClient() {
  if (client) return client;
  const { VITE_SUPABASE_URL, VITE_SUPABASE_KEY } = import.meta.env;
  if (!VITE_SUPABASE_URL || !VITE_SUPABASE_KEY) throw Error("CodeSync authentication is not configured.");
  client = createClient(VITE_SUPABASE_URL, VITE_SUPABASE_KEY, {
    auth: adminAuthOptions(window.sessionStorage),
  });
  return client;
}
