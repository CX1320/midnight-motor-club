import assert from 'node:assert/strict';
import {shortTrack,createOfflineRace,npcControls,progressiveLocalBrake,normalizeLocalControls} from '../graphics-overhaul/physics/offline-race-v1.18.0.mjs';
import {createOfflineRace as original} from '../graphics-overhaul/physics/offline-race-v1.16.25.mjs';
import {buildOfflineStarter,offlineTiming,OFFLINE_TRACK} from '../graphics-overhaul/physics/offline-starter-build-v1.16.23.mjs';
import {defineDragTiming} from '../graphics-overhaul/physics/drag-timing.mjs';
import {initialDragMeeting,advanceDragMeeting,meetingLaneView} from '../graphics-overhaul/physics/drag-meeting-v1.16.23.mjs';
for(const category of ['quarter','eighth','dry']){
 const player={category,modelId:'01',transmission:'automatic',plate:'XYZ-123'};
 const quarter=category==='quarter';
 const track=quarter?OFFLINE_TRACK:shortTrack(category);
 const race=(quarter?original:createOfflineRace)({player,mode:'guest'});
 assert.equal(race.view().track.timedLengthM,quarter?402.336:201.168);
 assert.equal(track.segments[0].surfaceId,category==='dry'?'dry':'prepped');
 assert.equal(track.shutdownLengthM,400);
 const car=buildOfflineStarter({...player,mode:'guest',track,laneId:'left'});
 car.admission.driverName='Test';car.rival={build:{launch:.6},incident:'',reaction:.15};
 const timing=quarter?offlineTiming(.5):defineDragTiming(track,{treeType:'sportsman',stageBeamHeightM:.05,approachGapM:.30,stageHoldS:2.5,splitFeet:[60,330],speedTrapFeet:66,allowDeepStage:true,allowPreTreeRestage:true,reactionOffsetS:.5,initialMovementTimeoutS:10});
 let m=initialDragMeeting(timing,{mode:'guest',participants:[car]}),brake=0;
 for(let i=0;i<1150&&m.lanes.left.car.phase==='running';i++){
  const a=progressiveLocalBrake(m.lanes.left,normalizeLocalControls(npcControls(m,'left',.15)),brake,.05);
  brake=a.pressure;m=advanceDragMeeting(m,{left:a.controls},.05);
 }
 const slip=meetingLaneView(m,'left').slip;
 console.log(track.id,slip.etS,slip.fouls,m.lanes.left.car.phase);
 assert(slip.finished&&!slip.fouls.length);
 assert.equal(m.lanes.left.car.phase,'stopped');
}
