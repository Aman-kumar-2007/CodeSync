const assert=require("node:assert/strict"),Module=require("node:module")
const original=Module._load,uid="user-id";let eligible=true,started=[],releases=[],dailyReads=0,dailySnapshot,analyticsSnapshot,activitySnapshot
const gate=(name,data)=>{started.push(name);return new Promise(resolve=>releases.push(()=>resolve(data)))}
const db={from(name){const rows={users:{id:uid,username:"test",profile_setup_completed:true},student_profiles:{full_name:"Test",college:"Institute",academic_year:7},platform_accounts:[{id:"lc",platform:"LEETCODE",username:"test"}],platform_stats:[{platform_account_id:"lc",problems_solved:30}],social_accounts:[],student_analytics:{current_streak:2,max_streak:4}}
 const q={select(){return q},eq(){return q},ilike(){return q},in(){return q},maybeSingle(){return q},then(resolve,reject){return (name==="users"||name==="platform_stats"?Promise.resolve({data:rows[name]}):gate(name,{data:rows[name]})).then(resolve,reject)}};return q}}
Module._load=function(name,parent,...rest){if(parent?.filename.endsWith("studentProfile.service.js")){
 if(name==="../config/supabase")return db
 if(name==="./leaderboard.service")return {getLeaderboard:()=>gate("leaderboard",{leaderboard:[{userId:uid,rank:2,score:100}]}),invalidateLeaderboard:async()=>{}}
 if(name==="./analytics.service")return {getAnalyticsSummary:(id, snapshot)=>{analyticsSnapshot=snapshot;return gate("analytics",{summary:{totalProblemsSolved:30,totalContests:3},topicProgress:[]})}}
 if(name==="./dailyActivity.service")return {readDailyActivity:()=>{dailyReads++;dailySnapshot=Promise.resolve({data:[],error:null});return dailySnapshot},getCombinedDailyActivity:(id,snapshot)=>{activitySnapshot=snapshot;return gate("activity",[{date:"2026-12-25",LEETCODE:3}])}}
 if(name==="./studentAccess")return {studentAllowed:async()=>eligible}
 if(name==="../achievements/service")return {featured:()=>gate("badges",[{name:"Code Warrior"}])}
 }return original.call(this,name,parent,...rest)}
const {getStudentProfile}=require("../backend/src/services/studentProfile.service")
;(async()=>{
 eligible=false;await assert.rejects(getStudentProfile("test",null,true),{statusCode:404});assert.deepEqual(started,[])
 eligible=true;const pending=getStudentProfile("test",null,true);await new Promise(resolve=>setImmediate(resolve))
 assert.deepEqual(new Set(started),new Set(["student_profiles","platform_accounts","social_accounts","leaderboard","analytics","student_analytics","activity","badges"]))
 releases.forEach(fn=>fn());const result=await pending
 assert.equal(dailyReads,1);assert.equal(analyticsSnapshot,dailySnapshot);assert.equal(activitySnapshot,dailySnapshot);assert.equal(result.profile.academicYear,7);assert.equal(result.ranking.solved,30);assert.equal(result.ranking.rank,2);assert.equal(result.platforms.LEETCODE.solved,30);assert.equal(result.streak.max,4);assert.equal(result.featuredBadges[0].name,"Code Warrior")
 console.log("PASS: independent public-profile reads start together, suspended target rejected before reads, existing response shape preserved")
})().catch(e=>{console.error(e);process.exitCode=1})
