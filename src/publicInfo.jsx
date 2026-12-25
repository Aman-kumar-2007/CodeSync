import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfService from "./pages/TermsOfService";
import Welcome from "./pages/Welcome";

// Public documents have an independent entry: no Supabase client, student
// session bootstrap, maintenance checks, or admin code is needed to read them.
let theme = "light";
try { theme = localStorage.getItem("codesync-theme") || "light"; } catch { /* storage can be disabled */ }
document.documentElement.dataset.theme = theme === "system"
  ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
  : theme === "dark" ? "dark" : "light";

const path = location.pathname.replace(/\/+$/, "");
const Page = path === "/privacy-policy" ? PrivacyPolicy : path === "/terms" ? TermsOfService : Welcome;
document.title = path === "/privacy-policy" ? "Privacy Policy | CodeSync" : path === "/terms" ? "Terms of Service | CodeSync" : "CodeSync — Your coding journey";
function PublicPage() {
  useEffect(() => {
    if (!location.hash) return;
    try { document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView(); } catch { /* malformed hash */ }
  }, []);
  return <Page />;
}
createRoot(document.getElementById("root")).render(<StrictMode><PublicPage /></StrictMode>);
