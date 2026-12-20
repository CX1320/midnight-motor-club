import assert from 'node:assert/strict';
import {factoryMotors,ALL,COMPONENTS,MOTORS,SETS,complete,count,discoveries,drawPart} from './engine-projects-v1.16.3.mjs';
import {swapParts} from './swap-parts-v1.16.0.mjs';
import {engineKg,partKg,vehicleMass} from './part-mass-v1.16.3.mjs';
import {buildOfflineStarter} from './offline-starter-build-v1.16.3.mjs';
import {hubPull,peak,wheelHP} from './dyno-v1.16.3.mjs';
import {DAMAGE_PARTS} from './engine.mjs';
import {advanceRaceSimulation,initialRaceSimulation} from './race-simulation-v1.16.3.mjs';

const salvage=['ls','coyote','barra','k24'],retailOnly=['hemi','bbf','sbf','ls60'];
const imported=['jz','rb','rew','evo'];
const motors=[...salvage,...retailOnly];
const slots=['block','crankshaft','pistons','rods','bearings','cylinder-head','cam','valve-springs','valvetrain','headGasket'];
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' differs from '+b);
const receipt=p=>({catalogId:p.id,condition:100});
const kit=id=>swapParts.filter(p=>p.requiredMotor===id);
const plate='TST-142';
assert.deepEqual(Object.keys(MOTORS).sort(),[...motors,...imported,...Object.keys(factoryMotors)].sort());
assert.deepEqual(Object.keys(SETS),[...salvage,...imported,...Object.keys(factoryMotors)]);
assert.match(MOTORS.hemi.name,/Pro Line.*588/i);
assert.equal(MOTORS.hemi.displacementCc,9636);
assert.equal(MOTORS.hemi.powerKW,760);
assert.equal(MOTORS.hemi.torqueNm,970);
assert.equal(COMPONENTS.length,11);
assert.equal(ALL.length,275);
for(const id of imported)assert(complete(ALL,id));
const collected=[];
for(let i=0;i<44;i++){
 const part=drawPart(collected,()=>.5);
 assert(ALL.includes(part)&&!collected.includes(part));
 collected.push(part);
}
assert.equal(drawPart(collected),null);
assert.deepEqual(discoveries(collected),salvage);
for(const id of salvage){
 assert.equal(count(collected,id),11);
 assert(complete(collected,id));
}
for(const id of retailOnly){
 const synthetic=COMPONENTS.map(slot=>id+'/'+slot);
 assert.equal(count(synthetic,id),0);
 assert(!complete(synthetic,id));
 assert.deepEqual(discoveries(synthetic),[]);
}

