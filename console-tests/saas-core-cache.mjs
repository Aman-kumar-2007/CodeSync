import assert from "node:assert/strict"
import {getCachedData,setCachedData,invalidateUserCaches} from "../src/utils/pageCache.js"
import {boundedRead} from "../src/utils/boundedRead.js"
globalThis.localStorage={getItem(k){return this[k]??null},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}}
setCachedData("leaderboard_A",{currentUserId:"A"})
setCachedData("leaderboard_B",{currentUserId:"B"})
setCachedData("analytics_A",{userId:"A"})
setCachedData("analytics_B",{userId:"B"})
setCachedData("leaderboard",{currentUserId:"old"})
setCachedData("unrelated",{ok:true})
localStorage.setItem("codesync_cache_future",JSON.stringify({timestamp:Date.now()+86400000,data:1}))
localStorage.setItem("codesync_cache_invalid",JSON.stringify({timestamp:"fake",data:1}))
assert.equal(getCachedData("future"),null)
assert.equal(getCachedData("invalid"),null)
invalidateUserCaches("A")
assert.equal(getCachedData("leaderboard_A"),null)
assert.equal(getCachedData("analytics_A"),null)
assert.equal(getCachedData("leaderboard"),null)
assert.equal(getCachedData("leaderboard_B").currentUserId,"B")
assert.equal(getCachedData("analytics_B").userId,"B")
assert.equal(getCachedData("unrelated").ok,true)
const original=globalThis.fetch
const hold=setInterval(()=>{},100)
try {
    let calls=0
    globalThis.fetch=async(url,options)=>{calls++;assert.equal(options.cache,"no-store");assert.equal(options.headers.Authorization,"Bearer A");return new Promise((_,reject)=>options.signal.addEventListener("abort",()=>reject(options.signal.reason),{once:true}))}
    await assert.rejects(boundedRead("https://example.test",{headers:{Authorization:"Bearer A"}},10),{name:"TimeoutError"})
    assert.equal(calls,1)
} finally {globalThis.fetch=original;clearInterval(hold)}
console.log("PASS: scoped cache invalidation, invalid expiry, request timeout and no retry")
