import { supabase } from "./supabase"

const apiUrl = import.meta.env.VITE_API_URL || "https://codesync-su2x.onrender.com"
const pendingKey = "codesync-github-verification"

export async function openGitHubVerification(token, name, features) {
    const response = await fetch(`${apiUrl}/api/verification/github/start`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
    })
    const { authorizationUrl, state, browserNonce, error } = await response.json()

    if (!response.ok || !authorizationUrl || !state || !browserNonce) {
        throw new Error(error || "Unable to start GitHub verification.")
    }

    // Share the browser proof with the same-origin return page, without relying on
    // third-party cookies or on GitHub preserving the popup's opener.
    localStorage.setItem(pendingKey, JSON.stringify({ state, browserNonce }))
    const popup = window.open(authorizationUrl, name, features)
    if (!popup) localStorage.removeItem(pendingKey)
    return popup
}

export async function finishGitHubVerification() {
    const params = new URLSearchParams(window.location.hash.slice(1))
    window.history.replaceState(null, "", window.location.pathname)

    const state = params.get("state")
    const receipt = params.get("receipt")
    const pending = JSON.parse(localStorage.getItem(pendingKey))
    if (!state || !receipt || pending?.state !== state || !pending.browserNonce) {
        throw new Error("Restart GitHub verification from the browser where you use CodeSync.")
    }
    localStorage.removeItem(pendingKey)

    const { data: { session } } = await supabase.auth.getSession()
    if (!session?.access_token) {
        throw new Error("Sign in to CodeSync and restart GitHub verification.")
    }

    const response = await fetch(`${apiUrl}/api/verification/github/finish`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${session.access_token}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ state, receipt, browserNonce: pending.browserNonce }),
    })
    if (!response.ok) {
        throw new Error("GitHub verification could not be completed. Return to CodeSync and try again.")
    }
}
