import assert from 'node:assert/strict';
import {hubPull,peak,wheelHP} from '../graphics-overhaul/physics/dyno-v1.16.7.mjs';
import {wheelTorqueNm} from './dyno-ui-v1.16.11.mjs';
import {dynoStore,DYNO_FEE} from './dyno-store-v1.16.11.mjs';
import {createServiceStore} from './service-v1.16.11.mjs';
import {createRaceworks} from './raceworks-store-v1.16.11.mjs';
import {buildOfflineStarter} from '../graphics-overhaul/physics/offline-starter-build-v1.16.7.mjs';
import {initialEngineEnvironment,engineEnvironmentInputs} from '../graphics-overhaul/physics/engine-environment.mjs';
import {initialPowertrain,beginPowertrainStep} from '../graphics-overhaul/physics/powertrain-v1.16.6.mjs';
import {rpmToOmega} from '../graphics-overhaul/physics/engine.mjs';
import {converterFluidTorques} from '../graphics-overhaul/physics/drivetrain.mjs';

const plate='TST-001',base={modelId:'01',engineId:'stock',transmission:'automatic',plate,service:{plate}};
const close=(x,y,tol=1e-6)=>assert(Math.abs(x-y)<tol,x+' differs from '+y);
const example={...base,service:{plate,filter:{installed:false,condition:1}}};
const sheet=hubPull(example);
const old=peak(sheet.points,p=>p.nm),corrected=peak(sheet.points,wheelTorqueNm);
assert.equal(old.nm.toFixed(1),'1513.9');
assert.equal(old.rpm,2450);
assert.equal(wheelHP(peak(sheet.points,wheelHP)).toFixed(1),'182.4');
assert.equal(wheelTorqueNm(corrected).toFixed(1),'251.7');
assert.equal(corrected.rpm,4650);
assert.equal(wheelTorqueNm(sheet.points.at(-1)).toFixed(1),'109.2');
const stock=hubPull(base);
for(const sign of [-1,1]){
 const tuned=amount=>hubPull({...base,work:{ecu:1},service:{plate,ignitionTimingOffsetDegrees:sign*amount}});
 const outer=tuned(40),inner=tuned(20);
 assert.equal(outer.timing,40*sign);
 assert(wheelHP(peak(outer.points,wheelHP))<wheelHP(peak(inner.points,wheelHP)));
}
assert.equal(wheelTorqueNm(peak(stock.points,wheelTorqueNm)).toFixed(1),'246.6');
assert.equal(wheelHP(peak(stock.points,wheelHP)).toFixed(1),'178.5');

// Verify power at the driven axle across the entire curve. A ratio change
// affects hub speed and raw torque but should leave the corrected trace alone.
let count=0;
for(const modelId of ['01','02','03'])for(const transmission of ['manual','automatic']){
 for(const engineId of modelId==='03'?['stock','k24']:['stock','k24','barra','ls','coyote']){
  const car={...base,modelId,transmission,engineId};
  const a=hubPull(car),b=hubPull({...car,work:{diffRatio:[411]}});
  assert.equal(a.points.length,b.points.length);
  for(const [i,p] of a.points.entries()){
   const saved=Object.freeze(structuredClone(p));
   const tq=wheelTorqueNm(saved);
   close(tq*rpmToOmega(p.rpm),wheelHP(p)*745.69987158227);
   close(tq,wheelTorqueNm(b.points[i]));
   close(wheelHP(p),wheelHP(b.points[i]));
   if(transmission==='manual')close(tq,p.nm/(a.ratio*a.finalDrive));
   else assert(tq<p.nm/(a.ratio*a.finalDrive));
   assert.deepEqual(saved,p);
   count++;
  }
 }
}

// Use the racing powertrain at steady full load. Verify
// that conversion to axle torque occurs once and that losses remain.
const {spec,initial}=buildOfflineStarter({...base,laneId:'left',mode:'driver'});
const pt=spec.powertrain,t=pt.transmission;
const environment=initialEngineEnvironment({vehicleId:plate,service:initial.service,...initial.temperature});
for(const rpm of [2400,3600,4600,5200]){
 const p=stock.points.find(x=>x.rpm===rpm);
 // The auto kicks down below 2496 turbine rpm. Use first gear for
 // these samples and compare at the same converter speed ratio.
 const gear=rpm<=3600?1:stock.gear,scale=t.ratios[gear-1]/stock.ratio;
 const inputOmega=rpmToOmega(p.hub)*stock.ratio*stock.finalDrive;
 const carrier=rpmToOmega(p.hub)/scale;
 const prev=initialPowertrain(pt,{engineRpm:rpm,gear,inputOmega,couplerCondition:1,gearboxCondition:1,couplerTemperatureC:20,gearboxTemperatureC:20});
 const fluid=converterFluidTorques({...t.converter,pumpOmega:rpmToOmega(rpm),turbineOmega:inputOmega});
 prev.pathTwistRad=fluid.turbineTorqueNm/t.pathStiffnessNmPerRad;
 const launch={wheel:{rearLeft:{outputOmega:carrier},rearRight:{outputOmega:carrier}}};
 const env=engineEnvironmentInputs(spec.environment,environment,{rpm,ambientC:spec.weather.temperatureC,damageEnabled:false});
 const step=beginPowertrainStep(pt,prev,launch,{throttle:1,footBrake:0,handbrake:0,clutchPedal:0},env,spec.h);
 assert(!step.shifting);
 close(step.driveCarrierTorqueNm,p.nm*scale);
 close(step.driveCarrierTorqueNm*carrier,wheelHP(p)*745.69987158227);
 close(step.state.engine.netTorqueNm,fluid.engineLoadNm,.001);
 assert(wheelTorqueNm(p)<step.state.engine.netTorqueNm);
 if(rpm===3600)close(step.state.engine.netTorqueNm,305);
 if(rpm===5200)close(step.state.engine.netTorqueNm*rpmToOmega(rpm),152000,.01);
}
console.log('Corrected torque passed for',count,'samples, original sheet, both transmissions, engine swaps, diff changes and VX race powertrain.');

