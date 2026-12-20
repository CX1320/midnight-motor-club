import assert from 'node:assert/strict';
import {createOfflineRace,normalizeLocalControls} from './offline-race-v1.16.19.mjs';
import {buildOfflineStarter,offlineTiming,CASH_DAYS_TRACK} from './offline-starter-build-v1.16.19.mjs';
import {initialDragMeeting,advanceDragMeeting,dragMeetingResult} from './drag-meeting-v1.16.19.mjs';
import {buttonSetup} from './race-button-v1.16.10.mjs';
import {classify} from './offline-rep-v1.16.11.mjs';
const turbo={catalogId:'mm11_overpass_01_willywilly',condition:100};
const bottle={catalogId:'mm11_raceworks_01_flicker',condition:100};
assert.deepEqual(normalizeLocalControls({starter:true,starterTorqueNm:110}),normalizeLocalControls({}));
assert.equal(buttonSetup({psi:8},null,{psi:30}).psi,4);
function pass(mode,held){
 const player={plate:'TST-001',modelId:'01',transmission:'automatic',upgrades:[turbo,bottle],
  service:{plate:'TST-001',raceButton:{mode,psi:3}}};
 const race=createOfflineRace({player,mode:'guest'});
 let l=race.view().lanes[0],peak=0,go=false;
 assert.equal(l.buttonMode,mode);
 for(let i=0;i<400;i++){
  go||=l.tree.green;
  const v=l.speedMps;
  const input=go?{footBrake:0,throttle:1,nitrous:held}:{footBrake:l.tree.stage?1:v>.24?.1:0,throttle:l.tree.stage?0:v<.27?.09:0};
  l=race.advance(input,.05).lanes[0];
  peak=Math.max(peak,l.boostPsi);
  if(l.distanceM>60)break;
 }
 assert(l.distanceM>55&&l.engineRunning);
 return [peak,l.nitrousRemaining];
}
const normal=pass('boost',false),extra=pass('boost',true),nitrous=pass('nitrous',true);
console.log({normal,extra,nitrous});
assert(extra[0]>normal[0]+1&&extra[0]<=9&&extra[1]===1&&nitrous[1]<1&&nitrous[0]<=6);
function entrant(laneId,transmission='manual'){
 const p=buildOfflineStarter({modelId:'01',plate:laneId==='left'?'TST-001':'TST-002',laneId,mode:'driver',track:CASH_DAYS_TRACK,transmission});
 p.admission.driverName=laneId;
 return p;
}
for(const transmission of ['manual','automatic']){
 const a=entrant('left',transmission),b=entrant('right',transmission);
 b.rival={build:{},reaction:.1};
 let meeting=initialDragMeeting(offlineTiming(.5,CASH_DAYS_TRACK),{mode:'driver',participants:[a,b]});
 const controls={throttle:0,footBrake:1,clutchPedal:0,handbrake:0,heldDirections:{}};
 const engine=meeting.lanes.left.car.powertrain.engine;
 engine.omega=.1;
 meeting=advanceDragMeeting(meeting,{left:controls,right:controls},.05);
 assert(meeting.lanes.left.car.powertrain.engine.running);
 const t=meeting.timing.lanes;
 t.left.departedAtS=t.right.departedAtS=.01;
 const npc=meeting.lanes.right.car.powertrain.engine;
 npc.damage.pistons=1;npc.running=false;npc.failedParts=['pistons'];
 meeting=advanceDragMeeting(meeting,{left:controls,right:controls},.01);
 const timing=meeting.timing.lanes;
 assert(timing.right.retired&&timing.right.fouls.some(f=>f.reason==='breakage'));
 assert(!meeting.lanes.right.car.powertrain.engine.running);
 assert(!dragMeetingResult(meeting,{pairedFinish:true}).finalSlipReady);
 timing.left.finish={clockS:15,etS:14.99,trapMph:90};
 const result=dragMeetingResult(meeting,{pairedFinish:true});
 assert(result.finalSlipReady&&result.winnerLaneId==='left');
 assert.equal(classify({result,myLane:'left',mode:'driver',phase:'results'},'01').outcome,'win');
 timing.left.fouls.push({reason:'red-light',timeS:.01});
 assert.equal(dragMeetingResult(meeting,{pairedFinish:true}).winnerLaneId,null);
 const pair=initialDragMeeting(offlineTiming(.5,CASH_DAYS_TRACK),{mode:'driver',participants:[entrant('left',transmission),entrant('right',transmission)]});
 pair.lanes.right.rival={build:{},reaction:.1};
 pair.timing.lanes.left.departedAtS=pair.timing.lanes.right.departedAtS=.01;
 pair.lanes.left.car.powertrain.engine.damage.headGasket=1;
 const broken=advanceDragMeeting(pair,{left:controls,right:controls},.01);
 assert(broken.timing.lanes.left.retired);
 assert(!dragMeetingResult(broken,{pairedFinish:true}).finalSlipReady);
 broken.timing.lanes.right.finish={clockS:15,etS:14.99,trapMph:90};
 const loss=dragMeetingResult(broken,{pairedFinish:true});
 assert(loss.finalSlipReady&&loss.winnerLaneId==='right');
}
console.log('Scramble, spray, no ignition input, anti-stall and opponent engine failure passed.');
