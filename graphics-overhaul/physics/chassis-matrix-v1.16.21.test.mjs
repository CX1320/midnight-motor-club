import assert from 'node:assert/strict';
import {buildOfflineStarter,offlineTiming,OFFLINE_TRACK} from './offline-starter-build-v1.16.20.mjs';
import {cashCandidates} from './npc-builds-v1.16.20.mjs';
import {modelIds,sizeClass} from './showroom-v1.16.3.mjs';
import {initialDragMeeting,advanceDragMeeting,meetingLaneView} from './drag-meeting-v1.16.20.mjs';
import {npcControls} from './offline-race-v1.16.21.mjs';
import {omegaToRpm} from './engine-v1.16.20.mjs';
import {Worker,isMainThread,workerData} from 'node:worker_threads';
if(isMainThread){
 await Promise.all([0,1,2,3,4].map(frame=>new Promise((ok,fail)=>{
  const w=new Worker(new URL(import.meta.url),{workerData:frame});
  w.on('error',fail);w.on('exit',code=>code?fail(Error(String(code))):ok());
 })));
}else{
 const pool=cashCandidates(),frame=workerData;
 for(const modelId of modelIds){
 const donor=pool.find(p=>p.engineId==='hemi'&&p.modelId===modelId&&p.controllers?.proShift===8400&&p.upgrades.some(x=>x.catalogId==='pro16_rookline_588_block'));
 const front=!donor;
 const build=structuredClone(donor??{modelId,engineId:'stock',transmission:'automatic',work:{},controllers:{twoStep:3000},upgrades:['mm11_overpass_03_tempest','mm10_vanta_03_auto','mm10_vanta_03_converter','cs161-03-hoo-320-140-15'].map(catalogId=>({catalogId,condition:100}))});
 const w=build.work;delete w.frame;if(frame)w.frame=frame;
 w.tubs=1;w.cage=3;w.chutes=2;w.bars=1;
 if(!front){
  build.upgrades.find(p=>p.catalogId.startsWith('cs161-')).catalogId='cs161-'+sizeClass(modelId)+'-hoo-320-140-15';
  Object.assign(build.controllers,{launchBoost:24,boostRamp:55});
 }
 const entry=buildOfflineStarter({...build,service:{...build.service,systems:{}},plate:'TST-101',laneId:'left',mode:'driver',track:OFFLINE_TRACK});
 entry.admission.driverName='Test';
 let m=initialDragMeeting(offlineTiming(.4,OFFLINE_TRACK),{mode:'driver',participants:[entry]});
 let chassis=0,hp=0,spin=0,drift=0,torque=0,diagonal=0,load=0,peakG=0;
 for(let i=0;i<550;i++){
  const t=m.timing.lanes.left,old=m.lanes.left.car;
  let pedals=npcControls(m,'left',0);
  if(t.staged&&!t.finish&&t.departedAtS===null)pedals={...pedals,transbrake:!meetingLaneView(m,'left').tree.green,handbrake:0,footBrake:0,throttle:1};
  if(t.departedAtS!=null&&!t.finish)pedals.throttle=1;
  m=advanceDragMeeting(m,{left:pedals},.05);
  const a=m.lanes.left.car,b=a.lastTelemetry;
  chassis=Math.max(chassis,a.stressState?.levels.chassis??0);if(b){
   hp=Math.max(hp,b.rpm*b.engineTorqueNm*Math.PI/30/745.7);
   torque=Math.max(torque,Math.abs(b.carrierTorqueNm));
   const q=a.launch.loadN,weight=entry.spec.launch.chassis.massKg*9.81;
   diagonal=Math.max(diagonal,Math.abs(q.frontLeft+q.rearRight-q.frontRight-q.rearLeft)/weight);
   load=Math.max(load,...Object.values(q).map(v=>v/weight));
   if(t.departedAtS!==null){
    peakG=Math.max(peakG,Math.abs(a.launch.planar.forwardSpeedMps-old.launch.planar.forwardSpeedMps)/.4905);
    drift=Math.max(drift,Math.abs(a.launch.planar.lateralM-entry.spec.lane.centerM));
    if(Object.values(b.tyres).some(t=>t.wheelspin&&t.slipSpeedMps>1))spin+=.05;
   }
  }
  const slip=meetingLaneView(m,'left').slip;
  if(slip.finished||slip.fouls.length||i===549){
   assert(a.systems&&Object.values(a.systems.levels).every(Number.isFinite));assert([hp,spin,drift,load,diagonal,torque,peakG].every(Number.isFinite));
   console.log(JSON.stringify({modelId,frame,chassis,failure:a.stressState?.failed,hp,spin,drift,torque,load,diagonal,peakG,et:slip.etS,fouls:slip.fouls}));
   break;
  }
 }
 }
}