// A stock car can measure, read previous sheets and use basic service timing.
// ECU ownership follows the plate and is rechecked before saving the tune.
{
 const uid='fixture',auth={currentUser:{uid}},db=new Map(),wallet='profiles/'+uid;
 const key='raceworks/'+plate,timingKey='vehicleTune/'+plate,gapKey='vehiclePlugGap/'+plate;
 const snap=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
 const sdk={doc:(_,...p)=>p.join('/'),getDocFromServer:snap,serverTimestamp:()=>7,
  runTransaction:(_,fn)=>fn({get:snap,set:(k,v)=>db.set(k,v),update:(k,v)=>Object.assign(db.get(k),v)})};
 const o={db,sdk,auth,plate,uid},service=createServiceStore(o),dyno=dynoStore(o);
 const timing=v=>service.saveTiming(uid,plate,'01',v);
 const read=()=>service.loadTiming(uid,plate,'01');
 db.set(wallet,{id:'01',rep:0,transmission:'automatic',cash:DYNO_FEE*2});
 db.set(timingKey,{ignitionTimingOffset:14,updatedAt:0});
 db.set('raceworks/ABC-999',{work:{ecu:1}});
 assert.equal(await read(),14);
 const tune={timing:2,gap:100,heatRange:5};
 await assert.rejects(dyno.tune({...tune,timing:21}),/ECU/);
 assert(!db.has(gapKey));assert.equal(await read(),14);
 const receipt=await dyno.save('old-tune-without-ecu',stock);
 assert.equal((await dyno.read())[0].id,receipt.sheet.id);
 assert.equal(db.get(wallet).cash,DYNO_FEE);
 for(const value of [-21,21])await assert.rejects(timing(value),/ECU/);
 assert.equal(await read(),14);
 for(const value of [-20,20])assert.equal(await timing(value),value);
 db.set(key,{work:{ecu:0}});
 await assert.rejects(dyno.tune({...tune,timing:21}),/ECU/);
 db.delete(key);
 const works=createRaceworks(o),car={plate,modelId:'01'};
 const ecu=(await works.order(uid,car)).items.find(p=>p.slot==='ecu');
 assert.equal(ecu.group,'Ignition');assert.equal(ecu.type,'ECUs');assert.equal(ecu.price,3350);
 await assert.rejects(works.order(uid,car,{...ecu,plate}),/Insufficient/);
 db.get(wallet).cash+=ecu.price;
 await assert.rejects(works.order(uid,car,{...ecu,plate,price:1}),/Order changed/);
 await works.order(uid,car,{...ecu,plate});
 await assert.rejects(works.order(uid,car,{...ecu,plate}),/Order changed/);
 assert.equal(db.get(wallet).cash,DYNO_FEE);
 assert.deepEqual(hubPull({...base,work:await works.read(uid,plate)}).points,stock.points);
 for(const value of [-40,-25,25,40]){
  assert.equal(await timing(value),value);
  await dyno.tune({...tune,timing:value});assert.equal(await read(),value);
 }
 await assert.rejects(timing(41),/Invalid/);
 await dyno.tune(tune);
 assert.equal(await read(),tune.timing);assert.equal(db.get(gapKey).gap,tune.gap);
 await assert.rejects(dyno.tune({...tune,timing:41}),/Invalid/);
 db.delete(key);
 await assert.rejects(dyno.tune({...tune,timing:-21,gap:95}),/ECU/);
 assert.equal(db.get(gapKey).gap,tune.gap);
 assert.equal(db.get(wallet).cash,DYNO_FEE);
 console.log('Stock service limits, legacy timing, paid pulls, free history and per-vehicle ECU checks passed.');
}

