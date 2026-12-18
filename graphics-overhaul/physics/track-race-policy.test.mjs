import assert from 'node:assert/strict';
import {defineTrack} from './vehicle-config.mjs';
import {defineFirstTrackTiming,FIRST_TRACK_TIMED_M,FIRST_TRACK_SHUTDOWN_M} from './track-race-policy.mjs';
import {initialDragTiming,advanceDragTiming,dragTreeView,timingSlip} from './drag-timing.mjs';
import {dragMeetingResult} from './drag-meeting.mjs';
import {quoteTrackRaceRewards} from './race-rewards.mjs';
import {quotedMissedCallStreetCred} from './street-cred.mjs';
import {leadingSpectatorLane} from './race-spectator.mjs';
const nearly=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const finish=FIRST_TRACK_TIMED_M,end=finish+400+50;
const track=defineTrack({id:'mmc-quarter',revision:'test',timedLengthM:finish,shutdownLengthM:FIRST_TRACK_SHUTDOWN_M,endM:end,lanes:[{id:'left',leftM:-4,rightM:0},{id:'right',leftM:0,rightM:4}],segments:[{fromM:0,toM:finish+400,zone:'asphalt',surfaceId:'test-dry',gradeRad:0},{fromM:finish+400,toM:end,zone:'sand',surfaceId:'test-sand',gradeRad:0}]});
const cfg={stageBeamHeightM:.05,approachGapM:.4,randomUnit:.25};
const spec=defineFirstTrackTiming(track,cfg);
assert.equal(spec.treeType,'sportsman');assert.equal(spec.stageHoldS,1.25);assert.equal(spec.reactionOffsetS,.5);assert.equal(spec.initialMovementTimeoutS,10);assert.equal(spec.stagingTimeoutS,7);
assert.equal(defineFirstTrackTiming(track,{...cfg,randomUnit:0}).stageHoldS,1);
assert.ok(defineFirstTrackTiming(track,{...cfg,randomUnit:.999}).stageHoldS<2);
assert.throws(()=>defineFirstTrackTiming(track,{...cfg,randomUnit:1}),/random sample/);
assert.throws(()=>defineFirstTrackTiming({...track,shutdownLengthM:600},cfg),/400 m/);
assert.deepEqual(spec.checkpoints.map(p=>p.name),['60','330','660','1000','finish']);
for(const p of spec.checkpoints.filter(p=>['660','finish'].includes(p.name)))nearly(p.distanceM-p.trapStartM,66*.3048);
const sample=(c,v=0,nose=c+.8)=>({frontCenterM:c,forwardSpeedMps:v,noseM:nose,front:{frontLeft:{leadingM:c+.2,trailingM:c-.2},frontRight:{leadingM:c+.2,trailingM:c-.2}}});
const init=(mode='driver')=>initialDragTiming(spec,{mode,participants:[{laneId:'left',sample:sample(-.8),plate:'TST-001'},...(mode==='driver'?[{laneId:'right',sample:sample(-.8),plate:'TST-002'}]:[])]});
const step=(s,t,l,r)=>advanceDragTiming(spec,s,{timeS:t,samples:{left:typeof l==='number'?sample(l):l,...(r===undefined?{}:{right:typeof r==='number'?sample(r):r})}});
let s=init();assert.equal(dragTreeView(spec,s,'left').startStagingSeconds,10);
s=step(s,9.99,-.8,-.8);assert.equal(s.stagingCancelledAtS,null);s=step(s,10,-.8,-.8);
assert.equal(s.stagingCancelledAtS,10);assert.equal(s.lanes.left.stagingInactive,true);assert.equal(s.lanes.right.stagingInactive,true);assert.equal(s.lanes.left.fouls.length,0);
const meeting=(timing)=>({timing,lanes:Object.fromEntries(Object.keys(timing.lanes).map(id=>[id,{car:{phase:'stopped'},safety:{flag:null},safetyOutcome:null,stationaryS:1}]))});
const cancel=dragMeetingResult(meeting(s));assert.equal(cancel.cancelled,true);assert.equal(cancel.finalSlipReady,true);assert.equal(cancel.rewardCandidate,false);assert.deepEqual(cancel.missedStagingLaneIds,['left','right']);assert.deepEqual(Object.values(cancel.driverOutcomes),[null,null]);
const drivers=[{accountId:'a',laneId:'left',stakeCash:25},{accountId:'b',laneId:'right',stakeCash:25}];
assert.deepEqual(quoteTrackRaceRewards({mode:'driver',drivers,result:cancel}).map(x=>[x.netCashChange,x.trackPrizeCash]),[[0,0],[0,0]]);
assert.deepEqual(quotedMissedCallStreetCred({drivers:drivers.map(d=>({...d,rating:100,missedCall:cancel.missedStagingLaneIds.includes(d.laneId)}))}).map(x=>x.change),[-1,-1]);
// One moves before deadline; stationary lane receives actual DQ, not a cancelled pairing.
s=init();s=step(s,1,-.3,-.8);assert.ok(s.lanes.left.startedStagingAtS<1);s=step(s,2,-.1,-.8);s=step(s,10,-.1,-.8);assert.equal(s.stagingCancelledAtS,null);assert.equal(s.lanes.right.fouls[0].reason,'staging-inactivity');assert.equal(s.lanes.right.fouls[0].timeS,10);assert.equal(dragTreeView(spec,s,'right').red,true);assert.equal(s.lanes.right.retired,true);
s=step(s,11.25,-.1);assert.deepEqual(dragTreeView(spec,s,'left').amber,[true,false,false]);
s=step(s,11.75,-.1);assert.deepEqual(dragTreeView(spec,s,'left').amber,[false,true,false]);
s=step(s,12.25,-.1);assert.deepEqual(dragTreeView(spec,s,'left').amber,[false,false,true]);
const green=s.lanes.left.greenAtS;nearly(green,12.75);
// Perfect launch releases beam exactly on green, RT .500 instead of 0.
s=step(s,green,.2);assert.ok(s.lanes.left.fouls.length===0);nearly(s.lanes.left.rtS,.5);
// Actual splits plus last-66-ft average. Inactive opponent never gets a pass.
s=step(s,20,sample(finish-66*.3048-.8,40,finish-66*.3048));s=step(s,20.5,sample(finish-.8,80,finish));
const valid=dragMeetingResult(meeting(s));assert.equal(valid.winnerLaneId,'left');assert.equal(valid.rewardCandidate,true);assert.equal(valid.slips[1].finished,false);
assert.deepEqual(quoteTrackRaceRewards({mode:'driver',drivers,result:valid}).map(x=>[x.netCashChange,x.trackPrizeCash]),[[225,200],[-25,0]]);
assert.ok(timingSlip(s,'left').intervals['660'].trapMph>0);
// A driver exactly reaching the small movement threshold at 10s is not timed out.
s=init();s=step(s,9,-.79,-.79);s=step(s,10,-.78,-.78);assert.equal(s.stagingCancelledAtS,null);assert.equal(s.lanes.left.fouls.length,0);nearly(s.lanes.left.startedStagingAtS,10);
// Stage overshoot before first amber can be physically reversed and re-staged.
s=init();s=step(s,1,-.3,-.3);s=step(s,2,-.1,-.1);s=step(s,2.1,.3,-.1);assert.equal(s.lanes.left.departedAtS,null);assert.equal(s.lanes.left.overshotStage,true);assert.equal(s.lanes.left.fouls.length,0);s=step(s,2.2,.1,-.1);assert.equal(s.lanes.left.staged,true);assert.equal(s.lanes.left.overshotStage,false);
// Once the tree begins, beam departure before green remains a DQ and RT below .500.
s=step(s,s.armAtS,.1,-.1);const g=s.lanes.left.greenAtS;s=step(s,g-.05,.2,-.1);assert.ok(s.lanes.left.rtS<.5);assert.equal(s.lanes.left.fouls[0].reason,'red-light');
// Guest practice stays exempt from multiplayer inactivity.
s=init('guest');s=step(s,30,-.8);assert.equal(s.stagingCancelledAtS,null);assert.equal(s.lanes.left.fouls.length,0);
assert.equal(leadingSpectatorLane([{laneId:'left',distanceM:20,shutdownComplete:false},{laneId:'right',distanceM:32,shutdownComplete:false}]),'right');
assert.equal(leadingSpectatorLane([{laneId:'left',distanceM:20,shutdownComplete:false},{laneId:'right',distanceM:32,shutdownComplete:true}]),'left');
console.log('Official track policy: 10s movement deadline, cancellation/refund/SC quotes, survivor prize, normal tree, classic RT, re-stage, guest exception, measured speed traps and leading spectator camera passed.');
