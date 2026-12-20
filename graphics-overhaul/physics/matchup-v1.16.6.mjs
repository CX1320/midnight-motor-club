import {buildOfflineStarter,MACCAS_TRACK} from './offline-starter-build-v1.16.6.mjs';
import {engineDragNm,interpolateTorque} from './engine.mjs';
import {initialAdders,powerAdderStep} from './power-adder-model-v1.16.3.mjs';
import {sprayRequest} from './cs-hardware-v1.16.3.mjs';

// A quick, read-only dry-road estimate for both cars using the same driver.
// Sample tractive force through the installed ratios. No reaction time,
// random incident, account write, recorded ET or wear on the player's car.
export function sprint(build){
 const {spec,initial}=buildOfflineStarter({...build,plate:build.plate??'TST-001',laneId:'left',track:MACCAS_TRACK,mode:'guest'});
 const {engine,powertrain,launch:{chassis}}=spec,t=powertrain.transmission;
 const tyre=spec.tyreDefinitions[powertrain.axle+'Left'].tyreSpec.surfaces.dry.intact;
 const grip=Math.max(...tyre.driveMu.map(p=>p[1]));
 const {frontLeft:f,rearLeft:r}=chassis.corners;
 const rearShare=f.xM/(f.xM-r.xM);
 const load=powertrain.centreShare!=null?1:powertrain.axle==='rear'?rearShare+.11:1-rearShare-.075;
 const health=initial.componentConditions;
 const limit=9.81*load*grip*(.60+.4*Math.min(1,health.tyres*2));
 const mass=chassis.massKg,eff=t.gearboxEfficiency*t.finalDriveEfficiency;
 const automatic=t.type==='automatic',dt=.1;
 const launchRPM=automatic?Math.sqrt(Math.max(...engine.torqueCurve.map(p=>p[1]))*.7/t.converter.driveMap[0].capacity):engine.designRpm*.45;
 const shift=engine.designRpm*.92;
 let adders=initialAdders(engine),gear=0,v=0,distance=0,coast=0;
 for(let elapsed=0;elapsed<60;elapsed+=dt){
  const ratio=t.ratios[gear]*t.finalDrive,shaft=v*ratio/tyre.rollingRadiusM*30/Math.PI;
  if(shaft>shift&&gear+1<t.ratios.length){gear++;coast=automatic?t.shiftTimeS*.45:Math.max(.18,t.shiftTimeS)}
  const rpm=Math.min(engine.designRpm,Math.max(shaft,gear?engine.idleRpm:launchRPM));
  let torque=interpolateTorque(engine.torqueCurve,rpm);
  if(engine.adders){
   const fire=sprayRequest(build.work??{},{nitrous:true,throttle:1},elapsed);
   const step=powerAdderStep(engine,adders,{rpm,throttle:1,loaded:true,fire,env:{}},dt);
   adders=step.state;
   torque+=(torque+engineDragNm(engine,rpm))*(step.airChargeFactor-1);
  }
  const multiplier=automatic&&shaft<launchRPM?1+(t.converter.driveMap[0].tr-1)*(1-shaft/launchRPM):1;
  const force=coast>0||shaft>engine.designRpm?0:torque*ratio*eff*multiplier/tyre.rollingRadiusM;
  const a=Math.min(limit,force/mass)-.14-.4*v*v/mass;
  coast-=dt;
  const next=Math.max(0,v+dt*a);
  distance+=(v+next)*dt/2;v=next;
  if(distance>=402.336)return elapsed+dt-(distance-402.336)/v;
 }
 return Infinity;
}
export function difficulty(playerTime,rivalTime){
 if(!(playerTime>0&&rivalTime>0))return 'Unrated';
 if(playerTime===rivalTime)return 'Close';
 const ratio=playerTime/rivalTime;
 return ratio>=1.20?'Impossible':ratio>1.05?'Hard':ratio<.95?'Easy':'Close';
}
