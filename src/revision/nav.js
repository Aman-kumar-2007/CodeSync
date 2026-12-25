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
export function initialPage(path) {
  if (path === "/settings" || path === "/settings/") return "Settings";
  if (path === "/sheets" || path === "/sheets/") return "Smart Sheets";
  if (path === "/mentor" || path === "/mentor/") return "SyncMate";
  if (path === "/roadmap" || path === "/roadmap/") return "Smart Learning Roadmap";
  const i =
    path === "/dsa-import"
      ? 7
      : sections.findIndex((_, i) => pathFor(i) === path);
  return i < 0 ? "Dashboard" : pageFor(i);
}
