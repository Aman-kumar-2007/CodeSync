export const pageKeys={
 "Dashboard":"dashboard","Analytics":"analytics","Student Profile":"profile","Leaderboard":"leaderboard","Contests":"contests",
 "Smart Learning Roadmap":"roadmap","Smart Sheets":"sheets","SyncMate":"syncmate","Notifications":"notifications","Settings":"settings","Public profile":"public_profile"
};
export const pageKey=page=>page?.startsWith("Smart Revision")?"revision":pageKeys[page];
export const pageStatus=(flags,page)=>flags.pageMaintenance?.[pageKey(page)];
export const hasPreview=(flags,scope)=>!!scope&&Array.isArray(flags.preview)&&flags.preview.some(g=>g.scope===scope&&(g.expires_at===null||Date.parse(g.expires_at)>Date.now()));
export const pagePaused=(flags,page)=>pageStatus(flags,page)?.enabled===true&&!hasPreview(flags,pageKey(page));
export const previewActive=(flags,page)=> (flags.maintenance&&hasPreview(flags,"global"))||(pageStatus(flags,page)?.enabled===true&&hasPreview(flags,pageKey(page)));
export const canMountPage=(flags,page)=>flags.pageStatusReady===true&&!pagePaused(flags,page);
