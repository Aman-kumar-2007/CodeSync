import FeedbackHost from "./feedback/FeedbackHost"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import "./index.css"
import "./motion/motion.css"
import App from "./App.jsx"
import { finishGitHubVerification } from "./lib/githubVerification"

// Apply the saved theme before React renders the application.
const savedTheme = localStorage.getItem("codesync-theme") || "light"

const actualTheme =
    savedTheme === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
        : savedTheme

document.documentElement.dataset.theme = actualTheme

const root = createRoot(document.getElementById("root"))

if (window.location.pathname === "/github-verification") {
    const showStatus = (message) => root.render(<main className="p-8">{message}</main>)

    showStatus("Completing GitHub verification…")
    finishGitHubVerification().then(
        () => showStatus("GitHub connected successfully. You can close this window and return to CodeSync."),
        (error) => showStatus(error.message),
    )
} else {
    root.render(
        <StrictMode>
            <BrowserRouter>
                <App />
                <FeedbackHost />
            </BrowserRouter>
        </StrictMode>,
    )
}
