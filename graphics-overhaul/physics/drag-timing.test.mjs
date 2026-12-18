import assert from 'node:assert/strict';
import {defineDragTiming,initialDragTiming,advanceDragTiming,dragTreeView,timingSlip,FOOT_M} from './drag-timing.mjs';
import {defineTrack} from './vehicle-config.mjs';
import {assignDragLanes,dragMeetingResult} from './drag-meeting.mjs';
import {initialRaceQueue,joinRaceQueue,leaveRaceQueue,callNextRace,chooseQueuedLane,resolveQueuedLanes,beginQueuedRace,finishQueuedRace,raceQueueView} from './race-queue.mjs';
const approx=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' != '+b);
const track=defineTrack({id:'quarter',revision:'r1',timedLengthM:1320*FOOT_M,shutdownLengthM:1320*FOOT_M,endM:850,lanes:[{id:'left',leftM:-4,rightM:0},{id:'right',leftM:0,rightM:4}],segments:[{fromM:0,toM:850,zone:'asphalt',surfaceId:'dry',gradeRad:0}]});
const options={treeType:'sportsman',stageBeamHeightM:.05,stageHoldS:.2,approachGapM:.4};
const spec=defineDragTiming(track,options);
const sample=(center,speed=0,nose=center+.8)=>({frontCenterM:center,forwardSpeedMps:speed,noseM:nose,front:{frontLeft:{leadingM:center+.2,trailingM:center-.2},frontRight:{leadingM:center+.2,trailingM:center-.2}}});
const init=(sp=spec,mode='driver',laneMode='heads-up',pair=true)=>initialDragTiming(sp,{mode,laneMode,participants:[{laneId:'left',sample:sample(-.8),dialInS:12,plate:'TST-001',driverName:'L'},...(pair?[{laneId:'right',sample:sample(-.8),dialInS:10,plate:'TST-002',driverName:'R'}]:[])]});
function step(sp,s,t,left,right,extra={}){return advanceDragTiming(sp,s,{timeS:t,samples:{left:typeof left==='number'?sample(left):left,...(right===undefined?{}:{right:typeof right==='number'?sample(right):right})},...extra});}
assert.throws(()=>initialDragTiming(spec,{mode:'guest',participants:[{laneId:'left',sample:sample(-.1)}]}),/start before/);
assert.throws(()=>init(spec,'guest','heads-up',true),/solo only/);
let s=init();
s=step(spec,s,1,-.3,-.8);
assert.equal(s.lanes.left.preStaged,true);assert.equal(s.lanes.left.staged,false);assert.equal(s.stagingDeadline,null);
s=step(spec,s,2,-.1,-.8);
assert.equal(s.lanes.left.staged,true);assert.equal(s.stagingDeadline,null,'not with opponent still outside pre-stage');
s=step(spec,s,3,-.1,-.3);
approx(s.stagingDeadline.expiresAtS-s.stagingDeadline.startsAtS,7);
const deadline=s.stagingDeadline.expiresAtS;
assert.equal(dragTreeView(spec,s,'right').stagingSeconds>6,true);
s=step(spec,s,deadline-.1,-.1,-.3);assert.equal(s.lanes.right.fouls.length,0);
s=step(spec,s,deadline+.01,-.1,-.3);
assert.equal(s.lanes.right.fouls[0].reason,'staging-timeout');approx(s.lanes.right.fouls[0].timeS,deadline);
assert.equal(dragTreeView(spec,s,'right').red,true);
s=step(spec,s,deadline+.2,-.1,-.3);assert.equal(dragTreeView(spec,s,'left').amber[0],true);
s=step(spec,s,deadline+.71,-.1,-.3);assert.equal(dragTreeView(spec,s,'left').amber[1],true);
s=step(spec,s,deadline+1.21,-.1,-.3);assert.equal(dragTreeView(spec,s,'left').amber[2],true);
s=step(spec,s,deadline+1.7,-.1,-.3);assert.equal(dragTreeView(spec,s,'left').green,true);
assert.equal(dragTreeView(spec,s,'right').green,false);
// Physical stage make on the exact deadline is accepted.
let tie=init();tie=step(spec,tie,1,-.3,-.3);tie=step(spec,tie,2,-.1,-.3);
const end=tie.stagingDeadline.expiresAtS;tie=step(spec,tie,end,-.1,-.2);assert.equal(tie.lanes.right.fouls.length,0);assert.equal(tie.lanes.right.staged,true);
// No reset by opponent backing out of pre-stage.
let backing=init();backing=step(spec,backing,1,-.3,-.3);backing=step(spec,backing,2,-.1,-.3);
const latch=backing.stagingDeadline.expiresAtS;backing=step(spec,backing,3,-.1,-.8);assert.equal(backing.stagingDeadline.expiresAtS,latch);
backing=step(spec,backing,latch+.01,-.1,-.8);assert.equal(backing.lanes.right.fouls[0].reason,'staging-timeout');
// Real manual staging and early creep: beam release not throttle press.
let solo=init(spec,'guest','heads-up',false);
solo=step(spec,solo,1,-.3);solo=step(spec,solo,2,-.1);const green=solo.lanes.left.greenAtS;
solo=step(spec,solo,green-.8,.3);
assert.equal(solo.lanes.left.fouls[0].reason,'red-light');assert.ok(solo.lanes.left.rtS<0);assert.equal(dragTreeView(spec,solo,'left').red,true);
assert.equal(solo.lanes.left.finish,null);
// Fast observation across both beams in one step sees both events.
let sweep=init(spec,'driver','heads-up',false);sweep=step(spec,sweep,1,.7);assert.ok(sweep.lanes.left.departedAtS!==null);assert.equal(sweep.lanes.left.fouls[0].reason,'red-light');
// Deep-stage and no deep-stage class explicitly configured.
let deep=init(spec,'driver','heads-up',false);deep=step(spec,deep,1,-.3);deep=step(spec,deep,2,-.1);deep=step(spec,deep,2.1,.08);assert.equal(dragTreeView(spec,deep,'left').deepStage,true);
const shallowSpec=defineDragTiming(track,{...options,allowDeepStage:false});let shallow=init(shallowSpec,'driver','heads-up',false);shallow=step(shallowSpec,shallow,1,-.3);shallow=step(shallowSpec,shallow,2,-.1);shallow=step(shallowSpec,shallow,2.1,.08);assert.equal(shallow.lanes.left.fouls[0].reason,'deep-stage');
// Pro tree simultaneous ambers, accurate rollout/RT, independent ET,
// measured last-66-ft average speed, not the instantaneous speedometer.
const pro=defineDragTiming(track,{...options,treeType:'pro'});
let pass=init(pro,'guest','heads-up',false);pass=step(pro,pass,1,-.3);pass=step(pro,pass,2,-.1);
assert.deepEqual(dragTreeView(pro,pass,'left').amber,[true,true,true]);
const greenAt=pass.lanes.left.greenAtS;
pass=step(pro,pass,greenAt,-.1);assert.equal(dragTreeView(pro,pass,'left').green,true);
pass=step(pro,pass,greenAt+.2,.3);approx(pass.lanes.left.rtS,.15);
const departure=pass.lanes.left.departedAtS;
const trapStart=pro.finishM-66*FOOT_M;
pass=step(pro,pass,14,sample(trapStart-.8,40,trapStart));
pass=step(pro,pass,14.5,sample(pro.finishM-.8,80,pro.finishM));
const slip=timingSlip(pass,'left');approx(slip.etS,14.5-departure);
approx(slip.trapMph,66*FOOT_M/.5*2.2369362920544);
assert.equal(Object.keys(slip.intervals).length,4);assert.ok(slip.intervals['60'].etS<slip.intervals['330'].etS);assert.ok(slip.intervals['660'].trapMph>0);
assert.equal(slip.fouls.length,0);
// Independently staggered bracket tree: slower dial-in gets earlier green.
let bracket=init(pro,'driver','bracket');bracket=step(pro,bracket,1,-.3,-.3);bracket=step(pro,bracket,2,-.1,-.1);
approx(bracket.lanes.right.greenAtS-bracket.lanes.left.greenAtS,2);
// Lane preferences: opposite choices honoured; same choice requires coin.
const assign=(choiceA,choiceB,coinBit)=>assignDragLanes(track,{driverA:'A',driverB:'B',choiceA,choiceB,coinBit});
assert.deepEqual(assign('left','right').assignments,{A:'left',B:'right'});assert.equal(assign('left','right').coinUsed,false);
assert.deepEqual(assign('right','left').assignments,{A:'right',B:'left'});
assert.deepEqual(assign('left','left',1).assignments,{A:'right',B:'left'});
assert.equal(assign('right','right',0).coinUsed,true);
assert.deepEqual(assign('coin','right',0).assignments,{A:'left',B:'right'});
assert.throws(()=>assign('left','left'),/coin toss required/);
// FIFO lobby, lane choice only for the called pair, locked choices, one
// coin toss, safely return other racer to original queue position.
let queue=initialRaceQueue(track);
const join=(q,id,format='heads-up',mode='driver')=>joinRaceQueue(q,{accountId:id,entryId:'entry-'+id,driverName:id,plate:'TST-00'+({A:1,B:2,C:3,D:4}[id]),mode,format});
queue=join(queue,'A');assert.equal(callNextRace(queue).active,null);
queue=join(queue,'B');queue=join(queue,'C');assert.equal(raceQueueView(queue,'C').ahead,2);
queue=callNextRace(queue);const matchId=queue.active.matchId;
assert.equal(raceQueueView(queue,'A').chooseLane,true);assert.equal(raceQueueView(queue,'C').chooseLane,false);assert.equal(raceQueueView(queue,'C').position,1);
assert.throws(()=>resolveQueuedLanes(queue,{matchId,coinBit:1}),/Waiting for lane choices/);
queue=chooseQueuedLane(queue,{matchId,accountId:'A',choice:'left'});
assert.throws(()=>chooseQueuedLane(queue,{matchId,accountId:'A',choice:'right'}),/locked/);
queue=chooseQueuedLane(queue,{matchId,accountId:'B',choice:'left'});
queue=resolveQueuedLanes(queue,{matchId,coinBit:1});assert.equal(queue.active.assignments.A,'right');
assert.throws(()=>leaveRaceQueue(queue,'A'),/committed/);
assert.throws(()=>beginQueuedRace(queue,matchId,{clockS:0,tick:0,timing:{mode:'driver',laneMode:'heads-up',lanes:{}},lanes:{}}),/format mismatch/);
const fakeMeeting={clockS:0,tick:0,timing:{mode:'driver',laneMode:'heads-up',lanes:{right:{plate:'TST-001',driverName:'A',departedAtS:null,preStaged:false,staged:false},left:{plate:'TST-002',driverName:'B',departedAtS:null,preStaged:false,staged:false}}},lanes:{left:{},right:{}}};
queue=beginQueuedRace(queue,matchId,fakeMeeting);
assert.equal(raceQueueView(queue,'C').spectatingMatchId,matchId);assert.equal(raceQueueView(queue,'A').spectatingMatchId,null);
assert.equal(raceQueueView(queue,'not-queued').spectatingMatchId,matchId);
assert.throws(()=>finishQueuedRace(queue,matchId,{finalSlipReady:false}),/physical shutdown/);
queue=finishQueuedRace(queue,matchId,{finalSlipReady:true});
queue=join(queue,'D');queue=callNextRace(queue);
assert.equal(queue.active.entries[0].accountId,'C');assert.equal(raceQueueView(queue,'C').spectatingMatchId,null);assert.equal(raceQueueView(queue,'C').chooseLane,true);queue=leaveRaceQueue(queue,'D');assert.equal(queue.waiting[0].accountId,'C');
console.log('Drag timing: real beam transitions, both tree types, 7-second timeout and exact boundary, red lights, deep staging, reaction/elapsed/trap times, handicap start, lane preferences and queue transitions verified.');

