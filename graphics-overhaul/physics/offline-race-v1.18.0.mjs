import {modelNames} from './model-names-v1.16.26.mjs';
import {installedGuards,faultCorner} from './containment-v1.16.23.mjs';
import {applyConsequences,systemStress,startChecks} from './systems-v1.16.23.mjs';
import {buttonSetup} from './race-button-v1.16.10.mjs';
import {rating} from './offline-rep-v1.16.25.mjs';
import {driverName} from './driver-names-v1.16.1.mjs';
import {visibleBuild,stageStrength} from './visible-build-v1.16.23.mjs';
import {sprayRequest} from './cs-hardware-v1.16.3.mjs';
import {roster} from './showroom-v1.16.3.mjs';
import {localRival,eligible} from './npc-access-v1.16.25.mjs';
// Local-only practice / NPC challenge coordinator. It has no account, cash,
// SC, public journal, network or multiplayer settlement methods.
import {passCondition as baseCondition} from './pass-condition-v1.16.0.mjs';
export function passCondition(lane){
 const result=baseCondition(lane);
 const {service}=lane.car.environment;
 if(lane.car.mode==='driver'&&lane.car.engineConditions){
  const {cycles,pressureCycles,heatSeconds}=lane.car;
  for(const key of [...(lane.spec.supportSlots??[]),'chassis']){
   const load=lane.car.stressState?.levels[key]??0;
   const fatigue=key==='rings'?cycles*(3e-7+4e-6*(1-service.oilLevel*service.oilQuality)+(service.filter.installed?0:3e-6)):
    key==='chassis'||key==='tailshaft'?pressureCycles*3e-8:
    key==='thermostat'||key==='waterPump'?heatSeconds*8e-6+cycles*2e-7:
    key==='oilPump'?cycles*(3e-7+2e-6*(1-service.oilQuality*service.oilLevel)):
    cycles*4e-7+pressureCycles*2e-7;
   result[key]=Math.max(0,(lane.car.engineConditions[key]??1)-fatigue*(1+load**3));
  }
 }
 if(lane.car.mode==='driver'&&!service.filter.installed){
  // Unfiltered intake dust causes abrasive wear that survives a filter refit.
  const dust=lane.car.cycles*1.4e-6+lane.car.pressureCycles*4e-6;
  if(lane.spec.engine.adders?.turbo||lane.spec.engine.adders?.supercharger)
   result.induction=Math.max(0,(result.induction??lane.spec.engine.adders.turbo?.health??lane.spec.engine.adders.supercharger?.health??1)-dust*1.75);
  for(const key of ['intake','pistons','block','bearings']){
   result[key]=Math.max(0,(result[key]??1)-dust*(key==='bearings'?.45:1));
  }
 }
 if(lane.car.mode==='driver'&&service.coolantRevision!=null){
  const age=lane.car.cycles/1400+lane.car.heatSeconds/12;
  result.coolantQuality=Math.max(0,service.coolantQuality-age*.01);
  result.coolantLevel=Math.max(0,service.coolantLevel-Math.max(0,lane.car.heatSeconds-lane.car.clockS)*.001);
  result.coolantRevision=service.coolantRevision;
 }
 const failure=lane.car.stressState?.failed;
 if(failure&&lane.car.mode==='driver'){
  for(const [slot,loss] of Object.entries(lane.car.stressState.hits??{}))
   result[slot]=Math.max(0,(result[slot]??lane.car.engineConditions?.[slot]??1)-loss);
  for(const [slot,value] of Object.entries(lane.car.stressState.levels))if(value>=1)result[slot]=0;
 }
 applyConsequences(lane.car,result);
 return result;
}
import {buildOfflineStarter,offlineTiming,OFFLINE_TRACK,CASH_DAYS_TRACK,MACCAS_TRACK,OFFLINE_CALIBRATION_NOTICE} from './offline-starter-build-v1.16.23.mjs';
import {initialDragMeeting,advanceDragMeeting,dragMeetingResult,meetingLaneView} from './drag-meeting-v1.16.23.mjs';
import {MACCAS_NPCS,raceSetup,isStreetVenue} from './maccas-v1.16.25.mjs';
import {CASH_DAYS_NPCS} from './cash-days-v1.16.25.mjs';
import {omegaToRpm} from './engine.mjs';
const stripNames='Bec Ash Mel Josh Jai Jay Shane Kyle Tash Cam Mick Jade Rach'.split(' ');
export const OFFLINE_NPCS=Object.freeze([
 {id:'01',name:'Mitch',model:modelNames['01'],plate:'NPC-101',paint:'#a9b5c7'},
 {id:'02',name:'Dylan',model:modelNames['02'],plate:'NPC-102',paint:'#c2a969'},
 {id:'03',name:'Jess',model:modelNames['03'],plate:'NPC-103',paint:'#b94e56'},
 ...roster.map((c,i)=>({id:c.id,model:c.name,name:stripNames[i]??driverName(i+36),plate:'NPC-'+(100+Number(c.id))}))
]);
export const neutral=()=>({throttle:0,clutchPedal:1,footBrake:1,handbrake:0,heldDirections:{}});
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export function normalizeLocalControls(input){
 const c=neutral();
 c.shiftPresses=Number.isInteger(input?.shiftPresses)?clamp(input.shiftPresses,0,16):0;
 for(const k of ['throttle','clutchPedal','footBrake','handbrake'])if(Number.isFinite(input?.[k]))c[k]=clamp(input[k],0,1);
 for(const k of ['assistReverse','twoStep','manualAuto','upshift','downshift','selectReverse','selectForward','selectNeutral','manualDeploy','autoArmed','diffLock','bump','transbrake','nitrous'])c[k]=input?.[k]===true;
 // A digital brake is a held pedal request, not an instant 100% pressure.
 // Analog trigger pressure stays under the driver’s control.
 c.digitalBrake=input?.digitalBrake===true||(input?.digitalBrake!==false&&c.footBrake===1);
 for(const k of ['left','right','up','down'])c.heldDirections[k]=input?.heldDirections?.[k]===true;
 return c;
}
// Model the driver's progressive application of a binary brake input.
// Common pedal pressure (not independent wheel ABS) is reduced if a tyre
// approaches lock-up. Full pressure is available near rest to hold the car.
export function progressiveLocalBrake(lane,controls,previousPressure,elapsedS){
 if(!controls.digitalBrake||controls.footBrake<=0)return {controls,pressure:controls.footBrake};
 const car=lane.car,speed=car.launch.planar.forwardSpeedMps,absSpeed=Math.abs(speed);
 let target=controls.footBrake;
 if(absSpeed>.3){
  const worst=Math.max(...Object.entries(car.launch.wheel).map(([k,w])=>{
   const radius=lane.spec.tyreDefinitions[k].referenceUnloadedRadiusM*(car.tyreStates[k].condition===0?.75:.97);
   return Math.max(0,1-w.rimOmega*radius/speed);
  }));
  // Recover towards the ordinary rolling-brake range only after slip clears.
  // Scale the allowed pressure towards full hold as the vehicle comes to rest.
  const ordinary=.55+.45*clamp((.9-absSpeed)/.6,0,1);
  target=Math.min(target,ordinary);
  if(worst>.17&&absSpeed>.9)target=Math.min(target,Math.max(0,previousPressure-(worst-.15)*4*elapsedS));
 }
 const pressure=clamp(target,Math.max(0,previousPressure-10*elapsedS),Math.min(1,previousPressure+3*elapsedS));
 return {controls:{...controls,footBrake:pressure},pressure};
}
// The AI only uses the same pedals / gears as the player, never sets car
// pose, speed, staging beams or race result. All distances are observations.
export function npcControls(meeting,id,reactionS){
 const l=meeting.lanes[id],car=l.car,t=meeting.timing.lanes[id];
 if(t.finish&&l.rival)return {...neutral(),manualDeploy:true,autoArmed:true};
 if(car.phase!=='running'||t.retired||t.finish||t.stagingInactive||t.fouls.some(f=>f.reason==='staging-timeout'))return neutral();
 const manual=l.spec.powertrain.transmission.type==='manual';
 if(manual&&car.powertrain.gear===0)return {...neutral(),upshift:true};
 const v=car.launch.planar.forwardSpeedMps,tree=meetingLaneView(meeting,id).tree;
 if(t.departedAtS===null){
  if(t.staged&&car.powertrain.gear===-1)return {...neutral(),selectForward:true};
  if(manual&&!t.staged&&!t.overshotStage&&car.powertrain.gear===1)return {...neutral(),throttle:v<.27?.28:.09,clutchPedal:0,footBrake:v>.36?.13:0};
  if(l.rival&&t.staged&&(!tree.green||meeting.clockS<(t.greenAtS??Infinity)+reactionS))return {...neutral(),transbrake:!!l.spec.powertrain.transmission.transbrakeFitted,throttle:l.spec.powertrain.transmission.transbrakeFitted?1:manual?.18:.45,handbrake:1,clutchPedal:0};
  if(t.staged&&(!tree.green||meeting.clockS<(t.greenAtS??Infinity)+reactionS))return neutral();
  if(tree.green&&t.staged)return {...neutral(),throttle:l.rival?.build?.launch??.5,footBrake:0,clutchPedal:0};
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
 const slipping=Object.values(car.lastTelemetry?.tyres??{}).some(t=>t.pastPeak);
 const throttle=l.rival?clamp(l.rival.build.launch+Math.max(0,v)/66-(slipping?.35:0),.16,1):clamp(.5+Math.max(0,v)/12,.5,1);
 const shift=manual&&car.powertrain.gear<l.spec.powertrain.transmission.ratios.length&&
   omegaToRpm(car.powertrain.engine.omega)>=l.spec.engine.designRpm*.92&&car.powertrain.shiftRemainingS<=0;
 return {...neutral(),throttle:shift?0:throttle,upshift:shift,footBrake:0,clutchPedal:shift||car.powertrain.shiftRemainingS>0&&manual?1:0,
  heldDirections:car.stability.cue&&Math.abs(meeting.clockS-car.stability.cue.targetS)<.055?{[car.stability.cue.direction]:true}:{}};
}
// Compare live demand against each part's own limit, independent of accumulated wear.
export function stressReading(powertrain,box,stress={}){
 const readings={...powertrain.engine.partStress,...stress.levels};
 let stressPct=0,stressPart='';
 for(const [key,value] of Object.entries(readings)){
  const percent=Math.floor(100*value);
  if(percent>stressPct){stressPct=percent;stressPart=key}
 }
 if(stress.failed){stressPart=stress.failed;stressPct=100}
 if(stressPart==='coupler')stressPart=box.type==='manual'?'clutch':'converter';
 return {stressPct:Math.min(100,stressPct),stressPart:stressPct>=80?stressPart:'',chassisPct:Math.floor(100*(readings.chassis??0)),stressFailure:stress.failed??''};
}
import {defineTrack} from './vehicle-config.mjs';
import {defineDragTiming,FOOT_M} from './drag-timing.mjs';
export function shortTrack(category){
 if(!['dry','eighth'].includes(category))throw Error('Choose an eighth-mile lobby');
 const finish=660*FOOT_M,stop=finish+400;
 return defineTrack({...OFFLINE_TRACK,id:'mmc-eighth-'+category,timedLengthM:finish,endM:stop+55,segments:[
  {fromM:0,toM:finish,zone:'race',surfaceId:category==='dry'?'dry':'prepped',gradeRad:0},
  {fromM:finish,toM:stop,zone:'shutdown',surfaceId:'dry',gradeRad:0},
  {fromM:stop,toM:stop+55,zone:'trap',surfaceId:'sand',gradeRad:0}]});
}
export function createOfflineRace({player,rival=null,ratings={},opponentId=null,laneChoice='left',coinBit=0,randomUnit=.5,mode='driver',venue='strip',licenceTraining=false}){
 if(licenceTraining&&(mode!=='guest'||venue!=='strip'))throw new RangeError('Licence training must be solo guest practice');
 const street=isStreetVenue(venue),track=venue==='maccas'?MACCAS_TRACK:street?CASH_DAYS_TRACK:shortTrack(player.category),roster=venue==='maccas'?MACCAS_NPCS:street?CASH_DAYS_NPCS:OFFLINE_NPCS;
 if(street&&mode!=='driver')throw new RangeError('Street racing needs two entrants');
 if(!['strip','cash-days','maccas'].includes(venue)||!['driver','guest'].includes(mode)||!['left','right','coin'].includes(laneChoice)||![0,1].includes(coinBit)||!player)throw new RangeError('Invalid offline race');
 if(mode==='driver'&&!roster.some(x=>x.id===opponentId))throw new RangeError('Choose an offline opponent');
 if(mode==='guest'&&opponentId!==null)throw new RangeError('Guest runs are solo');
 const myLane=laneChoice==='coin'?(coinBit?'right':'left'):laneChoice,otherLane=myLane==='left'?'right':'left';
 const npc=roster.find(x=>x.id===opponentId)??null;
 const inspected=player.admission?.inspectedSafety;
 const p=buildOfflineStarter({...player,cage:player.cage??inspected?.cage,parachutes:player.parachutes??inspected?.parachutes,laneId:myLane,mode,track});
 if(!licenceTraining)startChecks(player.service?.systems,p.spec.hardware);
 if(player.transmission==='manual')p.initial.gear=1;
 p.admission.driverName=mode==='guest'?'Guest':player.driverName;
 if(mode==='driver'&&!street){
  if(!player.admission||player.admission.mode!=='driver'||player.admission.plate!==player.plate)throw new RangeError('Driver is not checked in');
  if(inspected?.parachutes!=null&&inspected.parachutes!==p.admission.safety.parachutes||inspected?.cage!=null&&inspected.cage!==p.admission.safety.cage)throw Error('Safety equipment changed. Recheck at the track.');
  p.admission.safety={...p.admission.safety,flag:player.admission.inspectedSafety?.flag??null};
 }
 const hardware=p.spec.engine.adders;
 const button=buttonSetup(hardware?.turbo,hardware?.nitrous,player.service?.raceButton);
 let scrambling=false;
 const pSafety=p.admission.safety,participants=[p];
 if(npc){
  const entrant=venue==='maccas'&&npc.build?(rival??raceSetup(npc,()=>randomUnit%1,rating(npc.id,ratings))):rival??localRival(npc,venue,()=>randomUnit%1,rating(npc.id,ratings),ratings);
  if(venue==='maccas'&&npc.build){
   if(!rival&&!eligible(npc,rating(npc.id,ratings),ratings))throw Error("Opponent needs a different build.");
   // Keep the booked build. Only reaction, false starts and legitimate wear vary.
   const actual={...entrant.build,conditions:npc.build.conditions};
   if(JSON.stringify(actual)!==JSON.stringify(npc.build))throw Error('Macca’s opponent changed.');
  }
  const build=entrant?.build;
  const n=buildOfflineStarter({modelId:build?.modelId??npc.modelId??npc.id,transmission:build?.transmission??'automatic',plate:npc.plate,laneId:otherLane,mode,seed:2,track,
   engineId:build?.engineId,controllers:build?.controllers,work:build?.work,upgrades:build?.upgrades,conditions:build?.conditions,service:build?.service});
  if(player.service?.systems)n.initial.service.systems={weather:player.service.systems.weather,now:player.service.systems.now};
  n.admission.driverName=npc.name;
  if(entrant)n.rival=entrant;
  participants.push(n);
 }
 const appearances={[myLane]:visibleBuild(player.modelId,player)};
 const strengths={[myLane]:stageStrength(player),[otherLane]:stageStrength(participants[1]?.rival?.build)};
 if(npc)appearances[otherLane]=visibleBuild(participants[1].spec.build.vehicleId,participants[1].rival.build);
 const timing=defineDragTiming(track,{treeType:'sportsman',stageBeamHeightM:.05,approachGapM:.30,stageHoldS:2+randomUnit,splitFeet:[60,330],speedTrapFeet:66,allowDeepStage:true,allowPreTreeRestage:true,reactionOffsetS:.5,initialMovementTimeoutS:10});
 let meeting=initialDragMeeting(timing,{mode,participants}),phase='racing',paused=false,reason=null;
 // An owned practice car uses full wear physics. Guest timing and
 // eligibility remain solo and reward-free. Training uses a loan car.
 const owned=!!player.conditions&&!licenceTraining;
 if(owned)meeting.lanes[myLane].car.mode='driver';
 const completion={pairedFinish:mode==='driver'&&npc!==null};
 const brakePressure=Object.fromEntries(Object.keys(meeting.lanes).map(id=>[id,0]));
 const engineLoad={};
 // Touch reverse handles both pedals. Preserve direct manual shifts for other inputs.
 // Forward and automatic direction changes still use assisted braking.
 const manual=player.transmission==='manual';
 let pending=null,lastUp=false,lastDown=false,launchClutch=false;
 let grindCount=0,clutchRequest=null,heldLever=false,clutchHintUntil=0;
 function playerPedals(input){
  if(!manual)return input;
  if(input.selectForward&&input.upshift)input={...input,upshift:false};
  const t=meeting.timing.lanes[myLane],p=meeting.lanes[myLane].car.powertrain;
  // Only one ratio per physical press. Give the clutch trigger 160 ms
  // to reach the disengagement point after a quick lever tap.
  const lever=input.upshift||input.downshift;
  const invalid=input.upshift&&input.downshift||input.selectReverse||input.selectForward||input.selectNeutral;
  if(invalid||p.targetGear!==null||p.gear<1)clutchRequest=null;
  else{
   // Repeated taps must not continually postpone the previous missed
   // shift. Count new edges even when releases fell between worker steps.
   const taps=lever?Math.max(input.shiftPresses,Number(!heldLever)):0;
   let rejected=0;
   if(clutchRequest&&(meeting.clockS>clutchRequest.expires||taps)){
    rejected++;clutchRequest=null;
   }
   if(taps&&(!input.upshift||p.gear<meeting.lanes[myLane].spec.powertrain.transmission.ratios.length)){
    if(input.clutchPedal<.8)rejected+=taps-1;
    clutchRequest={up:input.upshift,expires:meeting.clockS+.16};
   }
   if(rejected){
    clutchHintUntil=meeting.clockS+.85;
    if(p.engine.running)grindCount+=rejected;
   }
  }
  if(input.clutchPedal>=.8)clutchHintUntil=0;
  if(p.gear===0&&heldLever&&lever)input={...input,upshift:false,downshift:false};
  heldLever=lever;
  if(p.gear>0&&!invalid){
   const ready=clutchRequest&&input.clutchPedal>=.8&&meeting.clockS<=clutchRequest.expires;
   input={...input,upshift:!!ready&&clutchRequest.up,downshift:!!ready&&!clutchRequest.up};
   if(ready){clutchRequest=null;clutchHintUntil=0}
  }
  // A short pedal tap may end before the synchroniser is finished.
  // Keep the driveline unloaded through that shift only.
  if(p.targetGear!==null&&p.targetGear>=0&&p.gear>0)input={...input,clutchPedal:1};
  if(t.departedAtS!==null||t.fouls.length||t.stagingInactive||p.gear>1)return input;
  if(!t.staged||p.gear!==1)launchClutch=false;
  if(t.staged&&p.gear===1&&input.clutchPedal>=.8)launchClutch=true;
  // Preload behind the stage beam without slipping the clutch. A deliberate
  // clutch press hands the pedal back to the driver, including early starts.
  if(t.staged&&p.gear===1&&!launchClutch)return {...input,clutchPedal:1};
  if(!launchClutch&&!input.selectForward&&!input.selectReverse){
   if(input.handbrake||input.footBrake>.08)return {...input,clutchPedal:1};
   if(p.gear!==0)return {...input,creep:true};
  }
  return input;
 }
 function stageDirection(input){
  const t=meeting.timing.lanes[myLane],car=meeting.lanes[myLane].car,p=car.powertrain;
  const up=input.upshift&&!lastUp,down=input.downshift&&!lastDown;
  lastUp=input.upshift;lastDown=input.downshift;
  if(manual&&(input.upshift||input.downshift)){
   const conflict=input.upshift&&input.downshift;
   input={...input,upshift:!conflict&&up,downshift:!conflict&&down};
   if(conflict){pending=null;return {...input,selectReverse:false,selectForward:false}}
  }
  const range=p.targetGear??p.gear;
  const rangeOpen=meeting.timing.armedAtS===null;
  // An exit from reverse must survive a quick tap during engagement,
  // a moving car, or the last bit of throttle travel on a trigger.
  const open=(rangeOpen||range<=0)&&t.departedAtS===null&&!t.fouls.length&&!t.stagingInactive;
  const cancel=()=>{
   pending=null;
   return {...input,selectReverse:false,selectForward:false,selectNeutral:!manual&&input.selectNeutral};
  };
  if(!open||Number(input.selectReverse)+Number(input.selectForward)+Number(input.selectNeutral)>1)return cancel();
  let key=input.selectNeutral?'selectNeutral':input.selectReverse?'selectReverse':input.selectForward?'selectForward':null;
  if(manual&&!key){
   if(down&&range===0&&rangeOpen)key='selectReverse';
   else if(down&&range===-1)key='selectNeutral';
   else if(up&&(range<=0||pending?.key==='selectReverse'))key='selectForward';
   else if(up||down)pending=null;
  }
  if(!manual&&(input.upshift||input.downshift))return cancel();
  if(key==='selectReverse'&&(!rangeOpen||!manual&&!input.assistReverse&&input.throttle>.05))return cancel();
  if(manual&&key==='selectNeutral'&&range>1)return cancel();
  if(key&&key!==pending?.key)pending={key,until:meeting.clockS+4};
  if(key==='selectReverse'&&input.assistReverse)pending.assist=true;
  if(!pending)return input;
  const reverse=pending.key==='selectReverse',neutral=pending.key==='selectNeutral';
  if(reverse&&!rangeOpen)return cancel();
  const selected=reverse?p.gear===-1:neutral?p.gear===0:p.gear>0;
  // Never release the staging brake back into reverse while waiting for a lift.
  if(pending.waitingLift)pending.until=meeting.clockS+4;
  if((selected&&p.targetGear===null)||meeting.clockS>=pending.until)return cancel();
  pending.waitingLift=!neutral&&(!reverse||pending.assist===true)&&input.throttle>.05;
  const motion=car.launch.planar;
  pending.braking=!!pending.assist&&Math.hypot(motion.forwardSpeedMps,motion.lateralVelocityMps)>=.15;
  const retry=!pending.braking&&!pending.waitingLift&&p.targetGear===null&&!p.heldShift[pending.key];
  const assisted={...input,creep:false,clutchPedal:1,upshift:false,downshift:false,
   selectReverse:retry&&reverse,selectForward:retry&&!reverse&&!neutral,selectNeutral:retry&&neutral};
  if(neutral||manual&&reverse&&!pending.assist)return assisted;
  return {...assisted,throttle:0,footBrake:1,digitalBrake:true};
 }
 function view(){
  const result=dragMeetingResult(meeting,completion),lanes=Object.entries(meeting.lanes).map(([id,l])=>{
   const t=meetingLaneView(meeting,id),car=l.car,p=car.launch.planar,v=car.launch.vertical;
   const cos=Math.cos(p.yawRad),sin=Math.sin(p.yawRad);
   const wheelContacts=Object.fromEntries(Object.entries(l.spec.launch.chassis.corners).map(([k,c])=>{
    const tyre=car.lastTelemetry?.tyres[k],sus=l.spec.launch.suspension.corners[k],def=l.spec.tyreDefinitions[k];
    const liftM=car.launch.loadN[k]<=1?Math.max(0,v.wheels[k].hubM-sus.staticNormalN/sus.verticalTyreRateNPerM):0;
    return [k,{distanceM:p.distanceM+c.xM*cos-c.yM*sin,lateralM:p.lateralM+c.xM*sin+c.yM*cos,liftM,
     staticN:sus.staticNormalN,deflectionM:Math.max(0,car.launch.loadN[k])/sus.verticalTyreRateNPerM,twist:car.launch.wheel[k].carcassTwistRad,treadPattern:def.tyreSpec.treadPattern??'street',slipSpeedMps:tyre?.slipSpeedMps??0,slipAngleRad:tyre?.slipAngleRad??0,
     slipping:tyre?.pastPeak===true&&Math.abs(tyre.slipSpeedMps)>.35&&car.launch.loadN[k]>10,loadN:car.launch.loadN[k]}];
   }));
   const adders=l.spec.engine.adders;
   const nitrous=adders?.nitrous,triggerWork=id===myLane?player.work:l.rival?.build?.work;
   const trigger=nitrous?.modular?[triggerWork.button&&'Hold Shift / RB',triggerWork.wot&&'WOT',triggerWork.timer&&((triggerWork.delay?.[0]??0)/100).toFixed(2)+' s'].filter(Boolean).join(' + '):'Hold Shift / RB';
   const shaking=meeting.timing.lanes[id].departedAtS===null&&car.powertrain.engine.running&&Math.abs(p.forwardSpeedMps)<1;
   const shake=shaking?strengths[id]*(.92*Math.sin(48*meeting.clockS)+.43*Math.sin(73*meeting.clockS))*(.75+Math.min(.6,car.powertrain.engine.omega/600)):0;
   return {damage:{events:car.systems?.events??[],corner:faultCorner(car),guards:installedGuards(car.systems),
     flat:Object.keys(car.tyreStates).filter(k=>car.tyreStates[k].failed||car.tyreStates[k].condition===0),
     discs:Object.fromEntries(Object.entries(car.launch.brakes??{}).map(([k,d])=>[k,d.temperatureC])),
     auto:l.spec.hardware?.auto,shaft:l.spec.hardware?.shaft,blower:l.spec.hardware?.blower},
    buttonMode:id===myLane?button.mode:null,scrambling:id===myLane&&scrambling,fuel:l.spec.engine.fuelSystem,secondaryOpen:l.spec.engine.secondaryOpen,grindCount:id===myLane?grindCount:0,shiftHint:id===myLane&&manual&&clutchHintUntil>meeting.clockS,engineId:id===myLane?player.engineId:l.rival?.build?.engineId,throttle:engineLoad[id]??0,turbo:!!adders?.turbo,needsClutch:manual&&myLane===id&&meeting.timing.lanes[id].staged&&!launchClutch&&meeting.timing.lanes[id].departedAtS===null,bar:car.bar,appearance:appearances[id],shake,trigger,hasBoost:!!(adders?.turbo||adders?.supercharger),hasNitrous:!!adders?.nitrous,
    supercharger:!!adders?.supercharger&&adders.supercharger.health!==0,centrifugal:!!adders?.supercharger?.centrifugal,
    ...stressReading(car.powertrain,l.spec.powertrain.transmission,systemStress(car.systems,car.stressState)),
    brakePedal:brakePressure[id],coolantC:car.systems?.water??car.environment?.coolantC,gauges:car.systems?.gauges,fuelLitres:car.systems?.litres,
    boostPsi:car.powertrain.boostPsi??0,nitrousRemaining:car.powertrain.nitrousRemaining??0,
    nitrousActive:!!car.powertrain.nitrousActive,
    hardReverseWear:car.powertrain.hardReverseWear??0,gearboxWear:car.powertrain.gearbox.wear,brakingForReverse:id===myLane&&!!pending?.braking,waitingLift:id===myLane&&!!pending?.waitingLift,pendingRange:id===myLane?pending?.key??null:null,canToggleDirection:(meeting.timing.armedAtS===null||car.powertrain.gear===-1)&&meeting.timing.lanes[id].departedAtS===null&&!t.slip.fouls.length,cutRpm:l.spec.engine.limiter?.cutRpm,swapped:id===myLane?!!player.engineId&&player.engineId!=="stock":l.rival?.build?.engineId!=='stock',laneId:id,driverName:meeting.timing.lanes[id].driverName,plate:l.spec.plate,modelId:l.spec.build.vehicleId,paint:id===myLane?player.paint:npc?.paint,tint:id===myLane?player.tint:0,
    distanceM:p.distanceM,lateralM:p.lateralM,yawRad:p.yawRad,pitchRad:v.pitchRad,rollRad:v.rollRad,heaveM:v.heaveM,
    atStage:meeting.timing.lanes[id].staged&&meeting.timing.lanes[id].departedAtS===null&&!t.slip.fouls.length,
    twoStepRpm:l.spec.engine.pro?.twoStep??3500,aftermarketAuto:!!l.spec.powertrain.transmission.transbrakeFitted,transbrakeActive:car.powertrain.transbrakeActive,launchLimit:car.powertrain.launchLimit,slippingClutch:car.powertrain.slipTimer!=null,
    speedMps:p.forwardSpeedMps,rpm:omegaToRpm(car.powertrain.engine.omega),gear:car.powertrain.gear,targetGear:car.powertrain.targetGear,engineRunning:car.powertrain.engine.running,clutch:car.powertrain.coupler,
    phase:car.phase,shutdownHold:l.shutdownHold,stationaryS:l.stationaryS,tree:t.tree,geometry:t.geometry,stageM:t.stageM,preStageM:t.preStageM,stagingPopup:t.stagingPopup,
    finishOverlay:t.finishOverlay,slip:t.slip,winLight:t.winLight,qte:id===myLane?car.stability.cue:null,
    reaction:id===myLane?car.stability.lastReaction:null,
    cage:id===myLane?pSafety.cage:l.safety.cage,canopies:Object.values(car.launch.parachutes?.canopies??{}).map(c=>({phase:c.phase,airTravelM:c.airTravelM})),
    wheelContacts,tractionLoss:Object.values(wheelContacts).some(w=>w.slipping),
    wheelAngularSpeed:Object.fromEntries(Object.entries(car.launch.wheel).map(([k,w])=>[k,w.rimOmega])),
    wheelRotation:Object.fromEntries(Object.entries(car.launch.wheel).map(([k,w])=>[k,w.rimRotationRad]))};
  });
  const own=lanes.find(l=>l.laneId===myLane),other=lanes.find(l=>l.laneId!==myLane);
  const followLaneId=(own.phase==='stopped'||own.phase==='impact'||own.stationaryS>=.3&&result.decided)&&other&&other.phase==='running'?other.laneId:myLane;
  return {events:phase==='racing'?undefined:Object.fromEntries(Object.entries(meeting.lanes).map(([id,l])=>[id,l.car.stability.streetCredEvents])),underway:meeting.timing.lanes[myLane].departedAtS!==null,condition:owned?passCondition(meeting.lanes[myLane]):null,phase,paused,reason,myLane,clockS:meeting.clockS,mode,licenceTraining:licenceTraining===true,notice:OFFLINE_CALIBRATION_NOTICE,track,lanes,followLaneId,result:{...result,driverOutcomes:Object.fromEntries(Object.entries(result.driverOutcomes).map(([id,outcome])=>[id,outcome?{...outcome,rewardsCandidate:false,revokeMultiplayer:false}:null])),rewardsAllowed:false,rewardCandidate:false},offline:true};
 }
 function advance(controls,elapsedS){
  if(phase!=='racing'||paused)return view();
  if(!Number.isFinite(elapsedS)||elapsedS<0||elapsedS>.25)throw new RangeError('Invalid race frame elapsed');
  const raw={[myLane]:stageDirection(playerPedals(normalizeLocalControls(controls))),...(npc?{[otherLane]:normalizeLocalControls(npcControls(meeting,otherLane,meeting.lanes[otherLane].rival.reaction))}:{})};
  if(pSafety.parachutes)raw[myLane].autoArmed=true;
  const inputs=Object.fromEntries(Object.entries(raw).map(([id,input])=>{
   const applied=progressiveLocalBrake(meeting.lanes[id],input,brakePressure[id],elapsedS);
   const lane=meeting.lanes[id];
   if(id===myLane&&button.mode==='boost'){
    const timer=meeting.timing.lanes[id];
    scrambling=applied.controls.nitrous&&timer.departedAtS!==null&&!timer.finish&&!timer.retired;
    applied.controls.scramblePsi=scrambling?button.psi:0;
    applied.controls.nitrous=false;
   }
   if(lane.spec.engine.adders?.nitrous?.modular){
    const launch=meeting.timing.lanes[id].departedAtS;
    const work=id===myLane?player.work:lane.rival?.build.work;
    applied.controls.nitrous=sprayRequest(work??{},applied.controls,launch==null?null:meeting.clockS-launch);
   }
   engineLoad[id]=applied.controls.throttle;brakePressure[id]=applied.pressure;return [id,applied.controls];
  }));
  meeting=advanceDragMeeting(meeting,inputs,elapsedS,completion);
  const status=dragMeetingResult(meeting,completion);
  if(status.finalSlipReady){phase='results';reason=status.cancelled?'Staging cancelled':null;}
  // A first-impact state is not a physical stop. Never award a result or
  // claim a completed pass based on one; allow the local race to exit.
  if(Object.values(meeting.lanes).some(l=>l.car.phase==='impact')){phase='aborted';reason='Crash — recovery required. Return to pits.';}
  if(meeting.clockS>=(licenceTraining?180:90)&&phase==='racing'){phase='aborted';reason='Run timed out — DNF.';}
  return view();
 }
 return {view,advance,pause(value){pending=clutchRequest=null;heldLever=false;clutchHintUntil=0;lastDown=lastUp=false;paused=value===true&&phase==='racing';return view();},abort(){if(phase==='racing'){phase='aborted';reason='Run abandoned — no result.';}return view();}};
}
