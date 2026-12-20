import assert from 'node:assert/strict';
import {createOfflineRace} from './offline-race-v1.16.16.mjs';
// Stock automatic XY with damage enabled. Stage, run wide open, then brake.
const race=createOfflineRace({player:{modelId:'10',transmission:'automatic',plate:'TST-001',conditions:{}},mode:'guest'});
let f=race.view(),go=false,peak=0;
for(let i=0;i<900&&f.phase==='racing';i++){
 const l=f.lanes[0],v=l.speedMps;
 go||=l.tree.green;
 peak=Math.max(peak,l.stressPct);
 assert(l.engineRunning);
 f=race.advance(go?{footBrake:l.finishOverlay?1:0,throttle:l.finishOverlay?0:1}:
  {footBrake:l.tree.stage?1:v>.24?.1:0,throttle:l.tree.stage?0:v<.27?.09:0},.05);
}
assert.equal(f.phase,'results');
assert(f.result.slips[0].finished&&peak>0&&peak<100&&f.condition.headGasket>0);
console.log('Owned stock XY finished, peak stress',peak);
