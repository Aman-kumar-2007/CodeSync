// Only this catalog can create new awards. Solving milestones share one slot.
const tiers = [
  [50, "First Fifty", "Rare"],
  [250, "Problem Hunter", "Epic"],
  [500, "Code Warrior", "Legendary"],
  [1000, "Algorithm Master", "Mythic"],
  [2000, "Code Conqueror", "Mythic"],
  [5000, "Algorithm Legend", "Exclusive"],
];
const milestones = tiers.map(([goal, name, rarity], index) => ({
  id: "solved-" + goal,
  metric: "solved",
  group: "Problems",
  icon: "code",
  goal,
  name,
  rarity,
  description:
    "Solve " +
    goal.toLocaleString("en-IN") +
    " problems across verified coding accounts.",
  level: index + 1,
  nextGoal: tiers[index + 1]?.[0] ?? null,
}));
function define([metric, goal, name, group, icon, rarity, description]) {
  return {
    id: metric + "-" + goal,
    metric,
    goal,
    name,
    group,
    icon,
    rarity,
    description,
  };
}
const current = [
  ...milestones,
  ...[
    [
      "hard",
      100,
      "Hard Hundred",
      "Problems",
      "gem",
      "Mythic",
      "Solve 100 hard problems on verified coding platforms.",
    ],
    [
      "cf",
      1600,
      "Codeforces Expert",
      "Rating",
      "chart",
      "Legendary",
      "Reach a Codeforces rating of 1,600 after competing.",
    ],
    [
      "lc",
      1900,
      "LeetCode Elite",
      "Rating",
      "chart",
      "Legendary",
      "Reach a LeetCode contest rating of 1,900.",
    ],
    [
      "git",
      1000,
      "Commitment",
      "GitHub",
      "branch",
      "Epic",
      "Reach 1,000 contributions on your synced GitHub calendar.",
    ],
    [
      "top",
      1,
      "Elite Coder",
      "Leaderboard",
      "medal",
      "Legendary",
      "Hold rank 2–10 within the top 10% of positive scores.",
    ],
    [
      "first",
      1,
      "Champion",
      "Leaderboard",
      "crown",
      "Exclusive",
      "Hold the #1 CodeSync rank with a positive score.",
    ],
  ].map(define),
];
const annual = [
  [
    "active",
    200,
    "Year in Motion",
    "Consistency",
    "bolt",
    "Legendary",
    "Be active on 200 different days across verified platforms.",
  ],
  [
    "streak",
    100,
    "Iron Rhythm",
    "Consistency",
    "flame",
    "Mythic",
    "Stay active for 100 consecutive days in the same year.",
  ],
  [
    "contests",
    25,
    "Arena Elite",
    "Contests",
    "trophy",
    "Epic",
    "Compete in 25 different contests recorded in rating history.",
  ],
  [
    "reviews",
    150,
    "Recall Master",
    "Revision",
    "repeat",
    "Legendary",
    "Successfully revise 150 different questions manually.",
  ],
].map(define);
module.exports = { current, annual, milestones };