// Factory fuel belongs to the engine. Keep each carby's tune when swapped out.
{
 const uid='bench',db=new Map(),auth={currentUser:{uid}};
 const get=k=>({exists:()=>db.has(k),data:()=>structuredClone(db.get(k))});
 const sdk={doc:(_,...p)=>p.join('/'),getDocFromServer:get,serverTimestamp:()=>7,
  runTransaction:(_,fn)=>fn({get,set:(k,v)=>db.set(k,v)})};
 const store=dynoStore({sdk,auth,uid,plate,db}),wallet='profiles/'+uid,project='engineProjects/'+uid;
 const profile={id:'02',cash:0,rep:0,transmission:'manual'};
 db.set(wallet,profile);
 const draft={timing:5,gap:90,heatRange:6,mainJet:-8,mixture:3,fuel:'Carby',engineId:'stock'};
 const {fuelSystem}=await import('../graphics-overhaul/physics/cs-hardware-v1.16.3.mjs');
 for(let i=1;i<=17;i++){
  const id=String(i).padStart(2,'0'),expected=[2,8,9,10,11,12,13].includes(i)?'Carby':'EFI';
  assert.equal(fuelSystem(id,'stock'),expected);
  assert.equal(fuelSystem('01','oem'+id),expected);
  assert.equal(fuelSystem('02','oem'+id),expected);
 }
 await store.tune(draft);assert.equal(db.get(wallet).cash,0);
 const byEngine=(await store.options()).byEngine;
 assert.deepEqual(byEngine.stock,{mainJet:-8,mixture:3,secondaryJet:0,secondaryOpen:65});
 const car={...base,modelId:'02',transmission:'manual',laneId:'left'};
 const tuned={...car,service:{plate,carbyByEngine:byEngine}};
 const curve=x=>buildOfflineStarter(x).spec.engine.torqueCurve;
 assert.notDeepEqual(curve(car),curve(tuned));
 assert.notDeepEqual(hubPull(car).points,hubPull(tuned).points);
 assert.equal(hubPull(tuned).mainJet,-8);
 const {secondaryCharge,opening}=await import('../graphics-overhaul/physics/secondaries-v1.16.6.mjs');
 const pair={...draft,secondaryJet:-9,secondaryOpen:40};
 await store.tune(pair);
 const stored=(await store.options()).byEngine;
 assert.equal(stored.stock.secondaryOpen,40);assert.equal(stored.stock.secondaryJet,-9);
 const adjusted={...car,service:{plate,carbyByEngine:stored}};
 const race=buildOfflineStarter(adjusted).spec.powertrain.engine;
 assert.equal(race.secondaryOpen,40);assert.equal(race.secondaryJet,-9);
 assert.equal(secondaryCharge(race,.2,4000),1);
 assert.equal(opening(.4,40),0);assert(opening(.6,40)>0);assert.equal(opening(.6,75),0);
 assert.notEqual(secondaryCharge(race,.6,4000),secondaryCharge({...race,secondaryOpen:75},.6,4000));
 const pull=hubPull(adjusted);
 assert.equal(pull.secondaryOpen,40);assert.equal(pull.secondaryJet,-9);
 assert.notDeepEqual(pull.points,hubPull(tuned).points);
 for(const bad of [{secondaryOpen:15},{secondaryOpen:53},{secondaryJet:11},{secondaryJet:-11}]){
  await assert.rejects(store.tune({...pair,...bad}),/Invalid carby/);
 }
 await store.tune(draft);
 assert.equal((await store.options()).byEngine.stock.secondaryOpen,40);
 for(const change of [{engineId:'k24'},{work:{'fuel-stock':'EFI'}}]){
  assert.deepEqual(curve({...car,...change}),curve({...tuned,...change}));
  assert.deepEqual(hubPull({...car,...change}).points,hubPull({...tuned,...change}).points);
 }
 await assert.rejects(store.tune({...draft,mainJet:-11}),/Invalid carby/);
 db.set('raceworks/'+plate,{work:{'fuel-stock':'EFI'}});
 assert.equal((await store.options()).fuel,'EFI');
 await assert.rejects(store.tune(draft),/Setup changed/);
 await assert.rejects(store.tune({...draft,fuel:'EFI'}),/Invalid carby/);
 db.set(project,{installed:'k24',plate});
 assert.equal((await store.options()).fuel,'EFI');
 db.set('raceworks/'+plate,{work:{'fuel-k24':'Carby'}});
 await store.tune({...draft,engineId:'k24',mixture:2});
 assert.equal((await store.options()).byEngine.k24.mixture,2);
 db.set(project,{installed:'stock',plate});
 assert.equal((await store.options()).byEngine.stock.mixture,3);
 db.set('vehicleService/'+plate+'/items/plug',{installed:false});
 await assert.rejects(store.tune(draft),/Fit spark plugs/);
 await store.tune({timing:-3,mixture:0,mainJet:0});
 assert.equal(db.get('vehicleTune/'+plate).ignitionTimingOffset,-3);
 console.log('All factory and crate fuel types, conversions, tune isolation, race curves and dyno pulls passed.');
}
