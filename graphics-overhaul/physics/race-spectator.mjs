// Read-only public race projection. The server will publish these frames
// from the SAME running meeting, never simulate separate spectator cars.
// No account IDs, private dial-ins during a pass, controls, build recipes,
// damage conditions or private tune values cross the spectator boundary.
import {dragMeetingResult,meetingLaneView} from './drag-meeting.mjs';
import {WHEELS} from './tyre.mjs';
export function leadingSpectatorLane(lanes){
 if(!Array.isArray(lanes)||!lanes.length)throw new RangeError('Missing spectator lanes');
 const moving=lanes.filter(l=>!l.shutdownComplete);
 return [...(moving.length?moving:lanes)].sort((a,b)=>b.distanceM-a.distanceM)[0].laneId;
}
export function spectatorFrame(queue,matchId,meeting,viewerAccountId){
 const active=queue.active;
 if(!active||active.status!=='racing'||active.matchId!==matchId||active.entries.some(e=>e.accountId===viewerAccountId))return null;
 if(meeting.timingSpec.trackId!==queue.track.id||meeting.timingSpec.trackRevision!==queue.track.revision||Object.keys(meeting.lanes).length!==active.entries.length)throw new RangeError('Spectator meeting mismatch');
 const result=dragMeetingResult(meeting);
 const lanes=active.entries.map(e=>{
  const laneId=active.assignments[e.accountId],l=meeting.lanes[laneId],t=meeting.timing.lanes[laneId];
  if(!l||!t||t.plate!==e.plate||t.driverName!==e.driverName)throw new RangeError('Spectator lane mismatch');
  const car=l.car,p=car.launch.planar,v=car.launch.vertical,view=meetingLaneView(meeting,laneId);
  return {laneId,driverName:e.driverName,plate:e.plate,modelId:l.spec.build.vehicleId,phase:car.phase,
   distanceM:p.distanceM,lateralM:p.lateralM,yawRad:p.yawRad,forwardSpeedMps:p.forwardSpeedMps,
   pitchRad:v.pitchRad,rollRad:v.rollRad,heaveM:v.heaveM,
   wheels:Object.fromEntries(WHEELS.map(k=>[k,{rimOmega:car.launch.wheel[k].rimOmega,hubM:v.wheels[k].hubM}])),
   tree:{preStage:view.tree.preStage,stage:view.tree.stage,amber:[...view.tree.amber],green:view.tree.green,red:view.tree.red},
   finishOverlay:view.finishOverlay,winLight:view.winLight,rtS:view.slip.rtS,etS:view.slip.etS,trapMph:view.slip.trapMph,
   ...(result.finalSlipReady?{dialInS:view.slip.dialInS,dq:view.slip.fouls.length>0}:{}),
   shutdownComplete:car.phase==='stopped'||car.phase!=='impact'&&(t.stagingInactive||t.fouls.length>0&&t.departedAtS===null)&&l.stationaryS>=l.spec.launch.shutdownCourse.stopDwellS};
 });
 // Fixed-offset chase camera follows the leader among cars still moving.
 // When the leader stops, follow the other car until physical shutdown.
 lanes.sort((a,b)=>queue.track.lanes.find(l=>l.id===a.laneId).centerM-queue.track.lanes.find(l=>l.id===b.laneId).centerM);
 return {matchId,clockS:meeting.clockS,trackId:queue.track.id,finishM:queue.track.timedLengthM,endM:queue.track.endM,
  followLaneId:leadingSpectatorLane(lanes),
  lanes,finalSlipReady:result.finalSlipReady,winnerLaneId:result.winnerLaneId};
}
