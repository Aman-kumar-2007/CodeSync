const assert=require('node:assert/strict');
const express=require('express');
const request=require('supertest');
const uid='10000000-0000-4000-8000-000000000001',origin='http://localhost:5174';
const calls=[];
const app=express();
const db={auth:{getUser:async()=>({data:{user:{id:uid}}})},rpc:async(name,p)=>{
 calls.push({name,p});
 if(p.args.search==='denied')return {error:{code:'42501'}};
 if(p.args.search==='missing')return {error:{code:'PGRST202'}};
 return {data:{scope:'auth-v3',performanceVersion:1,rows:[]}};
}};
app.use('/api/admin',require('../backend/src/admin/router')(db,origin));
const post=(op,args={},aal='aal2')=>request(app).post('/api/admin/'+op).set('Origin',origin).set('Authorization','Bearer h.'+Buffer.from(JSON.stringify({sub:uid,session_id:uid,aal,amr:[{method:"totp",timestamp:Math.floor(Date.now()/1000)}]})).toString('base64url')+'.sig').send(args);
(async()=>{
 for(const op of ['students','leaderboard','talent','export']){
  await post(op,{metric:'all',days:30,page:1,search:'',filter:'all'}).expect(200);
  assert.equal(calls.at(-1).name,'cs_console_performance');assert.equal(calls.at(-1).p.args.metric,'all');
 }
 await post('compare',{ids:[uid],days:7}).expect(200);assert.equal(calls.at(-1).name,'cs_console_performance');
 await post('students',{metric:'lc_solved'}).expect(200);
 await post('talent',{metric:'dev_days'}).expect(200);
 await post('students',{}).expect(200);assert.equal(calls.at(-1).name,'cs_console_v7');
 await post('leaderboard',{}).expect(200);assert.equal(calls.at(-1).name,'cs_console_v7');
 const n=calls.length;
 await post('students',{metric:'DROP TABLE users'}).expect(400);
 await post('overview',{metric:'all'}).expect(400);
 await post('students',{metric:'all',actor_id:uid}).expect(400);
 await post('students',{metric:'all'},'aal1').expect(403);
 assert.equal(calls.length,n);
 await post('students',{metric:'all',search:'denied'}).expect(403);
 await post('students',{metric:'all',search:'missing'}).expect(503);
 console.log('PASS: endpoint routing, allowlist, MFA, actor binding and migration errors');
})().catch(e=>{console.error(e);process.exitCode=1});
