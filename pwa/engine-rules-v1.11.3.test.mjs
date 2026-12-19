// Integration test exclusively against a local demo Firestore emulator with firestore.rules loaded.
import assert from 'node:assert/strict';
import {SETS} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {randomUUID} from 'node:crypto';
const uid='test-'+randomUUID(),plate='ABC-123',project='demo-mmc';
const host=process.env.FIRESTORE_EMULATOR_HOST;
assert.match(host??'',/^127\.0\.0\.1:\d+$/);
const path='projects/'+project+'/databases/(default)/documents/';
const url='http://'+host+'/v1/'+path;
const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
function token(user,verified=true){
 const now=Math.floor(Date.now()/1000);
 return enc({alg:'none',typ:'JWT'})+'.'+enc({iss:'https://securetoken.google.com/'+project,aud:project,iat:now,exp:now+3600,auth_time:now,sub:user,user_id:user,email_verified:verified,firebase:{sign_in_provider:'google.com'}})+'.';
}
const me=token(uid),other=token('other');
const key='engineProjects/'+uid;
function val(v){
 return Array.isArray(v)?{arrayValue:{values:v.map(val)}}:typeof v==='boolean'?{booleanValue:v}:{stringValue:v};
}
async function call(route,auth,expected,body){
 const r=await fetch(route,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 const data=await r.text();
 assert.equal(r.status,expected,data.slice(0,650));
}
const write=(fields,expected=200,stamp=false,auth=me,target=key)=>{
 const w={update:{name:path+target,fields:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,val(v)]))},updateMask:{fieldPaths:Object.keys(fields)}};
 if(stamp)w.updateTransforms=[{fieldPath:'startedAt',setToServerValue:'REQUEST_TIME'}];
 return call(url.slice(0,-1)+':commit',auth,expected,{writes:[w]});
};
await write({plate,modelId:'01'},200,false,'owner','starterVehicles/'+uid);
const initial={plate,installed:'stock',search:randomUUID(),claimed:false,parts:[]};
await write({...initial,plate:'XYZ-123'},403,true);
await write({...initial,parts:SETS.ls},403,true);
await write(initial,403,true,other);
await write(initial,403,true,token(uid,false));
await write(initial,200,true);
await call(url+key,me,200);
await call(url+key,other,403);
await write({plate:'XYZ-123'},403);
await write({installed:'ls'},403);
await write({search:randomUUID(),claimed:false},200,true);
const one={parts:[SETS.ls[0]],claimed:true};
await write(one,403);
console.log('Owner checks and early search rejection passed. Waiting for 30 server seconds.');
await new Promise(resolve=>setTimeout(resolve,30200));
await write({parts:['fake'],claimed:true},403);
await write({parts:SETS.ls.slice(0,2),claimed:true},403);
await write({...one,installed:'ls'},403);
await write(one);
await write({parts:SETS.ls.slice(0,2),claimed:true},403);
await write({parts:[]},403);
for(const [id,parts] of Object.entries(SETS)){
 await write({parts:parts.slice(0,-1)},200,false,'owner');
 await write({installed:id},403);
 await write({parts},200,false,'owner');
 await write({installed:id},403,false,other);
 await write({installed:id});
 await write({installed:'stock'});
}
for(const modelId of ['02','03']){
 await write({plate,modelId},200,false,'owner','starterVehicles/'+uid);
 for(const [id,parts] of Object.entries(SETS)){
  await write({parts},200,false,'owner');
  await write({installed:id},modelId==='03'&&id!=='k24'?403:200);
  await write({installed:'stock'});
 }
}
console.log('Drive restrictions on all 12 starter and engine pairs passed.');
console.log('Server elapsed-time, one part per search, all kits and reversible swaps passed.');
