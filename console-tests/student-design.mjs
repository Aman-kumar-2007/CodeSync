import assert from 'node:assert/strict';
import {studentAccents,getStudentAccent} from '../src/design/tokens.js';
function luminance(hex){
 const rgb=hex.match(/[0-9a-f]{2}/gi).map(c=>parseInt(c,16)/255);
 return rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
}
const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
assert.equal(Object.keys(studentAccents).length,6);
assert.equal(getStudentAccent('missing'),studentAccents.purple);
assert.equal(getStudentAccent('__proto__'),studentAccents.purple);
for (const [id,p] of Object.entries(studentAccents)){
 for(const [theme, surfaces,buttonText] of [['light',['#ffffff','#f5f6fa','#eff2f7'],'#ffffff'],['dark',['#161f2d','#0e1420','#1b2535'],'#101827']]){
   for(const surface of surfaces)assert.ok(contrast(p[theme],surface)>=4.5,`${id} ${theme} ${surface}`);
   assert.ok(contrast(p[theme],buttonText)>=4.5,`${id} ${theme} button`);
 }
}
for(const [fg,muted,colors] of [
 ['#182235','#526179',['#ffffff','#f5f6fa','#eff2f7']],
 ['#edf1f7','#a9b6ca',['#161f2d','#0e1420','#1b2535']]
]) for(const c of colors){assert.ok(contrast(fg,c)>=4.5);assert.ok(contrast(muted,c)>=4.5);}
console.log('PASS: six accents, light/dark action and text contrast, fallback');
