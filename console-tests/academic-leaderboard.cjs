const assert=require("node:assert/strict"), Module=require("node:module")
const original=Module._load
const ranked=[{userId:"a",rank:1,score:99,solved:10,name:"A"},{userId:"b",rank:2,score:50,solved:5,name:"B"},{userId:"c",rank:3,score:40,solved:4,name:"C"}]
let academic=[{user_id:"a",academic_year:2},{user_id:"b",academic_year:1}]
let reads=0
const db={rpc(name){assert.equal(name,"cs_leaderboard_v3");return {order(){return this},range(){return this},abortSignal:async()=>({data:ranked})}},from(name){assert.equal(name,"student_profiles");return {select(){return this},in(k,ids){assert.equal(k,"user_id");assert.deepEqual(ids,ranked.map(x=>x.userId));return this},abortSignal:async()=>{reads++;return {data:academic}}}}}
Module._load=function(name,parent,...rest){if(name==="../config/supabase"&&parent?.filename.endsWith("leaderboard.service.js"))return db;if(name==="./siteControls"&&parent?.filename.endsWith("leaderboard.service.js"))return {controls:async()=>({revision:0,cache_seconds:60})};return original.call(this,name,parent,...rest)}
const {getLeaderboard,invalidateLeaderboard}=require("../backend/src/services/leaderboard.service")
;(async()=>{
 const a=await getLeaderboard("a")
 assert.deepEqual(a.leaderboard.map(r=>r.academicYear),[2,1,null])
 assert.deepEqual(a.leaderboard.map(({academicYear,...r})=>r),ranked)
 assert.equal(a.currentUserRank,1)
 await getLeaderboard("b");assert.equal(reads,1)
 academic=[{user_id:"a",academic_year:3}];await invalidateLeaderboard()
 const changed=await getLeaderboard("a");assert.equal(changed.leaderboard[0].academicYear,3);assert.equal(changed.leaderboard[0].rank,1)
 console.log("PASS leaderboard year enrichment, unknown year, cache invalidation and unchanged scores/ranks")
})().catch(e=>{console.error(e);process.exitCode=1})