// Distinct ET vs actual finish clock, and bracket breakout adjudication.
const syntheticMeeting=(laneMode,a,b)=>({timing:{mode:'driver',laneMode,lanes:Object.fromEntries([['left',a],['right',b]].map(([id,def])=>[id,{plate:'TST-00'+(id==='left'?1:2),driverName:id,dialInS:def.dialInS??null,finish:{clockS:def.clockS,etS:def.etS,trapMph:105},rtS:def.rtS??.1,checkpoints:{},fouls:def.fouls??[],departedAtS:1,retired:false}]))},lanes:Object.fromEntries(['left','right'].map(id=>[id,{car:{phase:'stopped'},safety:{flag:null},safetyOutcome:null}]))});
assert.equal(dragMeetingResult(syntheticMeeting('heads-up',{etS:10,clockS:12},{etS:10.2,clockS:11.8})).winnerLaneId,'right');
assert.equal(dragMeetingResult(syntheticMeeting('bracket',{etS:10,clockS:11,dialInS:10.1},{etS:10.5,clockS:11.5,dialInS:10.4})).winnerLaneId,'right');
const bothFoul=dragMeetingResult(syntheticMeeting('heads-up',{etS:10,clockS:11,fouls:[{reason:'red-light'}]},{etS:10.2,clockS:11.2,fouls:[{reason:'centerline'}]}));
assert.equal(bothFoul.winnerLaneId,null);assert.equal(bothFoul.rewardCandidate,false);assert.equal(bothFoul.rewardsAllowed,false);

