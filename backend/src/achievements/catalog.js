// Stable IDs persist independently of display names and translations.
const catalog = [];
const tiers = ["Common", "Rare", "Epic", "Legendary", "Mythic"];
function series(metric, group, icon, targets, names, label, levels) {
  targets.forEach((goal, i) =>
    catalog.push({
      id: metric + "-" + goal,
      metric,
      group,
      goal,
      icon,
      name: names[i],
      rarity: levels[i] === 5 ? "Exclusive" : tiers[levels[i]],
      description: label.replace("#", goal.toLocaleString("en-IN")),
    }),
  );
}
series(
  "solved",
  "Problems",
  "code",
  [50, 100, 250, 500, 1000, 2000, 5000],
  [
    "Code Explorer",
    "Rising Coder",
    "Problem Hunter",
    "Code Warrior",
    "Algorithm Master",
    "Code Conqueror",
    "Algorithm Legend",
  ],
  "Solve # problems across verified coding accounts.",
  [0, 1, 1, 2, 3, 3, 4],
);
series(
  "streak",
  "Streak",
  "flame",
  [50, 100, 200, 365, 500, 1000],
  [
    "Unstoppable",
    "Century Coder",
    "Relentless",
    "Legendary Coder",
    "Beyond Limits",
    "Immortal",
  ],
  "Reach a #‑day coding streak.",
  [1, 2, 2, 3, 3, 4],
);
series(
  "hard",
  "Problems",
  "gem",
  [10, 50, 100, 250],
  [
    "Challenge Accepted",
    "Hard Hitter",
    "Complexity Crusher",
    "Fearless Solver",
  ],
  "Solve # hard problems on verified platforms.",
  [1, 2, 3, 4],
);
series(
  "contests",
  "Contests",
  "trophy",
  [1, 10, 25, 50, 100],
  [
    "First Round",
    "Contest Regular",
    "Contest Warrior",
    "Arena Veteran",
    "Centurion",
  ],
  "Participate in # recorded contests.",
  [0, 1, 2, 2, 3],
);
series(
  "cf",
  "Rating",
  "chart",
  [1200, 1400, 1600, 1900, 2100],
  ["Pupil", "Specialist", "Expert", "Candidate Master", "Master"],
  "Reach a Codeforces rating of #.",
  [1, 1, 2, 3, 4],
);
series(
  "lc",
  "Rating",
  "chart",
  [1500, 1700, 1900, 2200],
  ["On the Board", "Climbing Fast", "Peak Performer", "Summit Solver"],
  "Reach a LeetCode contest rating of #.",
  [0, 1, 2, 3],
);
series(
  "top",
  "Leaderboard",
  "medal",
  [1],
  ["Elite Coder"],
  "Currently ranked in the CodeSync top 10 with a positive score.",
  [2],
);
series(
  "first",
  "Leaderboard",
  "crown",
  [1],
  ["Leaderboard Champion"],
  "Currently ranked #1 on CodeSync with a positive score.",
  [5],
);
series(
  "reviews",
  "Revision",
  "repeat",
  [50, 100, 250, 500],
  ["Recall Builder", "Revision Master", "Memory Champion", "Practice Legend"],
  "Complete # successful Smart Revision attempts.",
  [0, 1, 2, 3],
);
series(
  "sheet",
  "Revision",
  "layers",
  [1],
  ["Sheet Conqueror"],
  "Successfully revise every question in a nonempty sheet.",
  [2],
);
series(
  "all",
  "Platforms",
  "layers",
  [4],
  ["Multi-Platform Coder"],
  "Verify all four supported platforms.",
  [1],
);
series(
  "git",
  "GitHub",
  "branch",
  [100, 500, 1000, 2000],
  [
    "First Hundred",
    "Commitment",
    "Contribution Milestone",
    "Contribution Champion",
  ],
  "Reach # contributions on the synced GitHub calendar.",
  [0, 1, 2, 3],
);
series(
  "topic",
  "Topics",
  "book",
  [50, 100, 250],
  ["Deep Dive", "Topic Specialist", "Topic Master"],
  "Record # solved problems in one synced topic.",
  [1, 2, 3],
);
series(
  "daily",
  "Problems",
  "bolt",
  [10],
  ["Daily Champion"],
  "Record 10 distinct LeetCode or Codeforces solves in one day (IST).",
  [2],
);
series(
  "comeback",
  "Streak",
  "rocket",
  [1],
  ["Comeback Warrior"],
  "Return after at least 14 inactive days.",
  [1],
);
module.exports = catalog;
