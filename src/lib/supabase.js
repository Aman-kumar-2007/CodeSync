import { createClient } from "@supabase/supabase-js"
import { callbackKind, studentStorageKey } from "../../admin/src/authRecovery"
import { LOGIN_INTENT } from "../../admin/src/loginRouting";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_KEY;
export const STUDENT_STORAGE_KEY = studentStorageKey(supabaseUrl);

export const supabase = createClient(
    supabaseUrl,
    supabaseKey,
    // Only the tab-scoped staging client may consume the Google callback.
    { auth: { storageKey: STUDENT_STORAGE_KEY, detectSessionInUrl: callbackKind(window.location.href, sessionStorage.getItem(LOGIN_INTENT)) === "none" } }
);