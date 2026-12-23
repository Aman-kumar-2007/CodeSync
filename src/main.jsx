import FeedbackHost from "./feedback/FeedbackHost"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { BrowserRouter } from "react-router"
import "./index.css"
import "./motion/motion.css"
import App from "./App.jsx"
import {SiteControlsProvider} from "./lib/SiteControls"

// Apply the saved theme before React renders the application.
const savedTheme = localStorage.getItem("codesync-theme") || "light"

const actualTheme =
    savedTheme === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
        : savedTheme

document.documentElement.dataset.theme = actualTheme

createRoot(document.getElementById("root")).render(
    <StrictMode>
        <BrowserRouter>
            <SiteControlsProvider><App /><FeedbackHost /></SiteControlsProvider>
        </BrowserRouter>
    </StrictMode>,
)