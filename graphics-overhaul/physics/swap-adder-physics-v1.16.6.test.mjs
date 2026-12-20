import assert from 'node:assert/strict';
import {MOTORS} from './engine-projects-v1.16.3.mjs';
import {swapParts} from './swap-parts-v1.16.0.mjs';
import {swapAdders} from './swap-adders-v1.16.0.mjs';
import {range} from './workshop-catalog-v1.16.3.mjs';
import {powerAdders} from './power-adder-catalog-v1.16.0.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.6.mjs';
import {hubPull,peak,wheelHP} from './dyno-v1.16.6.mjs';
import {rpmToOmega} from './engine.mjs';
import {initialRaceSimulation,advanceRaceSimulation,advanceRaceSimulationStep} from './race-simulation-v1.16.6.mjs';

const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' differs from '+b);
const plate='TST-143',remaining=.35;
const receipt=p=>({catalogId:p.id,condition:100,...(p.slot==='nitrous'?{bottleRemaining:remaining}:{})});
const controls={throttle:1,clutchPedal:0,footBrake:0,handbrake:0,nitrous:true};
const peakHp=pull=>wheelHP(peak(pull.points,wheelHP));
const fits=(p,id,model)=>p.requiredMotor===id&&p.fitmentModelIds.includes(model);
const shotsOf=parts=>parts.filter(p=>p.adderKind==='nitrous');
assert.equal(swapAdders.length,102);
assert.equal(new Set(swapAdders.map(p=>p.id)).size,102);
for(const p of swapAdders){
 assert.equal(p.revision,'mm13');
 assert.equal(p.fitmentModelIds.length,1);
 assert(Object.hasOwn(MOTORS,p.requiredMotor));
 assert.equal(p.slot,p.adderKind==='nitrous'?'nitrous':'induction');
 if(p.fitmentModelIds.includes('03'))assert.equal(p.requiredMotor,'k24');
}

function launch({spec,initial},kit){
 const start=initialRaceSimulation(spec,{...initial,gear:1,engineRpm:3500,
  pose:{distanceM:0,forwardSpeedMps:0}});
 const first=advanceRaceSimulationStep(spec,start,controls);
 assert(!first.powertrain.nitrousActive&&first.powertrain.sprayedLb===0);
 const run=advanceRaceSimulation(spec,first,controls,.035);
 const {engine,boostPsi,nitrousRemaining}=run.powertrain;
 assert.equal(run.phase,'running');
 assert(engine.running&&Number.isFinite(engine.omega),kit.id);
 assert(Number.isFinite(run.launch.planar.distanceM)&&run.launch.planar.distanceM>0,kit.id);
 assert(Number.isFinite(boostPsi)&&boostPsi>=0&&nitrousRemaining>=0&&nitrousRemaining<=1,kit.id);
}

// Compare identical rolling starts with and without the button held. The shot adds
// crank power once, independent of boost pressure and the transmission solver.
function spray({spec,initial},shot,compressor){
 const rpm=Math.round(MOTORS[shot.requiredMotor].powerRpm*.85);
 const state=initialRaceSimulation(spec,{...initial,gear:1,engineRpm:rpm,pose:{forwardSpeedMps:9}});
 const off=advanceRaceSimulationStep(spec,state,{...controls,nitrous:false});
 const on=advanceRaceSimulationStep(spec,state,controls);
 const p=on.powertrain,q=off.powertrain;
 assert(p.nitrousActive&&on.lastTelemetry.nitrousActive,shot.id);
 assert(!q.nitrousActive&&q.sprayedLb===0);
 close(q.nitrousRemaining,remaining);
 close(p.sprayedLb,shot.physics.shotHp*.0016*spec.h);
 close((remaining-p.nitrousRemaining)*shot.physics.bottleLb,p.sprayedLb);
 close((p.engine.netTorqueNm-q.engine.netTorqueNm)*rpmToOmega(rpm),shot.physics.shotHp*745.69987158227);
 assert(p.engine.running&&p.engine.bmepPa>q.engine.bmepPa);
 close(p.boostPsi,q.boostPsi);
 if(compressor)assert(p.boostPsi>0&&p.boostPsi<=compressor.physics.psi,compressor.id);
 else close(p.boostPsi,0);
}

