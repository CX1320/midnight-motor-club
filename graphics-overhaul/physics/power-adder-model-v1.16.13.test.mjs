import assert from 'node:assert/strict';
import {buildOfflineStarter} from './offline-starter-build-v1.16.7.mjs';
import {initialRaceSimulation,advanceRaceSimulation,advanceRaceSimulationStep} from './race-simulation-v1.16.13.mjs';
import {powerAdderStep,initialAdders,dynoAdderInputs} from './power-adder-model-v1.16.10.mjs';
import {initialEngine,stepEngine,interpolateTorque,rpmToOmega} from './engine-v1.16.10.mjs';
import {passCondition} from './pass-condition-v1.16.0.mjs';
import {range} from './workshop-catalog-v1.16.3.mjs';
const turbo={psi:10,lagS:.30,spoolRpm:3300,flowHp:360,efficiency:.75,health:1};
const supercharger={...turbo,spoolRpm:1200,lagS:.055};
const nitrous={shotHp:100,bottleLb:10,remaining:.5,health:1};
const env={oilFilm:1,oilC:95,coolantC:95,knock:0,airChargeFactor:1,combustionEfficiency:1,damageEnabled:false};
const build=transmission=>buildOfflineStarter({modelId:'01',plate:'TST-001',laneId:'left',transmission,mode:'driver'});
const base=build('manual').spec.engine;
const full={rpm:4000,loaded:true,fire:true,throttle:1,env};
function step(adders,dt=.1,options={},previous=initialAdders({adders})){
 return powerAdderStep({...base,adders},previous,{...full,...options},dt);
}
function dyno(adders,rpm=4000){
 const engine={...base,adders};
 return stepEngine(engine,initialEngine(engine,{rpm}),
  {...dynoAdderInputs(engine,rpm,env),throttle:1,shaftLoadNm:0},1/240).netTorqueNm;
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' vs '+b);
const centrifugal={...supercharger,centrifugal:true,spoolRpm:8000};
const atHalf=step({supercharger:centrifugal},1,{rpm:4000}).state.boostPsi;
close(atHalf,step({supercharger:centrifugal},1,{rpm:2000}).state.boostPsi*4);
const first=step({turbo});
assert(first.state.boostPsi>0&&first.state.boostPsi<turbo.psi);
assert(first.state.boostPsi>step({turbo},.1,{rpm:2200}).state.boostPsi);
assert(first.state.boostPsi<step({supercharger}).state.boostPsi);
const later=step({turbo},.4,{},first.state);
close(later.state.boostPsi,step({turbo},.5).state.boostPsi);
assert(later.state.boostPsi>step({turbo},.1,{throttle:0},later.state).state.boostPsi);
assert(step({turbo},.1,{loaded:false},later.state).state.boostPsi<later.state.boostPsi);
assert(first.compressorHeatW>0&&first.knock>0);
for(const adders of [{turbo},{supercharger},{nitrous}]){
 const engine={...base,staticCompressionIncrease:2,adders};
 const high=powerAdderStep(engine,initialAdders(engine),full,.1);
 assert(high.knock>step(adders).knock&&high.knock<=1);
 const idle=powerAdderStep(engine,initialAdders(engine),{...full,loaded:false},.1);
 assert.equal(idle.knock,env.knock);
}
assert(dyno({turbo})>dyno({supercharger})&&dyno({supercharger})>dyno());
assert(dyno({supercharger},1800)>dyno({turbo},1800));
assert(dyno({turbo:{...turbo,health:.5}})<dyno({turbo}));
close(dyno({turbo:{...turbo,health:0}}),dyno());
close(dyno({nitrous}),dyno());
const lowCeiling=interpolateTorque(base.torqueCurve,4000)*rpmToOmega(4000)/745.69987158227+5;
close(dyno({turbo:{...turbo,flowHp:lowCeiling}})*rpmToOmega(4000)/745.69987158227,lowCeiling);
const active=step({nitrous});
assert(active.state.nitrousActive);
close(active.state.sprayedLb,.016);
close(active.state.nitrousRemaining,.4984);
const pulse=step({nitrous:{...nitrous,remaining:.0008}});
close(pulse.state.nitrousRemaining,0);
close(pulse.state.sprayedLb,.008);
close(pulse.airChargeFactor-1,(active.airChargeFactor-1)/2);
const empty=step({nitrous},.1,{},pulse.state);
assert(!empty.state.nitrousActive);
close(empty.state.sprayedLb,.008);
close(empty.airChargeFactor,1);
for(const opts of [{loaded:false},{fire:false},{rpm:2900},{rpm:base.limiter.cutRpm},{throttle:.89}]){
 const blocked=step({nitrous},.1,opts);
 assert(!blocked.state.nitrousActive);close(blocked.state.nitrousRemaining,.5);
}
for(const transmission of ['manual','automatic']){
 const {spec,initial}=build(transmission);
 const speed=10,rpm=3800;
 const wheelOmega=Object.fromEntries(Object.entries(spec.tyreDefinitions).map(([key,d])=>[key,speed/(d.referenceUnloadedRadiusM*.97)]));
 const run=(adders,controls={},options={},dt=0,spooled=0)=>{
  const engine={...spec.engine,adders};
  const car={...spec,engine,powertrain:{...spec.powertrain,engine}};
  const state=initialRaceSimulation(car,{...initial,engineConditions:{},gear:1,engineRpm:rpm,pose:{forwardSpeedMps:speed,wheelOmega},...options});
  state.powertrain.boostPsi=state.powertrain.turboPsi=spooled;
  const input={throttle:1,nitrous:true,footBrake:0,clutchPedal:0,handbrake:0,...controls};
  return dt?advanceRaceSimulation(car,state,input,dt):advanceRaceSimulationStep(car,state,input);
 };
 const stock=run(undefined),spray=run({nitrous});
 assert(spray.lastTelemetry.nitrousActive&&spray.powertrain.nitrousActive);
 close(spray.powertrain.sprayedLb,.16*spec.h);
 close(spray.powertrain.nitrousRemaining,.5-.16*spec.h/10);
 close((spray.powertrain.engine.netTorqueNm-stock.powertrain.engine.netTorqueNm)*rpmToOmega(rpm),74569.987158227);
 assert(spray.environment.coolantC>stock.environment.coolantC);
 assert(spray.powertrain.engine.bmepPa>stock.powertrain.engine.bmepPa);
 assert(spray.powertrain.engine.stress.pistons>stock.powertrain.engine.stress.pistons);
 const off=run({nitrous},{nitrous:false});
 assert.deepEqual(off.powertrain.engine,stock.powertrain.engine);
 assert.deepEqual(off.environment,stock.environment);
 const boost=(psi,shotHp=0,options={},controls={})=>run({
  turbo:{...turbo,psi,flowHp:900},nitrous:{...nitrous,shotHp}
 },controls,options,0,psi);
 const low=boost(6),high=boost(15),big=boost(0,200),combined=boost(15,200);
 for(const key of ['pistons','rods','bearings','headGasket']){
  for(const samples of [[stock,low,high,combined],[stock,spray,big,combined]]){
   for(let i=1;i<samples.length;i++){
    const [a,b]=samples.slice(i-1,i+1);
    assert(a.powertrain.engine.stress[key]<b.powertrain.engine.stress[key],key+' stress');
    assert(a.powertrain.engine.damage[key]<b.powertrain.engine.damage[key],key+' fatigue');
    assert(passCondition({spec,car:a})[key]>passCondition({spec,car:b})[key],key+' saved');
   }
  }
 }
 assert.deepEqual(boost(15,200,{mode:'guest'}).powertrain.engine.damage,stock.powertrain.engine.damage);
 assert.deepEqual(boost(15,200,{}, {throttle:0}).powertrain.engine.damage,run(undefined,{throttle:0}).powertrain.engine.damage);
 assert.deepEqual(run({nitrous:{...nitrous,remaining:0}}).powertrain.engine.damage,stock.powertrain.engine.damage);
 assert(run({nitrous:{...nitrous,remaining:.000001}}).powertrain.engine.damage.pistons<spray.powertrain.engine.damage.pistons);
 console.log(transmission,'piston wear, stock, 6 psi, 15 psi, 100 shot, 200 shot, combined',
  [stock,low,high,spray,big,combined].map(s=>s.powertrain.engine.damage.pistons));
 const locks=[[{footBrake:1}],[{handbrake:1}],[{nitrous:false}],[{throttle:.5}],
  [{},{gear:-1}],[{},{gear:0}],[{},{engineRunning:false}],[{},{engineRpm:2000}],[{},{pose:{forwardSpeedMps:0}}],
  [{},{service:{...initial.service,sparkPlug:{...initial.service.sparkPlug,installed:false}}}]];
 if(transmission==='manual')locks.push([{clutchPedal:1}],[{upshift:true}]);
 else locks.push([{selectNeutral:true}]);
 for(const [controls,options] of locks){
  const held=run({nitrous},controls,options);
  assert(!held.lastTelemetry.nitrousActive,JSON.stringify([transmission,controls,options]));
  close(held.powertrain.sprayedLb,0);
 }
 for(const adders of [{turbo},{supercharger}]){
  const short=run(adders,{}, {},.06);
  assert(short.powertrain.boostPsi>0&&short.powertrain.boostPsi<=10);
  assert(short.environment.coolantC>run(undefined,{}, {},.06).environment.coolantC);
  close(short.lastTelemetry.boostPsi,short.powertrain.boostPsi);
 }
}
// Exercise the real inventory-to-solver path. A saved fraction must survive
// assembly, a partially worn nozzle must consume once, and a second pass
// must not inherit pressure or an already-used bottle from an earlier car.
for(const modelId of ['01','02','03'])for(const transmission of ['manual','automatic']){
 const row=range.filter(p=>p.revision==='mm11'&&p.fitmentModelIds.includes(modelId));
 const id=kind=>row.find(p=>p.family===kind).id;
 for(const kind of ['turbo','supercharger']){
  const upgrades=[{catalogId:id(kind),condition:90},{catalogId:id('nitrous'),condition:80,bottleRemaining:.3},
   {catalogId:id('pistons'),condition:100}];
  const {spec,initial}=buildOfflineStarter({modelId,transmission,plate:'TST-002',laneId:'left',mode:'driver',upgrades});
  assert(spec.engine.staticCompressionIncrease>0);
  close(spec.engine.adders[kind].health,.9);
  close(spec.engine.adders.nitrous.health,.8);
  const state=initialRaceSimulation(spec,{...initial,gear:1,engineRpm:3600,pose:{forwardSpeedMps:8}});
  const run=advanceRaceSimulationStep(spec,state,{nitrous:true,throttle:1,footBrake:0,handbrake:0,clutchPedal:0});
  assert(run.powertrain.nitrousActive&&run.powertrain.boostPsi>0);
  close(run.powertrain.sprayedLb,(.3-run.powertrain.nitrousRemaining)*spec.engine.adders.nitrous.bottleLb);
  close(state.powertrain.nitrousRemaining,.3);
  close(state.powertrain.boostPsi,0);
 }
}
console.log('Power adders passed: spool, flow, belt cost, heat, service, dyno, bottle, gearbox and clutch interlocks.');