assert.equal(swapParts.length,80);
assert.equal(new Set(swapParts.map(p=>p.id)).size,80);
let tested=0;
for(const engineId of motors){
 const motor=MOTORS[engineId],parts=kit(engineId);
 const bySlot=Object.fromEntries(parts.map(p=>[p.slot,p]));
 const block=bySlot.block;
 assert.deepEqual(Object.keys(bySlot).sort(),slots.slice().sort());
 assert.equal(block.blockMotor,engineId);
 const nominalBlock=engineId==='k24'?37:engineId==='barra'?68:79;
 const assemblyDelta=parts.reduce((sum,p)=>sum+p.massDelta,0);
 for(const modelId of ['01','02','03'])for(const transmission of ['manual','automatic']){
  const upgrades=parts.map(receipt);
  const car={plate,modelId,engineId,transmission,laneId:'left',service:{plate},upgrades};
  if(modelId==='03'&&engineId!=='k24'){
   assert.throws(()=>buildOfflineStarter(car),/fit|motor|engine|swap|model/i);
   continue;
  }
  const {spec,initial,weights}=buildOfflineStarter(car);
  // Prior stand work cannot change a separately purchased C&S assembly of the same family.
  const work={[engineId]:2,[engineId+'-block']:1,[engineId+'-head']:1};
  const independent=buildOfflineStarter({...car,work});
  assert.deepEqual(independent.weights,weights);
  assert.deepEqual(independent.spec.engine,spec.engine);
  const bare={...car,upgrades:[]};
  if(retailOnly.includes(engineId))assert.throws(()=>buildOfflineStarter(bare),/matching.*block/i);
  else assert.equal(buildOfflineStarter(bare).weights.engineMass,engineKg(modelId,engineId));
  for(let i=0;i<upgrades.length;i++){
   const missing=upgrades.filter((_,j)=>i!==j);
   const failed=upgrades.map((p,j)=>j===i?{...p,condition:0}:p);
   assert.throws(()=>buildOfflineStarter({...car,upgrades:missing}),/missing matching/i);
   assert.throws(()=>buildOfflineStarter({...car,upgrades:failed}),/failed/i);
  }
  const base=vehicleMass({modelId,engine:engineId,transmission});
  const blockOnly=vehicleMass({modelId,engine:engineId,transmission,fitted:[block]});
  // The loose block has a casting mass. Only the material difference goes into a complete motor.
  close(partKg(block,{modelId}),nominalBlock+block.massDelta);
  close(blockOnly.kg,base.kg+block.massDelta);
  close(weights.engineMass,engineKg(modelId,engineId)+assemblyDelta);
  close(weights.kg,base.kg+assemblyDelta);

  const engine=spec.engine;
  close(engine.displacementM3,motor.displacementCc/1e6);
  close(engine.inertiaKgM2,motor.inertia*bySlot.crankshaft.physics.inertia);
  close(engine.designBmepPa,motor.torqueNm*4*Math.PI/engine.displacementM3*1.2*(1+block.physics.pressureMargin));
  const stock=buildOfflineStarter({...car,engineId:'stock',upgrades:[]}).spec.engine;
  for(const key of DAMAGE_PARTS){
   const mod=bySlot[key].physics;
   close(engine.damage[key].limit,stock.damage[key].limit*mod.limit);
   close(engine.damage[key].ultimate,stock.damage[key].ultimate*mod.ultimate);
   close(engine.damage[key].fatiguePerCycle,stock.damage[key].fatiguePerCycle*mod.fatigue);
  }
  // Each family already has a matched head and cam in its published crank output.
  const torqueAt=rpm=>engine.torqueCurve.find(([r])=>r===rpm)[1];
  assert(Math.abs(torqueAt(motor.torqueRpm)/motor.torqueNm-1)<.01);
  assert(Math.abs(torqueAt(motor.powerRpm)*motor.powerRpm*Math.PI/30000/motor.powerKW-1)<.01);
  const pull=hubPull(car);
  assert.equal(pull.engine,engineId);
  assert.equal(pull.axle,modelId==='03'?'front':'rear');
  assert(pull.points.length>=5&&pull.points.every(p=>Number.isFinite(p.nm)&&p.nm>0));
  const wheelKW=wheelHP(peak(pull.points,wheelHP))*.745699872;
  assert(wheelKW>motor.powerKW*.5&&wheelKW<motor.powerKW*1.01);

  let race=initialRaceSimulation(spec,{...initial,gear:1,engineRpm:transmission==='manual'?3200:initial.engineRpm,
   pose:{distanceM:0,forwardSpeedMps:0}});
  race=advanceRaceSimulation(spec,race,{throttle:1,clutchPedal:0,footBrake:0,handbrake:0},.25);
  assert.equal(race.phase,'running');
  assert(race.powertrain.engine.running&&race.launch.planar.distanceM>0);

  // Substitute just one component, including same-layout V8s. Keep the rest of the set valid.
  const other=kit(engineId==='ls'?'hemi':'ls');
  for(const donor of other){
   const mixed=parts.map(p=>receipt(p.slot===donor.slot?donor:p));
   assert.throws(()=>buildOfflineStarter({...car,upgrades:mixed}),/fit|motor|engine|swap|match|block/i,
    engineId+' accepted '+donor.id);
  }
  assert.throws(()=>buildOfflineStarter({...car,engineId:'stock'}),/fit|motor|engine|swap|match|block/i);
  tested++;
 }
}
assert.equal(tested,34);
console.log('Swap catalogue, 44 salvage discoveries, casting masses, fitment guards, 34 dyno pulls and launches passed.');