assert.equal(bothFoul.driverOutcomes.left.outcome,'loss');
assert.equal(bothFoul.driverOutcomes.right.outcome,'loss');
const safetyMeeting=syntheticMeeting('heads-up',{etS:9.99,clockS:11,fouls:[{reason:'scrutineering'}]},{etS:10.2,clockS:11.2});
safetyMeeting.lanes.left.safetyOutcome={dq:true,kickOut:true,flag:{etHundredths:999,trapMph:140}};
const safetyResult=dragMeetingResult(safetyMeeting);
assert.deepEqual(safetyResult.driverOutcomes.left,{outcome:'loss',requiresRecheck:true,revokeMultiplayer:true,rewardsCandidate:false});
assert.equal(safetyResult.driverOutcomes.right.outcome,'win');

const firstWorse=dragMeetingResult(syntheticMeeting('heads-up',{etS:10,clockS:11,fouls:[{reason:'red-light',timeS:1.1}]},{etS:10.2,clockS:11.2,fouls:[{reason:'centerline',timeS:4}]}));
assert.equal(firstWorse.winnerLaneId,null);
assert.equal(firstWorse.wagerWinnerLaneId,'right');
assert.equal(firstWorse.rewardCandidate,false);
const simultaneously=dragMeetingResult(syntheticMeeting('heads-up',{etS:10,clockS:11,fouls:[{reason:'red-light',timeS:1.1}]},{etS:10.2,clockS:11.2,fouls:[{reason:'red-light',timeS:1.1}]}));
assert.equal(simultaneously.wagerWinnerLaneId,null);

// Actual pre-tree restage cannot reset the original double-bulb deadline.
const restageSpec=defineDragTiming(track,{...options,stageHoldS:2,allowPreTreeRestage:true});
let rs=init(restageSpec);rs=step(restageSpec,rs,1,-.3,-.3);rs=step(restageSpec,rs,2,-.1,-.3);
const originalDeadline=rs.stagingDeadline.expiresAtS;
rs=step(restageSpec,rs,3,-.1,-.1);
assert.equal(rs.stagingDeadline.expiresAtS,originalDeadline);
assert.equal(rs.stagingDeadline.waitingFor,null);
rs=step(restageSpec,rs,3.1,-.3,-.1);
assert.equal(rs.stagingDeadline.expiresAtS,originalDeadline);
assert.equal(rs.stagingDeadline.waitingFor,'left');
rs=step(restageSpec,rs,originalDeadline-.2,-.3,-.1);
rs=step(restageSpec,rs,originalDeadline+.01,-.3,-.1);
assert.equal(rs.lanes.left.fouls[0].reason,'staging-timeout');
approx(rs.lanes.left.fouls[0].timeS,originalDeadline);
console.log('Seven-second double-bulb deadline survives both drivers staging and subsequent backing out.');
