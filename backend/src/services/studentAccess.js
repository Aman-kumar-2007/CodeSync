// Never cache suspension decisions: already issued access tokens must be checked.
async function studentAllowed(uid, db = require("../config/supabase")) {
  const {data,error}=await db.rpc("cs_student_allowed",{p_uid:uid}).abortSignal(AbortSignal.timeout(6000));
  if(error || typeof data!=="boolean") throw Error("Account access unavailable");
  return data;
}
module.exports={studentAllowed};
