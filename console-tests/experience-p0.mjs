import assert from "node:assert/strict";
import { initialPage, pagePath, pageFor, sections } from "../src/revision/nav.js";
import { activityLabels, activityCountText } from "../src/utils/heatmapActivity.js";
for(const page of ["Dashboard","Analytics","Student Profile","Leaderboard","Contests","Notifications","Settings","Smart Sheets","SyncMate","Smart Learning Roadmap",...sections.map((_,i)=>pageFor(i))]){
  assert.equal(initialPage(pagePath(page)),page);
  if(page!=="Dashboard")assert.equal(initialPage(pagePath(page)+"/"),page);
}
assert.equal(initialPage("/dsa-import"),pageFor(7));
assert.equal(pagePath("not-a-page"),null);
assert.equal(pagePath("toString"),null);
assert.equal(initialPage("/login"),"Dashboard");
assert.equal(activityLabels("GitHub").title,"GitHub Contribution Activity");
assert.equal(activityCountText("GitHub",0),"No contributions");
assert.equal(activityCountText("GitHub",1),"1 contribution");
assert.equal(activityCountText("GitHub",12),"12 contributions");
assert.equal(activityCountText("GeeksforGeeks",1),"1 activity");
assert.equal(activityCountText("All Platforms",20),"20 activities");
assert.equal(activityCountText("LeetCode",2),"2 submissions");
assert.equal(activityCountText("Codeforces",1),"1 submission");
console.log("PASS canonical student routes, legacy revision links, activity units and pluralization");
