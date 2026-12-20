import assert from 'node:assert/strict';
import {createRaceworks} from './raceworks-store-v1.16.11.mjs';

const uid='test',plate='TST-001',auth={currentUser:{uid}},car={plate,modelId:'01'};
const wallet='profiles/'+uid,job='raceworks/'+plate,wear='vehicleWear/'+plate;
const build='vehicleBuilds/'+plate+'/slots/block',id='reinforcedBlock01',stock='upgradeStock/'+uid+'/items/'+id;
const key='stock/block',slot='stock-block',marker='soldCastingMarker001',db=new Map();
const sdk={
 doc:(_,...path)=>path.join('/'),serverTimestamp:()=>1,
 async runTransaction(_,callback){
  const writes=new Map();
  const result=await callback({
   get(path){
    assert.equal(writes.size,0,'Read after write');
    return {exists:()=>db.has(path),data:()=>structuredClone(db.get(path))};
   },
   set:(path,data)=>writes.set(path,data),
   update:(path,data)=>writes.set(path,{...db.get(path),...data})
  });
  for(const [path,data] of writes)db.set(path,structuredClone(data));
  return result;
 }
};
const shop=createRaceworks({sdk,db,auth});
const quote=async()=>({...((await shop.order(uid,car)).items.find(p=>p.slot===slot)),plate});
const startingCash=100000;
for(const vacant of [false,true])for(const reissue of [false,true]){
 db.clear();
 db.set(wallet,{id:car.modelId,cash:startingCash,rep:0,transmission:'automatic'});
 db.set(build,{instanceId:id});
 db.set(stock,{fittedPlate:plate,fittedSlot:'block',condition:52,health:52e6});
 const other={key:'stock/cylinder-head',health:71e6,billet:'stock-head',sold:true};
 const removed={other};
 if(vacant)removed['vacant-'+key]={sold:true};
 db.set(wear,{epoch:7,health:{[key]:vacant?0:73e6},removed});
 const first=await quote();
 assert(!first.installed&&first.price>0);
 if(reissue){
  db.set(job,{work:{[slot]:1}});
  removed[marker]={key,billet:slot,health:23e6};
  assert((await quote()).installed,'The detached billet still belongs to the player');
  removed[marker].sold=true;
  await assert.rejects(shop.order(uid,car,first),/Order changed/);
 }
 const item=await quote();
 assert.equal(item.soldMarker,reissue?marker:undefined);
 assert.equal(item.price,first.price);
 assert.equal(item.installed,false);
 if(reissue){
  delete removed[marker].sold;
  await assert.rejects(shop.order(uid,car,item),/Order changed/);
  removed[marker].sold=true;
 }
 assert.equal(db.get(wallet).cash,startingCash);
 const receipt=await shop.order(uid,car,item);
 const current=db.get(wear);
 assert.deepEqual(receipt.returnedIds,[id]);
 assert.equal(db.get(build).instanceId,'');
 assert.deepEqual(db.get(stock),{fittedPlate:'',fittedSlot:'',condition:52,health:52e6});
 assert.equal(current.health[key],100e6);
 assert.equal(current.epoch,8);
 assert.deepEqual(current.removed,vacant?{other}:{other,[current.output]:{key,health:73e6,billet:''}});
 assert.equal(current.marker,reissue?marker:undefined);
 assert((await quote()).installed);
 await assert.rejects(shop.order(uid,car,item),/Order changed/);
 assert.equal(db.get(wallet).cash,startingCash-first.price);
}
console.log('Billet orders, sold versus owned castings, vacant originals, displaced upgrades and replay checks passed.');
