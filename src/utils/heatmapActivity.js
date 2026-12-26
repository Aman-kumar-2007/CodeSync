// These are recorded platform activities, not unique solved questions.
// GitHub calendar counts are contributions; GFG may supply problem counts.
const labels = {
    "All Platforms": ["Problem Solving Activity", "Recorded practice activity across connected DSA platforms.", "Total Activity", "activity", "activities"],
    LeetCode: ["LeetCode Activity", "Recorded LeetCode practice submissions.", "Submissions", "submission", "submissions"],
    Codeforces: ["Codeforces Activity", "Recorded Codeforces practice submissions.", "Submissions", "submission", "submissions"],
    GeeksforGeeks: ["GeeksforGeeks Activity", "Recorded GeeksforGeeks problem activity.", "Activity", "activity", "activities"],
    GitHub: ["GitHub Contribution Activity", "Recorded contributions from your synced GitHub calendar.", "Contributions", "contribution", "contributions"],
}
export function activityLabels(platform) {
    const [title, description, total, singular, plural] = labels[platform] || labels["All Platforms"]
    return { title, description, total, singular, plural }
}
export function activityCountText(platform, count) {
    const { singular, plural } = activityLabels(platform)
    return count === 0 ? "No " + plural : count + " " + (count === 1 ? singular : plural)
}
