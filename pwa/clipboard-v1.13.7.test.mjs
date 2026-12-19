import assert from 'node:assert/strict';
import {currentParts} from './wear-v1.13.7.mjs';
import {installedParts} from './clipboard-v1.13.7.mjs';
import {partNote} from './part-guide-v1.13.7.mjs';
import {drawing,artKey} from './part-art-v1.13.1.mjs';
import {partKg} from '../graphics-overhaul/physics/part-mass-v1.13.7.mjs';
import {CATALOG,fits} from '../graphics-overhaul/physics/performance-catalog.mjs';
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual'])for(const tuned of [false,true]){
 const engine=tuned?'coyote':'stock';
 const work=tuned?{frame:4,chutes:2,'coyote-block':1,'coyote-head':1,diffRatio:[385],...(transmission==='manual'?{manualRatios:[320,210,148,110,85]}:{autoRatios:[180,100]})}:{};
 const fitted=tuned?Array.from(new Map(CATALOG.filter(p=>fits(p,modelId,transmission)).map(p=>[p.slot,{...p,fittedSlot:p.slot,condition:75}])).values()):[];
 const ctx={modelId,transmission,fitted,work,...currentParts({health:{tyres:0},epoch:0},{installed:engine,parts:[]},fitted,work,transmission)};
 const rows=installedParts(ctx,{filter:{installed:tuned,condition:25},sparkPlug:{installed:true,condition:75}});
 const names=rows.map(r=>r.name);
 assert.equal(names.length,new Set(names).size);
 assert.equal(names.includes('Air filter'),tuned);
 assert.equal(names.includes('Pro Mod chassis'),tuned);
 assert.equal(names.includes('25.1 cage'),tuned);
 assert.equal(names.includes('CNC billet block'),tuned);
 assert.equal(names.includes('Tube front'),false);
 assert.equal(names.includes('Automatic gearbox'),transmission==='automatic');
 if(!tuned)assert.equal(rows.find(r=>r.name==='Tyres').status,'100% wear');
 for(const item of fitted)assert.equal(rows.find(r=>r.id===item.id).status,'25% wear');
 for(const r of rows){
  assert(partNote(r),r.name+' description');assert(drawing(artKey(r)),r.name+' drawing');
  assert(partKg(r,ctx)>0,r.name+' mass');
 }
}
console.log('Installed list for all starter cars, gearboxes, stock, upgrades and Raceworks, including drawings, condition and mass passed.');
