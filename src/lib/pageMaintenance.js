export const pageKeys={
 "Dashboard":"dashboard","Analytics":"analytics","Student Profile":"profile","Leaderboard":"leaderboard","Contests":"contests",
 "Smart Learning Roadmap":"roadmap","Smart Sheets":"sheets","SyncMate":"syncmate","Notifications":"notifications","Settings":"settings","Public profile":"public_profile"
};
export const pageKey=page=>page?.startsWith("Smart Revision")?"revision":pageKeys[page];
export const pageStatus=(flags,page)=>flags.pageMaintenance?.[pageKey(page)];
export const pagePaused=(flags,page)=>pageStatus(flags,page)?.enabled===true;
export const canMountPage=(flags,page)=>flags.pageStatusReady===true&&!pagePaused(flags,page);
