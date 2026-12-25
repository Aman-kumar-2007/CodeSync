import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY;

export const supabase = createClient(
    supabaseUrl,
    supabaseKey,
    // Only the tab-scoped staging client may consume the Google callback.
    { auth: { detectSessionInUrl: !/^\/auth\/callback\/?$/.test(window.location.pathname) } }
);