import {dynoSupply,startChecks} from './systems-v1.16.23.mjs';
import {supply} from './support-systems-v1.16.20.mjs';
import {secondaryCharge,secondarySettings} from './secondaries-v1.16.6.mjs';
// Steady-state hub dyno. Both hubs on the driven axle turn at equal speed.
// Sample warmed-up full-load points without running a race or changing wear.
import {buildOfflineStarter} from './offline-starter-build-v1.16.23.mjs';
import {dynoAdderInputs} from './power-adder-model-v1.16.16.mjs';
import {DAMAGE_PARTS,initialEngine,stepEngine,rpmToOmega,omegaToRpm} from './engine-v1.16.20.mjs';
import {initialEngineEnvironment,engineEnvironmentInputs} from './engine-environment.mjs';
import {converterFluidTorques,frictionTorqueCapacity} from './drivetrain.mjs';
import {finalDriveOutput} from './differential.mjs';

const WATTS_PER_HP=745.69987158227;
export const wheelHP=({nm,hub})=>nm*rpmToOmega(hub)/WATTS_PER_HP;
export const peak=(points,value)=>points.reduce((best,p)=>value(p)>value(best)?p:best);

// Find turbine speed where the fitted converter absorbs net engine torque.
// At speeds below stall there is no driven steady-state point.
function turbine(converter,pumpOmega,torque,condition){
 const fluid=turbineOmega=>converterFluidTorques({...converter,pumpOmega,turbineOmega});
 if(fluid(0).engineLoadNm*condition<=torque)return null;
 let lo=0,hi=pumpOmega;
 for(let i=0;i<32;i++){
  const mid=(lo+hi)/2;
  if(fluid(mid).engineLoadNm*condition>torque)lo=mid;
  else hi=mid;
 }
 return {omega:hi,nm:fluid(hi).turbineTorqueNm*condition};
}
export function hubPull(car){
 if(car.service?.plate!==car.plate)throw Error('Check the selected car before running the dyno.');
 const {spec,initial}=buildOfflineStarter({...car,laneId:'left',mode:'driver'});
 const {engine,powertrain:{axle,transmission:t}}=spec;
 const health=initial.engineConditions??car.conditions??{},coupler=health.coupler??1;
 if(['gearbox','coupler','diff','block','crankshaft',...DAMAGE_PARTS].some(k=>health[k]===0))
  throw Error('Replace failed engine or driveline parts before testing.');
 if(!initial.service.sparkPlug.installed)throw Error('Fit spark plugs before testing.');
 startChecks(initial.service.systems,spec.hardware);
 const environment=initialEngineEnvironment({vehicleId:car.plate,service:initial.service,...initial.temperature});
 const damage=Object.fromEntries(DAMAGE_PARTS.map(k=>[k,1-(health[k]??1)]));
 const ratio=t.ratios.reduce((a,b)=>Math.abs(b-1)<Math.abs(a-1)?b:a);
 const gear=t.ratios.indexOf(ratio)+1,auto=t.type==='automatic';
 const hold=auto?0:frictionTorqueCapacity({...t.clutch,mu:t.clutch.staticMu,clampForceN:t.clutch.clampForceN*coupler});
 const end=engine.limiter?engine.limiter.cutRpm-1:engine.designRpm;
 const speeds=new Set([end,...engine.torqueCurve.map(p=>p[0]).filter(r=>r>1000&&r<end)]);
 for(let rpm=1000;rpm<end;rpm+=50)speeds.add(rpm);
 const points=[];
 let slip=false,crankHp=0;
 for(const rpm of [...speeds].sort((a,b)=>a-b)){
  const state=initialEngine(engine,{rpm,damage});
  const env=engineEnvironmentInputs(spec.environment,environment,{rpm,ambientC:spec.weather.temperatureC,damageEnabled:false});
  supply(env,health,1);dynoSupply(env,initial.service.systems,spec.hardware,rpm);
  const controls={...dynoAdderInputs(engine,rpm,env),throttle:1,shaftLoadNm:0};
  if(engine.fuelSystem==='Carby')controls.airChargeFactor=(controls.airChargeFactor??1)*secondaryCharge(engine,1,rpm);
  const torque=stepEngine(engine,state,controls,1/240).netTorqueNm;
  if(torque<=0)continue;
  crankHp=Math.max(crankHp,torque*state.omega/745.69987158227);
  // A slipping clutch cannot hold a steady point. End the trace there.
  if(!auto&&torque>hold){slip=true;break;}
  const input=auto?turbine(t.converter,state.omega,torque,coupler):{omega:state.omega,nm:torque};
  if(!input)continue;
  const mesh=finalDriveOutput({pinionTorqueNm:input.nm,pinionOmega:input.omega,ratio,efficiency:t.gearboxEfficiency});
  const hubs=finalDriveOutput({pinionTorqueNm:mesh.carrierTorqueNm,pinionOmega:mesh.carrierOmega,ratio:t.finalDrive,efficiency:t.finalDriveEfficiency});
  points.push({rpm,hub:omegaToRpm(hubs.carrierOmega),nm:hubs.carrierTorqueNm});
 }
 if(points.length<5)throw Error(slip?'Clutch slipped before a usable pull.':'No usable wheel power. Check the engine and transmission.');
 return {crankHp,exhaustExit:spec.exhaustExit,fuel:engine.fuelSystem,...(engine.fuelSystem==='Carby'?{
  ...secondarySettings(engine),
  mixture:car.service.carbyByEngine?.[car.engineId??'stock']?.mixture??0,
  mainJet:car.service.carbyByEngine?.[car.engineId??'stock']?.mainJet??0}:{}),timing:initial.service.ignitionTimingOffsetDegrees,gap:Math.round(initial.service.sparkPlug.gapMm*100),
  heatRange:initial.service.sparkPlug.heatRange,modelId:car.modelId,engine:car.engineId,transmission:t.type,axle,gear,ratio,finalDrive:t.finalDrive,slip,points};
}
