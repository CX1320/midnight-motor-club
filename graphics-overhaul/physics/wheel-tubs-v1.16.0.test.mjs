import assert from 'node:assert/strict';
import {raceworksMenu,checkedBuild,hasWheelTubs} from './raceworks-v1.16.0.mjs';
import {range} from './workshop-catalog-v1.16.0.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.0.mjs';
import {createRaceworks} from '../../pwa/raceworks-store-v1.16.0.mjs';

for(const tubs of [0,3,-1,1.2,'1',true,null])assert.throws(()=>checkedBuild({tubs}));
assert.throws(()=>checkedBuild({ecu:2}));
const plate='TUB-001',uid='driver',wallet='profiles/'+uid;
const small='works-tubs-small',big='works-tubs';
const row=(items,id)=>items.find(part=>part.id===id);
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual']){
 const car={modelId,transmission,plate},front=modelId==='03';
 const menu=work=>raceworksMenu(work,'stock',modelId,transmission);
 const tubs=work=>menu(work).filter(p=>p.slot==='tubs');
 const initial=tubs({});
 assert.deepEqual(initial.map(p=>[p.id,p.level,p.price]),[[big,1,2950],[small,2,1650]]);
 assert(initial.every(p=>p.type==='Wheel tubs'&&p.group==='Chassis'&&!p.installed));
 const wide=range.filter(p=>p.requiresTubs&&p.fitmentModelIds.includes(modelId));
 assert(wide.some(p=>p.revision==='mm9')&&wide.some(p=>p.revision==='mm10'));
 for(const part of wide){
  const mini=part.revision==='mm10'||part.clearance==='mini',card=row(initial,mini?small:big);
  assert(card.name.startsWith(front?'Front':'Rear'));
  if(!part.csSize)assert(card.description.includes(part.widthMm+' mm')&&card.description.includes(part.rimWidthIn+'″'));
  assert(!hasWheelTubs({},modelId,part));
  assert(hasWheelTubs({tubs:1},modelId,part));
  assert.equal(hasWheelTubs({tubs:2},modelId,part),mini);
  for(const frame of [1,2,3,4]){
   assert.equal(hasWheelTubs({frame},modelId,part),frame===4||(!front&&frame!==1));
  }
  const run=work=>buildOfflineStarter({...car,laneId:'left',work,upgrades:[{catalogId:part.id,condition:100}]});
  if(mini)run({tubs:2});
  else assert.throws(()=>run({tubs:2}),/wheel tubs/i);
  run({tubs:1});
 }
 for(const work of [{tubs:1},{frame:4},{frame:4,tubs:2},...front?[]:[{frame:2},{frame:3,tubs:2}]]){
  const cards=tubs(work);
  assert(cards.every(p=>p.installed&&p.price===0));
  assert.deepEqual(cards.filter(p=>!p.superseded).map(p=>p.id),[big]);
 }
 for(const [tubs,credit] of [[1,2950],[2,1650]]){
  // A back half includes rear clearance only. Pro Mod covers either axle.
  for(const [frame,cost] of [[0,0],[1,5000],[2,15000],[3,20000]]){
   const items=menu({...(frame?{frame}:{}),tubs,cage:1});
   const included=!front&&frame>=2;
   assert.equal(row(items,'works-frame-4').price,50000-cost-2000-(included?0:credit));
   if(frame<2)assert.equal(row(items,'works-frame-2').price,15000-(front?0:credit));
  }
 }
 // Use the actual order logic against a local fixture. A stale full-price
 // quote cannot bypass the credit and an old small quote cannot downgrade.
 const db=new Map([[wallet,{id:modelId,transmission,cash:60000,rep:0}]]);
 const sdk={doc:(_,...path)=>path.join('/'),serverTimestamp:()=>1,
  runTransaction:(_,fn)=>fn({
   get:key=>({exists:()=>db.has(key),data:()=>structuredClone(db.get(key))}),
   set:(key,value)=>db.set(key,value),update:(key,patch)=>db.set(key,{...db.get(key),...patch})
  })};
 const works=createRaceworks({sdk,db,auth:{currentUser:{uid}}});
 const buy=item=>works.order(uid,car,{...item,plate});
 const first=await buy(row(initial,small));
 assert.equal(first.profile.cash,58350);
 assert(row(first.items,small).installed&&!row(first.items,big).installed);
 assert.equal(row(first.items,big).price,1300);
 await assert.rejects(buy(row(initial,big)),/changed/);
 const upgraded=await buy(row(first.items,big));
 assert.equal(upgraded.profile.cash,57050);
 assert.equal(db.get('raceworks/'+plate).work.tubs,1);
 await assert.rejects(buy(row(initial,small)),/changed/);
 await assert.rejects(buy(row(upgraded.items,small)),/changed/);
 const back=await buy(row(upgraded.items,'works-frame-2'));
 const pro=await buy(row(back.items,'works-frame-4'));
 assert.equal(pro.profile.cash,10000);
}
console.log('Both tub sizes, driven axles, legacy builds, stale orders and one-time frame credits passed.');
