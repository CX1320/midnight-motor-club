import assert from 'node:assert/strict';
import {buildOfflineStarter,OFFLINE_TRACK,CASH_DAYS_TRACK} from './offline-starter-build.mjs';
import {initialRaceSimulation,advanceRaceSimulation} from './race-simulation.mjs';
import {neutral} from './offline-race.mjs';
import {CATALOG} from './performance-catalog.mjs';
import {omegaToRpm} from './engine.mjs';
import {tyreRoadForce} from './tyre.mjs';

const models=['01','02','03'],base={plate:'TST-001',laneId:'left',mode:'guest'};
const drySpec=spec=>{const track=spec.launch.shutdownCourse.track;return {...spec,launch:{...spec.launch,shutdownCourse:{...spec.launch.shutdownCourse,track:{...track,segments:track.segments.map(s=>s.zone==='race'?{...s,surfaceId:'dry'}:s)}}}};};
const tyreUpgrade=modelId=>CATALOG.filter(p=>p.family==='tyres'&&p.fitmentModelIds.includes(modelId)).sort((a,b)=>b.physics.grip-a.physics.grip)[0];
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
function report(id,trans,kind,result){console.log(id,trans,kind,JSON.stringify(result));assert.equal(result.phase,'running',kind+' completes three-second launch without collision');assert.ok(result.metres>=0);}
assert.equal(OFFLINE_TRACK.segments[0].surfaceId,'prepped');
assert.equal(CASH_DAYS_TRACK.segments[0].surfaceId,'dry','street tournament does not inherit strip prep');
assert.equal(OFFLINE_TRACK.segments[1].surfaceId,'dry');assert.equal(OFFLINE_TRACK.segments[2].surfaceId,'sand');
let count=0;
for(const modelId of models){
 for(const transmission of ['automatic','manual']){
  const p=build(modelId,transmission),scenarios=transmission==='automatic'?['idle-wot','brake-stall','rolling-wot','roll-in','lift-reapply']:['idle-wot','drop-2000','drop-3500','drop-5000','limiter-drop','progressive-clutch','rolling-wot','lift-reapply'];
  for(const kind of scenarios){
   const result=launch(p.spec,p.initial,kind);report(modelId,transmission,kind,result);count++;
   if(kind==='brake-stall'||kind==='limiter-drop'){
    const prior=launch(drySpec(p.spec),p.initial,kind);report(modelId,transmission,kind+' ordinary dry comparison',prior);count++;
    assert.ok(result.metres>=prior.metres-.05,'prepared surface improves launch distance');
    assert.ok(result.spinS<=prior.spinS+.05,'prepared surface reduces driven-wheel spin');
   }
  }
  // Compare a fresh drag tyre and a worn stock tyre on hard launch.
  const hard=transmission==='automatic'?'brake-stall':'limiter-drop',drag=build(modelId,transmission,{upgrades:[{catalogId:tyreUpgrade(modelId).id,condition:100}]}),worn=build(modelId,transmission,{tyreCondition:45});
  for(const [kind,p] of [['drag-radial',drag],['worn-stock',worn]]){const result=launch(p.spec,p.initial,hard);report(modelId,transmission,kind+' '+hard,result);count++;}
  const condition={condition:1,treadTempC:20,carcassTempC:20},stockTyre=p.spec.tyreDefinitions.frontLeft.tyreSpec,dragTyre=drag.spec.tyreDefinitions.frontLeft.tyreSpec;
  const contact={normalLoadN:3000,vehicleSpeedMps:10,gaugePressurePa:200000,wheelOmega:10/stockTyre.surfaces.dry.intact.rollingRadiusM*1.13};
  const dry=tyreRoadForce(stockTyre,condition,{...contact,surfaceId:'dry'}),prep=tyreRoadForce(stockTyre,condition,{...contact,surfaceId:'prepped'}),dragPrep=tyreRoadForce(dragTyre,condition,{...contact,surfaceId:'prepped'});
  assert.ok(prep.peakForceN>dry.peakForceN&&dragPrep.peakForceN>prep.peakForceN);
  assert.ok(tyreRoadForce(stockTyre,{...condition,condition:.45},{...contact,surfaceId:'prepped'}).peakForceN<prep.peakForceN);
 }
}
console.log('Launch matrix completed:',count,'physical three-second runs, all starter models/transmissions, tyre wear and prepared versus ordinary road.');
