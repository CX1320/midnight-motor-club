import {createOfflineRace} from './offline-race-v1.16.2.mjs';
import assert from 'node:assert/strict';
const race=modelId=>createOfflineRace({player:{modelId,transmission:'manual',plate:'TST-001'},mode:'guest'});
const noClutch=race('01');
for(let i=0;i<10;i++)assert.equal(noClutch.advance({clutchPedal:0,upshift:true},.05).lanes[0].targetGear,null);
assert.equal(noClutch.view().lanes[0].shiftHint,true);
assert.equal(noClutch.advance({clutchPedal:1},.05).lanes[0].gear,1);
assert.equal(noClutch.view().lanes[0].grindCount,1);
assert.equal(noClutch.view().lanes[0].shiftHint,false);
const spam=race('01');
for(let i=0;i<12;i++){
 const l=spam.advance({clutchPedal:0,upshift:i%2===0},.05).lanes[0];
 assert.equal(l.gear,1);assert.equal(l.targetGear,null);
 assert.equal(l.grindCount,Math.floor(i/2));
}
for(let i=0;i<6;i++)spam.advance({clutchPedal:0},.05);
assert.equal(spam.view().lanes[0].grindCount,6);
spam.advance({clutchPedal:0,downshift:true,shiftPresses:3},.05);
for(let i=0;i<6;i++)spam.advance({clutchPedal:0},.05);
assert.equal(spam.view().lanes[0].grindCount,9);
assert.equal(spam.view().lanes[0].gear,1);
const down=race('01');
for(let i=0;i<16;i++)down.advance({clutchPedal:1,downshift:true},.05);
assert.equal(down.view().lanes[0].gear,0);
for(const modelId of ['01','17']){
 const r=race(modelId);let l=r.view().lanes[0],shift=-100,go=false,start=0;
 const gears=new Set();
 for(let i=0;i<650;i++){
  const v=l.speedMps;go||=l.tree.green;
  if(go&&l.rpm>4900&&i-shift>38&&v>6&&l.targetGear==null&&l.gear<(modelId==='01'?5:6)){shift=i;start=l.gear}
  const age=i-shift;
  const pedals=!go?(l.tree.stage?{clutchPedal:1,footBrake:1,throttle:l.rpm>3900?.15:.63}:
   {clutchPedal:0,footBrake:v>.36?.13:0,throttle:v<.27?.28:.09}):
   {throttle:age===0?0:Math.min(1,.5+v/18),clutchPedal:age===(modelId==='17'?1:0)?1:v<6?.44:0,upshift:age===0,footBrake:0};
  const frame=r.advance(pedals,.05);l=frame.lanes[0];gears.add(l.gear);
  if(age===7)assert.equal(l.gear,start+1,'shift failed under load');
  if(l.slip.finished||frame.phase!=='racing')break;
 }
 assert(l.slip.finished&&l.slip.fouls.length===0,modelId);
 assert(gears.has(3));
 assert.equal(l.grindCount,0);
 console.log(modelId,'manual pass',l.slip.etS,[...gears]);
}
