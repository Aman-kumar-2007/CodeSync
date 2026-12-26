import {
  LayoutGrid,
  Library,
  Layers,
  ListChecks,
  Shuffle,
  CalendarDays,
  ChartColumn,
  SlidersHorizontal,
} from "lucide-react";
export const sections = [
  "Overview",
  "Question Library",
  "My Sheets",
  "Revision Queue",
  "Random Practice",
  "Calendar",
  "Analytics",
  "Settings",
];
export const icons = [
  LayoutGrid,
  Library,
  Layers,
  ListChecks,
  Shuffle,
  CalendarDays,
  ChartColumn,
  SlidersHorizontal,
];
export const pathFor = (i) =>
  "/revision/" +
  [
    "overview",
    "library",
    "sheets",
    "queue",
    "practice",
    "calendar",
    "analytics",
    "settings",
  ][i];
export const pageFor = (i) => "Smart Revision · " + sections[i];
export const indexFor = (p) => sections.findIndex((_, i) => pageFor(i) === p);
// Use a canonical URL for every student workspace page. Existing revision
// links and the legacy import shortcut remain valid.
const pagePaths = {
  Dashboard: "/",
  Analytics: "/analytics",
  "Student Profile": "/profile",
  Leaderboard: "/leaderboard",
  Contests: "/contests",
  Notifications: "/notifications",
  Settings: "/settings",
  "Smart Sheets": "/sheets",
  SyncMate: "/mentor",
  "Smart Learning Roadmap": "/roadmap",
};
export function pagePath(page) {
  const i = indexFor(page);
  return i >= 0 ? pathFor(i) : Object.hasOwn(pagePaths, page) ? pagePaths[page] : null;
}
export function initialPage(path) {
  const normalized = path.replace(/\/+$/, "") || "/";
  if (normalized === "/dsa-import") return pageFor(7);
  const i = sections.findIndex((_, i) => pathFor(i) === normalized);
  if (i >= 0) return pageFor(i);
  return Object.keys(pagePaths).find(page => pagePaths[page] === normalized) || "Dashboard";
}
