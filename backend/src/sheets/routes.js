const express=require("express"),{rateLimit}=require("express-rate-limit"),{student,v2}=require("./validation");
function createRouter({db,auth,addRevision}){
 const router=express.Router();router.use((req,res,next)=>{res.set("Cache-Control","private, no-store");next()},auth,rateLimit({windowMs:60000,limit:60,keyGenerator:req=>req.userId,standardHeaders:"draft-7",legacyHeaders:false}));
 const rpc=async(uid,op,args={})=>{const {data,error}=await db.rpc("cs_sheets_student",{p_uid:uid,p_op:op,p_args:args});if(error)throw error;return data};
 const v2rpc=async(uid,op,args)=>{const {data,error}=await db.rpc("cs_sheets_v2",{p_uid:uid,p_op:op,p_args:args});if(error)throw error;return data};
 const wrap=fn=>async(req,res)=>{try{await fn(req,res)}catch(e){const status=e.code==="42501"?403:e.code==="40001"||e.code==="23505"?409:e.code==="22023"||e.code==="23514"||e.status===400?400:503;res.status(status).json({message:status===403?"Smart Sheets access denied.":status===409?"Sheet changed. Refresh and try again.":status===400?"Check the fields or sheet limits.":"Smart Sheets unavailable. Check the migration or try again."})}};
 router.get("/",wrap(async(req,res)=>res.json(await rpc(req.userId,"list"))));
 router.post("/v2/:op",wrap(async(req,res)=>{const op=req.params.op,b=req.body;if(!v2(op,b))return res.status(400).json({message:"Invalid Smart Sheets request."});res.json(await v2rpc(req.userId,op,b))}));
 router.post("/:op",wrap(async(req,res)=>{
  const op=req.params.op,b=req.body;if(!student(op,b))return res.status(400).json({message:"Invalid Smart Sheets request."});
  if(op==="revision"){const p=await rpc(req.userId,"problem",b);const result=await addRevision(req.userId,p);return res.json({added:result?.added??0})}
  res.json(await rpc(req.userId,op,b));
 }));
 return router;
}
function liveRouter(){const core=require("../revision/core");return createRouter({db:core.db,auth:require("../middleware/auth.middleware"),addRevision:(uid,p)=>core.apply(uid,"import",[core.question({title:p.title,url:p.url,platform:p.platform==="CSES"?"Other":p.platform,difficulty:p.difficulty,tags:[p.topic]})])})}
module.exports={createRouter,liveRouter};
