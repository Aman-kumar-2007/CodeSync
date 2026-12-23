import React from "react";
import { CodeXml, GitBranch, Trophy, Activity, Flame, Medal, ArrowDownWideNarrow, ChevronDown } from "lucide-react";

export const rankingOptions = [
  ["all", "All metrics"],
  ["questions", "Questions solved"],
  ["lc_solved", "LeetCode solved"],
  ["cf_solved", "Codeforces solved"],
  ["gfg_solved", "GFG solved"],
  ["github_contributions", "GitHub contributions"],
  ["current_streak", "Current streak"],
  ["max_streak", "Longest streak"],
  ["lc_rating", "LeetCode rating"],
  ["cf_rating", "Codeforces rating"],
  ["score", "CodeSync Score"],
  ["active_days", "Active days (period)"],
  ["dev_days", "Development days (period)"],
  ["cp_days", "CP days (period)"],
  ["dsa_days", "DSA days (period)"],
  ["period_submissions", "Submissions (period)"],
  ["period_github_contributions", "GitHub contributions (period)"],
];
export const rankKey = metric => metric === "all" ? "current_streak" : metric;
export const metricLabel = metric => rankingOptions.find(([k]) => k === rankKey(metric))?.[1] || "Current streak";
export const value = n => n == null || !Number.isFinite(Number(n)) ? "—" : Number(n).toLocaleString("en-IN");
export const metricValue = (r, key, days) => {
  if (r?.[key] == null) return "—";
  const n = value(r[key]);
  return ["current_streak","max_streak"].includes(key) ? n + "d" : ["active_days","dev_days","cp_days","dsa_days"].includes(key) ? n + "/" + days + "d" : n;
};
export function RankingSelect({ metric, onChange }) {
  return <label className="range perf-sort" title={metric === "all" ? "All metrics · sorted by current streak" : "Rank by " + metricLabel(metric)}>
    <ArrowDownWideNarrow aria-hidden="true"/><span>Rank by</span>
    <select aria-label="Ranking metric" value={metric} onChange={e => onChange(e.target.value)}>
    {rankingOptions.map(([k,t]) => <option key={k} value={k}>{t}</option>)}
  </select><ChevronDown aria-hidden="true"/></label>;
}
export const performanceFields = [
  ["questions","Total solved (tracked platforms)"],["lc_solved","LeetCode solved"],
  ["cf_solved","Codeforces solved"],["gfg_solved","GFG solved"],
  ["github_contributions","GitHub contributions (year calendar)"],["github_repositories","GitHub public repositories"],
  ["lc_rating","LeetCode current rating"],["cf_rating","Codeforces current rating"],
  ["lc_max_rating","LeetCode peak rating"],["cf_max_rating","Codeforces peak rating"],
  ["lc_contests","LeetCode contests"],["cf_contests","Codeforces contests"],
  ["current_streak","Current streak (days)"],["max_streak","Longest recorded streak (days)"],
  ["score","CodeSync Score"],["rank","Global rank"],
  ["active_days","Active days (period)"],["dev_days","Development days (period)"],
  ["cp_days","CP days (period)"],["dsa_days","DSA days (period)"],
  ["period_submissions","Recorded submissions (period)"],["period_github_contributions","GitHub contributions (period)"],
];
export const performanceExportKeys = [...performanceFields.map(([k])=>k),"solved_platforms","stats_updated_at","period_start","period_end","period_days"];
export const performanceHeaders = ["Questions solved","GitHub · year","Contest ratings","Streaks","CodeSync Score","Period activity"];
export function performanceCells(r, days) {
  return [
    <div className="perf-cell"><b>{value(r.questions)}</b><small>LC {value(r.lc_solved)} · CF {value(r.cf_solved)} · GFG {value(r.gfg_solved)}</small><small>{r.solved_platforms ?? 0}/3 platforms synced</small></div>,
    <div className="perf-cell"><b>{value(r.github_contributions)}</b><small>{value(r.github_repositories)} public repos</small></div>,
    <div className="perf-cell"><b>LC {value(r.lc_rating)}</b><small>CF {value(r.cf_rating)}</small></div>,
    <div className="perf-cell"><b>{metricValue(r,"current_streak",days)}</b><small>Best {metricValue(r,"max_streak",days)}</small></div>,
    <div className="perf-cell"><b>{value(r.score)}</b><small>Global {r.rank == null ? "—" : "#" + value(r.rank)}</small></div>,
    <div className="perf-cell"><b>{metricValue(r,"active_days",days)} active</b><small>Dev {value(r.dev_days)} · CP {value(r.cp_days)} · DSA {value(r.dsa_days)}d</small><small>{value(r.period_submissions)} submissions · {value(r.period_github_contributions)} GitHub</small></div>,
  ];
}

export function PerformanceSummary({ r, days }) {
  return <div className="perf-summary">
    {[
      [CodeXml,"Questions solved",value(r.questions),`LC ${value(r.lc_solved)} · CF ${value(r.cf_solved)} · GFG ${value(r.gfg_solved)}`],
      [GitBranch,"GitHub · year",value(r.github_contributions),`${value(r.github_repositories)} public repositories`],
      [Trophy,"Contest ratings",`LC ${value(r.lc_rating)}`,`CF ${value(r.cf_rating)} · Contests LC ${value(r.lc_contests)} / CF ${value(r.cf_contests)}`],
      [Flame,"Current streak",metricValue(r,"current_streak",days),`Longest ${metricValue(r,"max_streak",days)}`],
      [Medal,"CodeSync Score",value(r.score),`Global rank ${r.rank == null ? "—" : "#" + value(r.rank)}`],
      [Activity,`Last ${days} days`,metricValue(r,"active_days",days),`${value(r.period_submissions)} submissions · ${value(r.period_github_contributions)} GitHub contributions`],
    ].map(([I,title,note,sub]) => <div className="perf-stat" key={title}>
      <span><I size={16}/>{title}</span><strong>{note}</strong><small>{sub}</small>
    </div>)}
  </div>;
}
export function PerformanceNote({days}) {
  return <p className="perf-note">Solved counts and ratings are the latest verified platform snapshots; GitHub total is its synced year calendar. Activity and submissions use the last {days} days. Streaks use recorded history through today (IST). “—” means unavailable; totals include only synced platforms. Submissions are not unique solved questions.</p>;
}
