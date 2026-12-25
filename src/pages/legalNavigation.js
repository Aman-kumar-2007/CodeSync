// Navigation hints only — never credentials, auth status or arbitrary redirect URLs.
// All return destinations still go through CodeSync's ordinary authentication guards.
const destinations = Object.freeze({
  home: { href: "/", label: "Back" },
  login: { href: "/login", label: "Back" },
  "admin-login": { href: "/login?mode=admin", label: "Back" },
  settings: { href: "/settings", label: "Back to Settings" },
  revision: { href: "/revision/settings", label: "Back to Revision Settings" },
  roadmap: { href: "/roadmap", label: "Back to Roadmap" },
  mentor: { href: "/mentor", label: "Back to SyncMate" },
});

export function legalOrigin({ search = "", referrer = "", origin = "" } = {}) {
  const hint = new URLSearchParams(search).get("from");
  if (hint && Object.hasOwn(destinations, hint)) return hint;
  try {
    const previous = new URL(referrer);
    if (previous.origin !== origin) return "home";
    const path = previous.pathname.replace(/\/+$/, "") || "/";
    if (path === "/login") return previous.searchParams.get("mode") === "admin" ? "admin-login" : "login";
    for (const key of ["settings", "revision", "roadmap", "mentor"]) {
      if (destinations[key].href === path) return key;
    }
  } catch { /* missing or invalid referrer */ }
  return "home";
}

function currentOrigin() {
  return legalOrigin({
    search: window.location.search,
    origin: window.location.origin,
    referrer: document.referrer,
  });
}

export function legalBack() {
  return destinations[currentOrigin()];
}

// Preserve the same return context when crossing between the two legal documents.
export function relatedLegalHref(path) {
  if (path !== "/privacy-policy" && path !== "/terms") return "/";
  const from = currentOrigin();
  return from === "home" ? path : `${path}?from=${from}`;
}
