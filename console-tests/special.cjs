const assert = require("node:assert/strict");
const { createRequire } = require("node:module");
const path = require("node:path");
const fs = require("node:fs");
const filename = path.resolve(__dirname,"../backend/src/achievements/service.js");
const local = createRequire(filename);
const id = "custom-10000000-0000-4000-8000-000000000002";
const db = {
 async rpc(name, args) {
   if (name === "cs_special_catalog") {
     assert.deepEqual(args.keys_list,[id]);
     return {data:[{id, name:"Demo day", custom:true}]};
   }
   assert.equal(name,"cs_merit_action");
   if (args.op === "featured") return {data:[id,"solved-50"]};
   return {data:{year:2026,earned:{[id]:"2026-12-23","solved-50":"2026-12-10"},featured:[id],pending:[id]}};
 }
};
const mod = {};
require("node:vm").runInThisContext("(function(module,require){"+fs.readFileSync(filename,"utf8")+"})")(mod, key=>key==="../config/supabase"?db:local(key));
(async()=>{
 const result=await mod.exports.collect("test");
 assert.ok(result.catalog.some(b=>b.id===id));
 assert.deepEqual(result.pending,[id]);
 assert.deepEqual(result.featured,[id]);
 assert.equal(result.earned[id],"2026-12-23");
 assert.deepEqual((await mod.exports.featured("test")).map(b=>b.id),[id,"solved-50"]);
 console.log("Student collection and featured awards passed");
})();
