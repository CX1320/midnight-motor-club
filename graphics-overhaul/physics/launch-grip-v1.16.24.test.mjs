import assert from 'node:assert/strict';
import {buildOfflineStarter,OFFLINE_TRACK,CASH_DAYS_TRACK,MACCAS_TRACK} from './offline-starter-build-v1.16.23.mjs';
import {launchGrip,initialRaceSimulation,advanceRaceSimulation} from './race-simulation-v1.16.23.mjs';
import {neutral} from './offline-race-v1.16.24.mjs';
import {omegaToRpm} from './engine-v1.16.20.mjs';


const base={plate:'TST-001',laneId:'left',mode:'guest'};
const drySpec=spec=>{const track=spec.launch.shutdownCourse.track;return {...spec,launch:{...spec.launch,shutdownCourse:{...spec.launch.shutdownCourse,track:{...track,segments:track.segments.map(s=>s.zone==='race'?{...s,surfaceId:'dry'}:s)}}}};};
const build=(modelId,transmission,opts={})=>buildOfflineStarter({...base,modelId,transmission,...opts});
function launch(spec,initial,scenario){
 const manual=spec.powertrain.transmission.type==='manual',rolling=scenario==='rolling-wot';
 const speed=rolling?5:0,rev=scenario.startsWith('drop-')?Number(scenario.slice(5)):scenario==='progressive-clutch'||scenario==='lift-reapply'&&manual?3500:rolling?1800:null;
 let s=initialRaceSimulation(spec,{...initial,gear:1,...(rev?{engineRpm:rev}:{}),pose:{distanceM:0,forwardSpeedMps:speed,wheelOmega:Object.fromEntries(Object.entries(spec.tyreDefinitions).map(([k,t])=>[k,speed/(t.referenceUnloadedRadiusM*.97)]))}});
 const step=(input,t=.05)=>s=advanceRaceSimulation(spec,s,{...neutral(),...input},t);
 if(scenario==='brake-stall'||scenario==='limiter-drop'){
  for(let n=0;n<(manual?16:10);n++)step({throttle:1,clutchPedal:manual?1:0,footBrake:1});
 }
 const start=s.launch.planar.distanceM,launchRpm=omegaToRpm(s.powertrain.engine.omega);
 let wheelspinS=0,heavySpinS=0,maxSlipMps=0,maxDrift=0,lifted=0;
 for(let n=0;n<60&&s.phase==='running';n++){
  const throttle=scenario==='roll-in'&&n<10?.35:scenario==='lift-reapply'&&n>=12&&n<20?0:1;
  const clutchPedal=scenario==='progressive-clutch'?Math.max(0,1-n*.10):0;
  step({throttle,footBrake:0,clutchPedal});
  const tyres=Object.entries(s.lastTelemetry.tyres).filter(([k])=>spec.launch.wheels[k].driven).map(([,v])=>v);
  const slip=Math.max(0,...tyres.map(t=>t.wheelspin?t.slipSpeedMps:0));
  if(slip>.35)wheelspinS+=.05;if(slip>1)heavySpinS+=.05;
  maxSlipMps=Math.max(maxSlipMps,slip);maxDrift=Math.max(maxDrift,Math.abs(s.launch.planar.lateralM-spec.lane.centerM));
  if(s.launch.loadN.frontLeft<=1||s.launch.loadN.frontRight<=1)lifted+=.05;
  assert.ok(Number.isFinite(s.launch.planar.forwardSpeedMps)&&Number.isFinite(s.launch.planar.distanceM));
 }
 return {rpm:Math.round(launchRpm),mph:+(s.launch.planar.forwardSpeedMps*2.23694).toFixed(2),metres:+(s.launch.planar.distanceM-start).toFixed(2),spinS:+wheelspinS.toFixed(2),heavySpinS:+heavySpinS.toFixed(2),peakSlip:+maxSlipMps.toFixed(2),drift:+maxDrift.toFixed(4),liftedS:+lifted.toFixed(2),phase:s.phase,engineRunning:s.powertrain.engine.running};
}
for(const modelId of ['01','03','10','02']){
 for(const [trans,kind] of [['automatic','idle-wot'],['automatic','brake-stall'],['manual','drop-3500']]){
  const p=build(modelId,trans);
  for(const [name,s] of [['strip',p.spec],['street',drySpec(p.spec)]]){
   const r=launch(s,p.initial,kind);
   console.log(modelId,kind,name,r.spinS,r.heavySpinS,r.peakSlip,r.metres);
   assert.equal(r.phase,'running');
   if(kind==='brake-stall'&&name==='strip'&&modelId==='01')assert(r.spinS<.85);
   if(kind==='brake-stall'&&name==='street'&&modelId==='03')assert(r.spinS<2.95);
   if(kind==='idle-wot'&&name==='strip'&&modelId==='10')assert(r.spinS>0&&r.spinS<2.85);
  }
 }
}

for(const modelId of ['01','03']){
 const curves=[];
 for(const setup of [{},{upgrades:[{catalogId:'mm10_vanta_'+modelId+'_tyres',condition:100}]}]){
  const {spec,initial}=build(modelId,'automatic',setup);
  const k=modelId==='01'?'rearLeft':'frontLeft';
  const base=spec.tyreDefinitions[k].tyreSpec;
  const grip=launchGrip(base,0);
  assert.equal(launchGrip(base,20),base);assert.equal(launchGrip(base,-1),base);
  assert.equal(grip.surfaces.sand,base.surfaces.sand);
  for(const id of ['dry','prepped']){
   const a=base.surfaces[id],b=grip.surfaces[id];
   assert.equal(a.failed,b.failed);assert.equal(a.exposed,b.exposed);
   assert.equal(a.intact.brakeMu,b.intact.brakeMu);assert.equal(a.intact.lateralMu,b.intact.lateralMu);
  }
  curves.push(Math.max(...grip.surfaces.prepped.intact.driveMu.map(p=>p[1])));
  const result=launch(spec,initial,'brake-stall');
  assert.equal(result.phase,'running');
 }
 assert(curves[1]>curves[0]);
}
for(const transmission of ['automatic','manual']){
 for(const compound of ['mt-260-95-15','mt-300-135-15','hoo-260-90-15','hoo-320-140-15']){
 const upgrades=['block','crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','headGasket'].map(slot=>({catalogId:'mm12_raceworks_hemi_'+slot,condition:100}));
 upgrades.push({catalogId:'cs161-01-'+compound,condition:100});
 const {spec,initial}=build('01',transmission,{engineId:'hemi',upgrades,work:{tubs:1}});
 for(const [name,s] of [['prep',spec],['dry',drySpec(spec)]]){
 const r=launch(s,initial,transmission==='automatic'?'brake-stall':'drop-3500');
 console.log(transmission,compound,name,r.spinS,r.peakSlip,r.metres,r.phase);
 assert.equal(r.phase,'running');assert(r.engineRunning);
 if(name==='prep'){assert(r.metres>40);assert(r.spinS<2.25)}
 }
 }
}
assert.equal(OFFLINE_TRACK.segments[0].surfaceId,'prepped');
assert.equal(OFFLINE_TRACK.segments[1].surfaceId,'dry');
for(const venue of [CASH_DAYS_TRACK,MACCAS_TRACK])assert.equal(venue.segments[0].surfaceId,'dry');
