// Local-only practice / NPC challenge coordinator. It has no account, cash,
// SC, public journal, network or multiplayer settlement methods.
import {buildOfflineStarter,offlineTiming,OFFLINE_TRACK,OFFLINE_CALIBRATION_NOTICE} from './offline-starter-build.mjs';
import {initialDragMeeting,advanceDragMeeting,dragMeetingResult,meetingLaneView} from './drag-meeting.mjs';
import {omegaToRpm} from './engine.mjs';
export const OFFLINE_NPCS=Object.freeze([
 {id:'01',name:'Mitch',model:'Holden VX Commodore Executive',plate:'NPC-101',paint:'#a9b5c7'},
 {id:'02',name:'Dylan',model:'Toyota KE70 Corolla',plate:'NPC-102',paint:'#c2a969'},
 {id:'03',name:'Jess',model:'Hyundai Excel X3',plate:'NPC-103',paint:'#b94e56'}
]);
export const neutral=()=>({throttle:0,clutchPedal:1,footBrake:1,handbrake:0,heldDirections:{}});
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function normalizeLocalControls(input){
 const c=neutral();
 for(const k of ['throttle','clutchPedal','footBrake','handbrake'])if(Number.isFinite(input?.[k]))c[k]=clamp(input[k],0,1);
 for(const k of ['upshift','downshift','selectReverse','selectForward','starter','manualDeploy','autoArmed','diffLock','bump','transbrake'])c[k]=input?.[k]===true;
 c.starterTorqueNm=c.starter?110:0;
 for(const k of ['left','right','up','down'])c.heldDirections[k]=input?.heldDirections?.[k]===true;
 return c;
}
// The AI only uses the same pedals / gears as the player, never sets car
// pose, speed, staging beams or race result. All distances are observations.
export function npcControls(meeting,id,reactionS){
 const l=meeting.lanes[id],car=l.car,t=meeting.timing.lanes[id];
 if(car.phase!=='running'||t.finish||t.stagingInactive||t.fouls.some(f=>f.reason==='staging-timeout'))return neutral();
 const v=car.launch.planar.forwardSpeedMps,tree=meetingLaneView(meeting,id).tree;
 if(t.departedAtS===null){
  if(t.staged&&car.powertrain.gear===-1)return {...neutral(),selectForward:true};
  if(t.staged&&(!tree.green||meeting.clockS<(t.greenAtS??Infinity)+reactionS))return neutral();
  if(tree.green&&t.staged)return {...neutral(),throttle:.5,footBrake:0,clutchPedal:0};
  // Creep towards the beam at ~0.25 m/s; braking is feedback from the
  // actual speed, not an artificial position clamp. Stop on stage make.
  if(t.overshotStage&&meeting.timing.armedAtS===null){
   if(car.powertrain.gear!==-1)return {...neutral(),selectReverse:true};
   return {...neutral(),throttle:v>-.18?.05:0,clutchPedal:0,footBrake:v<-.24?.20:0};
  }
  if(car.powertrain.gear===-1)return {...neutral(),selectForward:true};
  return {...neutral(),clutchPedal:0,throttle:v<.27?.09:0,footBrake:clamp((v-.24)*.75,0,.35)};
 }
 // A completed or retired lane brakes physically rather than teleporting.
 return {...neutral(),throttle:clamp(.5+Math.max(0,v)/12,.5,1),footBrake:0,clutchPedal:0,
  heldDirections:car.stability.cue&&Math.abs(meeting.clockS-car.stability.cue.targetS)<.03?{[car.stability.cue.direction]:true}:{}};
}
export function createOfflineRace({player,opponentId=null,laneChoice='left',coinBit=0,randomUnit=.5,mode='driver'}){
 if(!['driver','guest'].includes(mode)||!['left','right','coin'].includes(laneChoice)||![0,1].includes(coinBit)||!player)throw new RangeError('Invalid offline race');
 if(mode==='driver'&&!OFFLINE_NPCS.some(x=>x.id===opponentId))throw new RangeError('Choose an offline opponent');
 if(mode==='guest'&&opponentId!==null)throw new RangeError('Guest runs are solo');
 const myLane=laneChoice==='coin'?(coinBit?'right':'left'):laneChoice,otherLane=myLane==='left'?'right':'left';
 const npc=OFFLINE_NPCS.find(x=>x.id===opponentId)??null;
 const p=buildOfflineStarter({...player,laneId:myLane,mode});
 p.admission.driverName=mode==='guest'?'Guest':player.driverName;
 if(mode==='driver'){
  if(!player.admission||player.admission.mode!=='driver'||player.admission.plate!==player.plate)throw new RangeError('Driver is not checked in');
  if((player.admission.inspectedSafety?.parachutes??0)>0)throw new RangeError('Installed parachute calibration is not yet available in offline starter racing');
  p.admission.safety={...p.admission.safety,flag:player.admission.inspectedSafety?.flag??null};
 }
 const participants=[p];
 if(npc){const n=buildOfflineStarter({modelId:npc.id,transmission:'automatic',plate:npc.plate,laneId:otherLane,mode,seed:2});n.admission.driverName=npc.name;participants.push(n);}
 const timing=offlineTiming(randomUnit);
 let meeting=initialDragMeeting(timing,{mode,participants}),phase='racing',paused=false,reason=null;
 function view(){
  const result=dragMeetingResult(meeting),lanes=Object.entries(meeting.lanes).map(([id,l])=>{
   const t=meetingLaneView(meeting,id),car=l.car,p=car.launch.planar,v=car.launch.vertical;
   return {laneId:id,driverName:meeting.timing.lanes[id].driverName,plate:l.spec.plate,modelId:l.spec.build.vehicleId,paint:id===myLane?player.paint:npc?.paint,
    distanceM:p.distanceM,lateralM:p.lateralM,yawRad:p.yawRad,pitchRad:v.pitchRad,rollRad:v.rollRad,heaveM:v.heaveM,
    speedMps:p.forwardSpeedMps,rpm:omegaToRpm(car.powertrain.engine.omega),gear:car.powertrain.gear,engineRunning:car.powertrain.engine.running,clutch:car.powertrain.coupler,
    phase:car.phase,stationaryS:l.stationaryS,tree:t.tree,geometry:t.geometry,stageM:t.stageM,preStageM:t.preStageM,stagingPopup:t.stagingPopup,
    finishOverlay:t.finishOverlay,slip:t.slip,winLight:t.winLight,qte:id===myLane?car.stability.cue:null,
    wheelRotation:Object.fromEntries(Object.entries(car.launch.wheel).map(([k,w])=>[k,w.rimRotationRad]))};
  });
  const own=lanes.find(l=>l.laneId===myLane),other=lanes.find(l=>l.laneId!==myLane);
  const followLaneId=(own.phase==='stopped'||own.phase==='impact'||own.stationaryS>=.3&&result.decided)&&other&&other.phase==='running'?other.laneId:myLane;
  return {phase,paused,reason,myLane,clockS:meeting.clockS,mode,notice:OFFLINE_CALIBRATION_NOTICE,track:OFFLINE_TRACK,lanes,followLaneId,result:{...result,driverOutcomes:Object.fromEntries(Object.entries(result.driverOutcomes).map(([id,outcome])=>[id,outcome?{...outcome,rewardsCandidate:false,revokeMultiplayer:false}:null])),rewardsAllowed:false,rewardCandidate:false},offline:true};
 }
 function advance(controls,elapsedS){
  if(phase!=='racing'||paused)return view();
  const input=normalizeLocalControls(controls),npcInput=npc?npcControls(meeting,otherLane,.14+randomUnit*.16):null;
  meeting=advanceDragMeeting(meeting,{[myLane]:input,...(npc?{[otherLane]:npcInput}:{})},elapsedS);
  const status=dragMeetingResult(meeting);
  if(status.finalSlipReady){phase='results';reason=status.cancelled?'Staging cancelled':null;}
  // A first-impact state is not a physical stop. Never award a result or
  // claim a completed pass based on one; allow the local race to exit.
  if(Object.values(meeting.lanes).some(l=>l.car.phase==='impact')){phase='aborted';reason='Crash — recovery required. Return to pits.';}
  if(meeting.clockS>=90&&phase==='racing'){phase='aborted';reason='Run timed out — DNF.';}
  return view();
 }
 return {view,advance,pause(value){paused=value===true&&phase==='racing';return view();},abort(){if(phase==='racing'){phase='aborted';reason='Run abandoned — no result.';}return view();}};
}
