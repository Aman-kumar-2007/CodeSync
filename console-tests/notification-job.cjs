const assert = require("node:assert/strict")
const {createTick} = require("../backend/src/jobs/notification.job")
;(async()=>{
    const now=Date.now(), config={notifications:true,leetcode:true,codeforces:true}
    let deliveries=[],warnings=[],cfCalls=0,lcCalls=0
    const tick=createTick({controls:async()=>config, clock:()=>now,warn:(...args)=>warnings.push(args),providers:{
        CODEFORCES:async()=>{cfCalls++;throw Error("unavailable")},
        LEETCODE:async()=>{lcCalls++;return [
            {platform:"LEETCODE",name:"Soon",externalContestId:"123",startTime:new Date(now+300000).toISOString()},
            {platform:"LEETCODE",name:"Past",externalContestId:"456",startTime:new Date(now-1).toISOString()},
            {platform:"LEETCODE",name:"Bad",externalContestId:"789",startTime:"bad"},
        ]}},deliver:async rows=>{deliveries.push(rows);return {delivered:rows.length}}})
    await Promise.all([tick(),tick()])
    assert.equal(deliveries.length,1);assert.equal(deliveries[0].length,1);assert.equal(warnings.length,1)
    config.leetcode=false; await tick(); assert.equal(lcCalls,1);assert.equal(deliveries[1].length,0)
    config.maintenance=true;await tick();assert.equal(cfCalls,2);assert.equal(deliveries.length,2)
    console.log("PASS: scheduler non-overlap, independent feeds, invalid/past filtering, controls")
})().catch(err=>{console.error(err);process.exitCode=1})
