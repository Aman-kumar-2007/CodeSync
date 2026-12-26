const assert = require("node:assert/strict")
const Module = require("node:module")
const {readAllPages} = require("../backend/src/services/readAllPages")
const originalLoad = Module._load
const accounts = [{id:"lc",platform:"LEETCODE",username:"lc"},{id:"gfg",platform:"GFG",username:"gfg"}]
let failTopic = false, writes = [], topicReads = [], downstream = 0, auth = {}, allowed = true, controls = {}, providerResponse, activityRows
const db = {from(table) {
    if (table === "platform_accounts") {const q={select(){return q},eq(){return q},then(resolve,reject){return Promise.resolve({data:accounts}).then(resolve,reject)}};return q}
    if (table === "student_analytics") return {upsert(row){writes.push(row);return Promise.resolve({error:null})}}
    throw Error(table)
},auth:{getUser:async()=>auth}}
Module._load = function(name,parent,...rest) {
    const file = parent?.filename || ""
    if (file.endsWith("platformSync.service.js")) {
        if (name === "../config/supabase") return db
        if (name === "./platformStats.service") return Object.fromEntries(["saveLeetCodeStats","saveGfgStats","saveGithubStats","saveCodeforcesStats"].map(k=>[k,async()=>{}]))
        if (name === "./platforms/codeforces.service") return {}
        if (name === "./platforms/leetcode.service") return {getLeetCodeTopicStats:async()=>{topicReads.push("lc");return [{tagName:"array",problemsSolved:4}]}}
        if (name === "./platforms/gfg.service") return {getGfgTopicStats:async()=>{topicReads.push("gfg");if(failTopic)throw Error("provider outage");return [{topicName:"array",solved:3}]}}
        if (name === "./topicProgress.service") return {getTopicProgress:async(uid,data)=>{assert.equal(uid,"student");return data}}
        if (name === "./siteControls") return {controls:async()=>controls,providerEnabled:(c,p)=>c[p]!==false}
        if (name === "../achievements/service") return {record:async()=>{}}
    }
    if (file.endsWith("leetcode.service.js") || file.endsWith("gfg.service.js")) {
        if (name === "../syncTransport") return {platformFetch:async()=>providerResponse}
        if (name === "../dailyActivity.service") return {}
    }
    if (file.endsWith("dailyActivity.service.js") && name === "../config/supabase") return {
        from(table){assert.equal(table,"daily_activity");return {upsert(rows,options){activityRows=rows;assert.equal(options.onConflict,"user_id,platform,activity_date");return Promise.resolve({error:null})}}}
    }
    if(file.endsWith("auth.middleware.js")) {
        if(name === "../config/supabase")return db
        if(name === "../services/studentAccess")return {studentAllowed:async()=>allowed}
    }
    return originalLoad.call(this,name,parent,...rest)
}
const {syncUserPlatforms} = require("../backend/src/services/platformSync.service")
const requireAuth = require("../backend/src/middleware/auth.middleware")
const {getLeetCodeTopicStats}=require("../backend/src/services/platforms/leetcode.service")
const {getGfgTopicStats}=require("../backend/src/services/platforms/gfg.service")
const {saveDailyActivity}=require("../backend/src/services/dailyActivity.service")
async function request(token="Bearer mock"){
    const res={code:200,headers:{},set(k,v){this.headers[k]=v;return this},status(code){this.code=code;return this},json(body){this.body=body;return this}}
    const req={headers:{authorization:token}}
    await requireAuth(req,res,()=>{downstream++;assert.equal(req.userId,"student")})
    assert.match(res.headers["Cache-Control"],/no-store/)
    return res
}
async function main(){
    const rows=Array.from({length:1203},(_,i)=>i), ranges=[]
    const query = fn => () => ({range(a,b){return {abortSignal(signal){assert.ok(signal instanceof AbortSignal);return fn(a,b)}}}})
    const result=await readAllPages(query(async(a,b)=>{ranges.push([a,b]);return {data:rows.slice(a,Math.min(b+1,a+237))}}))
    assert.deepEqual(result.data,rows);assert.equal(ranges.at(-1)[0],rows.length)
    const failed=await readAllPages(query(async(a)=>a?{error:{code:"TIMEOUT"}}:{data:[1]}))
    assert.equal(failed.data,null);assert.equal(failed.error.code,"TIMEOUT")
    assert.ok((await readAllPages(query(async()=>({data:null})))).error)
    providerResponse=new Response(JSON.stringify({data:{matchedUser:null}}))
    await assert.rejects(getLeetCodeTopicStats("mock"))
    providerResponse=new Response(JSON.stringify({data:{matchedUser:{tagProblemCounts:{advanced:[],intermediate:[],fundamental:[]}}}}))
    assert.deepEqual(await getLeetCodeTopicStats("mock"),[])
    providerResponse=new Response("<html>outage</html>",{headers:{"content-type":"text/html"}})
    await assert.rejects(getGfgTopicStats("mock"))
    providerResponse=Response.json({status:"success",data:{}})
    await assert.rejects(getGfgTopicStats("mock"))
    providerResponse=Response.json({status:"success",data:{topicAnalysis:[]}})
    assert.deepEqual(await getGfgTopicStats("mock"),[])
    const written=await saveDailyActivity("student","GFG",[{date:"2026-12-01",problemCount:3}])
    assert.equal(written.inserted,1);assert.equal(written.totalActivity,3);assert.equal(activityRows.length,1)
    failTopic=true;await syncUserPlatforms("student");assert.equal(writes.length,0);assert.deepEqual(topicReads,["lc","gfg"])
    // Ensure an empty verified provider response can still legitimately update.
    failTopic=false;await syncUserPlatforms("student");assert.equal(writes.length,1)
    assert.equal(writes[0].topic_progress.leetcode[0].problemsSolved,4)
    assert.equal(writes[0].topic_progress.gfg[0].solved,3)
    controls={GFG:false};await syncUserPlatforms("student");assert.equal(writes.length,1)
    auth={error:{status:503}};assert.equal((await request()).code,503)
    auth={error:{status:429}};assert.equal((await request()).code,503)
    auth={error:{status:401}};assert.equal((await request()).code,401)
    auth={data:{user:{id:"student"}}};allowed=false;assert.equal((await request()).code,403)
    allowed=true;assert.equal((await request()).code,200);assert.equal(downstream,1)
    assert.equal((await request("")).code,401)
    console.log("PASS: capped pagination, partial failures, topic snapshot retention, maintenance, transient auth and fail-closed access")
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{Module._load=originalLoad})