let launches=0,combined=0;
for(const modelId of ['01','02','03'])for(const engineId of Object.keys(MOTORS)){
 const kits=swapAdders.filter(p=>fits(p,engineId,modelId));
 if(engineId.startsWith('oem')||['jz','rb','rew','evo'].includes(engineId)){assert.equal(kits.length,0);continue}
 if(modelId==='03'&&engineId!=='k24'){
  assert.equal(kits.length,0);
  continue;
 }
 for(const kind of ['turbo','supercharger','nitrous'])assert.equal(kits.filter(p=>p.adderKind===kind).length,2);
 for(const transmission of ['manual','automatic']){
  const internals=swapParts.filter(p=>p.requiredMotor===engineId);
  // Compare full pulls with the same driveline. The factory clutch can slip
  // before the peak of a boosted pull, especially on a twin-turbo Hemi.
  const clutch=transmission==='manual'?range.find(p=>p.revision==='mm9'&&p.shopId==='raceworks'&&
   p.slot==='coupler'&&p.fitmentModelIds.includes(modelId)&&p.fitmentTransmissions.includes(transmission)):null;
  if(transmission==='manual')assert(clutch);
  const car=(...adders)=>({plate,modelId,engineId,transmission,service:{plate},laneId:'left',
   upgrades:[...internals,...adders].map(receipt)});
  const base=buildOfflineStarter(car()),unboosted=hubPull(car());
  const coupledBase=clutch?hubPull(car(clutch)):unboosted;
  for(const kit of kits){
   const equipped=buildOfflineStarter(car(kit));
   close(equipped.weights.kg,base.weights.kg+kit.massDelta);
   const applied=equipped.spec.engine.adders[kit.adderKind];
   assert.equal(applied.health,1);
   for(const [key,value] of Object.entries(kit.physics))assert.equal(applied[key],value);
   const pull=hubPull(car(kit));
   assert(pull.points.length>=5&&pull.points.every(p=>p.nm>0&&Number.isFinite(wheelHP(p))));
   launch(equipped,kit);
   launches++;
   if(kit.slot==='nitrous'){
    assert.deepEqual(pull,unboosted);
    spray(equipped,kit);
    continue;
   }
   if(pull.slip){
    assert(clutch);
    const stockNm=new Map(unboosted.points.map(p=>[p.rpm,p.nm]));
    assert(pull.points.some(p=>p.nm>stockNm.get(p.rpm)),kit.id+' produced no torque gain before slip');
   }else assert(peakHp(pull)>peakHp(unboosted),kit.id+' produced no gain');
   const full=clutch?hubPull(car(clutch,kit)):pull;
   assert(!full.slip&&peakHp(full)>peakHp(coupledBase),kit.id+' '+transmission+' produced no full-pull gain');
   for(const shot of shotsOf(kits)){
    const pair=car(kit,shot);
    assert.deepEqual(hubPull(pair),pull);
    const mixed=buildOfflineStarter(pair);
    close(mixed.weights.kg,equipped.weights.kg+shot.massDelta);
    spray(mixed,shot,kit);
    combined++;
   }
  }
  // Supply an otherwise complete block and a genuine receipt. Reject original
  // engine kits and wrong swap kits, even where the car, layout or brand matches.
  for(const wrong of [...powerAdders.filter(p=>p.fitmentModelIds.includes(modelId)),
                      ...swapAdders.filter(p=>!fits(p,engineId,modelId))]){
   assert.throws(()=>buildOfflineStarter(car(wrong)),/fit|match|engine|motor|swap|block/i,wrong.id+' on '+engineId);
  }
  const turbo=kits.find(p=>p.adderKind==='turbo'),blower=kits.find(p=>p.adderKind==='supercharger');
  assert.throws(()=>buildOfflineStarter(car(turbo,blower)),/fit|conflict/i);
  assert.throws(()=>buildOfflineStarter(car(...shotsOf(kits))),/fit|conflict/i);
 }
}
assert.equal(launches,204);
assert.equal(combined,272);
console.log('Swap power adders passed 180 single-kit dyno and launch checks, 240 boost and nitrous pairs, and fitment guards.');
