import {createOfflineRace} from './offline-race-v1.16.25.mjs';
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

// Reverse while rolling, then a single tap, including taps before lift and
// taps entirely inside the previous shift. Use actual released pedal values.
for(const transmission of ['manual','automatic']){
 for(const [modelId,exit] of [['10','selectForward'],['01','selectNeutral'],['17','selectNeutral'],['10',transmission==='manual'?'upshift':'selectForward']]){
  const session=createOfflineRace({player:{modelId,transmission,plate:'TST-342'},mode:'guest'});
  let lane;
  function step(input={},ticks=1){
   for(let i=0;i<ticks;i++)lane=session.advance({clutchPedal:0,footBrake:0,...input},.05).lanes[0];
  }
  const settle=(gear,input={})=>{
   for(let i=0;i<79&&(lane.gear!==gear||lane.targetGear!==null);i++)step(input);
   assert.equal(lane.gear,gear,[modelId,transmission,exit,lane.pendingRange].join(' '));
   assert.equal(lane.targetGear,null);
  };
  step({selectReverse:true,footBrake:1});settle(-1,{footBrake:1});
  const start=lane.distanceM;
  step({throttle:1},modelId==='10'?20:9);
  assert(lane.distanceM<start);
  step({[exit]:true,throttle:1});
  if(exit==='selectNeutral'){
   settle(0,{footBrake:1});
   step({selectForward:true});
  }else {
   assert(lane.waitingLift);
   step({throttle:1},90);
   assert(lane.waitingLift);
   assert.equal(lane.pendingRange,'selectForward');
  }
  settle(1);
  assert.equal(lane.grindCount,0);
  step({footBrake:1},4);
  assert.equal(lane.pendingRange,null);
 }
 const session=createOfflineRace({player:{modelId:'01',transmission,plate:'TST-123'},mode:'guest'});
 const step=input=>session.advance({footBrake:1,clutchPedal:0,...input},.05).lanes[0];
 let lane=step({selectReverse:true});
 for(let j=0;j<10&&lane.targetGear!==-1;j++)lane=step({});
 assert.equal(lane.targetGear,-1);
 step({selectNeutral:true});
 for(let j=0;j<20;j++)lane=step({});
 assert.equal(lane.gear,0);
 step({selectForward:true});
 for(let j=0;j<20;j++)lane=step({});
 assert.equal(lane.gear,1);
}
console.log('Staging reverse, neutral, first, drive and overlapping range taps passed.');
for(const transmission of ['manual','automatic']){
 for(const rolling of [false,true]){
  const race=createOfflineRace({player:{modelId:'01',transmission,plate:'TST-351'},mode:'guest'});
  const step=(input={})=>race.advance({footBrake:0,clutchPedal:0,...input},.05).lanes[0];
  if(rolling)for(let i=0;i<7;i++)step({throttle:.42});
  let lane=step({selectReverse:true,assistReverse:true,throttle:rolling?.42:0});
  if(rolling){
   assert(lane.waitingLift);
   for(let i=0;i<4;i++)lane=step({throttle:.42});
   assert.equal(lane.pendingRange,'selectReverse');
  }
  for(let i=0;i<60;i++)lane=step();
  assert.equal(lane.gear,-1,transmission);
  assert.equal(lane.hardReverseWear,0);
  assert.equal(lane.grindCount,0);
  assert.equal(lane.pendingRange,null);
 }
}
