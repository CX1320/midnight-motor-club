import assert from 'node:assert/strict';
import {range, fits} from './workshop-catalog-v1.16.20.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';
import {supplier,shopCopy,jobSupplier} from './progression-v1.16.20.mjs';
import {shopPieces} from './kit-shelves-v1.16.20.mjs';
import {allPieces,allKits,piecesFor} from './kit-pieces-v1.16.20.mjs';
import {controllerJobs} from './controllers-v1.16.20.mjs';
import {raceworksMenu} from './raceworks-v1.16.7.mjs';
import {proCar} from './npc-builds-v1.16.20.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.20.mjs';
import {hubPull} from './dyno-v1.16.20.mjs';
const types={vanta:null,overpass:'turbo',rookline:'supercharger',raceworks:'nitrous'};
const checkCopy=p=>{
 const item=shopCopy(p);
 assert.doesNotMatch([item.name,item.description,item.spec,item.kitName].join(' '),/\d\s*(?:hp|kw)\b|\bstress\b|\d+% more (?:load|pressure)/i);
};
for(const part of [...range,...allPieces.values()])checkCopy(part);
for(const model of modelIds){
 const tyres=range.filter(p=>p.dragUse&&supplier(p)&&fits(p,model,'automatic'));
 assert.equal(new Set(tyres.map(p=>p.size)).size,9);
 assert.equal(new Set(tyres.map(supplier)).size,4);
 for(const [store,type] of Object.entries(types)){
  for(const motor of new Set(allKits.map(p=>p.requiredMotor))){
   const items=shopPieces(store,model,[],motor);
   for(const p of items){
    assert.equal(p.adderKind,type);
    assert.equal(p.shopId,store);
    checkCopy(p);
   }
  }
 }
}
for(const kit of allKits){
 assert.equal(types[supplier(kit)],kit.adderKind);
 assert(piecesFor(kit).length>0);
}
const jobs=[...raceworksMenu({},'hemi','01','automatic'),...controllerJobs()];
assert.equal(new Set(jobs.map(jobSupplier)).size,4);
for(const item of jobs)checkCopy(item);
for(const box of ['automatic','manual']){
 const ratios=raceworksMenu({},'hemi','01',box).filter(i=>['autoRatios','manualRatios','diffRatio'].includes(i.slot));
 assert.deepEqual(ratios.filter(i=>i.editor).map(i=>i.editor).sort(),box==='automatic'?[2,3,'diff']:[5,'diff']);
 for(const i of ratios)assert.equal(jobSupplier(i),i.preset?'overpass':'raceworks');
}
const b=proCar('rookline','hoo-320-140-15');
const stores=new Set(b.upgrades.map(u=>supplier(range.find(p=>p.id===u.catalogId))));
assert.equal(stores.size,4);
const stages=range.filter(p=>p.id.startsWith('step17_')&&fits(p,'01','automatic'));
assert.equal(stages.length,3);
const results=[];
for(const kit of [...stages,range.find(p=>p.id==='pro16_rookline_01_588_twins')]){
 const car={...b,laneId:'left',plate:'TST-155'};
 car.upgrades=b.upgrades.map(p=>p.catalogId.endsWith('_twins')?{...p,catalogId:kit.id}:p);
 car.service=buildOfflineStarter(car).initial.service;
 results.push([kit.price,hubPull(car).crankHp]);
}
for(let i=1;i<results.length;i++){
 assert(results[i][0]>results[i-1][0]);
 assert(results[i][1]>results[i-1][1]);
}
console.log('Checked all suppliers and model fitments, four increasing dyno pulls and shop descriptions.');
