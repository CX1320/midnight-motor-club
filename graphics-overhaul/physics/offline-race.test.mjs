import assert from 'node:assert/strict';
import {buildOfflineStarter,OFFLINE_TRACK} from './offline-starter-build.mjs';
import {pairedTimedPassComplete} from './drag-meeting.mjs';
import {createOfflineRace,normalizeLocalControls,neutral} from './offline-race.mjs';
const base={modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Test Driver',tyreCondition:85,admission:{mode:'driver',plate:'TST-001',inspectedSafety:{cage:'none',parachutes:0,tyreCondition:85}}};
for(const modelId of ['01','02','03'])for(const transmission of ['automatic','manual']){
 const p=buildOfflineStarter({...base,modelId,transmission,laneId:'left'});
 assert.equal(p.spec.build.vehicleId,modelId);
 assert.equal(p.initial.gear,transmission==='manual'?0:1);
}
assert.equal(OFFLINE_TRACK.timedLengthM,402.336);
assert.equal(OFFLINE_TRACK.shutdownLengthM,400);
assert.equal(normalizeLocalControls({throttle:2,footBrake:-1}).throttle,1);
assert.equal(normalizeLocalControls({throttle:2,footBrake:-1}).footBrake,0);
assert.throws(()=>createOfflineRace({player:base,mode:'guest',opponentId:'01'}));
assert.throws(()=>createOfflineRace({player:{...base,admission:null},opponentId:'01'}));
const paused=createOfflineRace({player:base,mode:'guest',laneChoice:'coin',coinBit:1});
assert.equal(paused.view().myLane,'right');assert.equal(paused.view().lanes.length,1);
paused.pause(true);assert.equal(paused.advance({throttle:1},.1).clockS,0);
paused.pause(false);assert.ok(paused.advance(neutral(),.05).clockS>0);
const abort=paused.abort();assert.equal(abort.phase,'aborted');assert.equal(abort.result.rewardCandidate,false);assert.equal(abort.result.rewardsAllowed,false);
const race=createOfflineRace({player:base,opponentId:'01',laneChoice:'left',randomUnit:.5});
let frame=race.view(),staged=false,green=false,finish=false,oneCrossed=false;
const pace=()=>{const l=frame.lanes.find(x=>x.laneId===frame.myLane),v=l.speedMps;
 if(l.slip.etS!=null)return neutral();
 if(l.tree.green){green=true;return {...neutral(),clutchPedal:0,footBrake:0,throttle:Math.min(1,.5+Math.max(0,v)/12)};}
 if(l.tree.stage){staged=true;return neutral();}
 return {...neutral(),clutchPedal:0,throttle:v<.27?.09:0,footBrake:Math.max(0,Math.min(.35,(v-.24)*.75))};
};
for(let i=0;i<1400&&frame.phase==='racing';i++){
 frame=race.advance(pace(),.05);
 if(frame.lanes.find(l=>l.laneId===frame.myLane).slip.etS!=null)finish=true;
 const crossed=frame.result.slips.filter(s=>s.finished).length;
 if(crossed===1){oneCrossed=true;assert.equal(frame.phase,'racing','do not end on the first finisher');}
 if(crossed===2){assert.equal(frame.phase,'results','show slip on the second timed crossing');break;}

}
console.log(JSON.stringify({phase:frame.phase,staged,green,finish,clock:frame.clockS,slips:frame.result.slips.map(s=>({name:s.driverName,et:s.etS,trap:s.trapMph,dq:s.dq,fouls:s.fouls})),lanes:frame.lanes.map(l=>({distance:l.distanceM,gear:l.gear,speed:l.speedMps,phase:l.phase,stationaryS:l.stationaryS}))}));
assert.ok(staged&&green&&finish&&oneCrossed);assert.equal(frame.phase,'results');
assert.equal(frame.result.slips.length,2);assert.ok(frame.result.slips.every(s=>s.finished&&!s.dq&&s.etS>0));
assert.ok(frame.result.slips.every(s=>s.trapMph>0));
assert.equal(frame.result.finalSlipReady,true);assert.equal(frame.result.rewardsAllowed,false);assert.equal(frame.result.rewardCandidate,false);
assert.ok(frame.lanes.some(l=>Math.abs(l.speedMps)>5),'at least one car still moving at result');
assert.ok(frame.lanes.every(l=>l.distanceM<OFFLINE_TRACK.timedLengthM+OFFLINE_TRACK.shutdownLengthM),'not waiting for shutdown');
assert.equal(race.advance({...neutral(),throttle:1},.1).clockS,frame.clockS,'no later physics after the result');
const mock=(a,b,phase='running')=>({timing:{lanes:{left:{finish:a},right:{finish:b}}},lanes:{left:{car:{phase:'running'}},right:{car:{phase}}}});
assert.equal(pairedTimedPassComplete(mock({},null)),false);
assert.equal(pairedTimedPassComplete(mock({},{})),true);
assert.equal(pairedTimedPassComplete(mock({},{},'impact')),false);
assert.equal(pairedTimedPassComplete({timing:{lanes:{left:{finish:{}}}},lanes:{left:{car:{phase:'running'}}}}),false);
console.log('Offline paired run: first finisher keeps racing, second crossing immediately completes slip, no shutdown wait, crash/solo exceptions passed');
