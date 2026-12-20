import {ancillaryStress,propagate,deficit} from './support-systems-v1.16.20.mjs';
// Game load limits, not material ratings. Worn parts absorb the same heat
// with less headroom and take longer to unload when the driver lifts.
export function recoverStress(last,target,condition,dt,rise=.45,fall=1.35){
 const wear=Math.max(0,Math.min(1,1-condition));
 const demand=target*(1+.18*wear);
 const tau=demand>last?rise/(1+.65*wear):fall*(1+2*wear);
 return Math.min(1,Math.max(0,last+(demand-last)*(-Math.expm1(-dt/tau))));
}
const wheels=['frontLeft','frontRight','rearLeft','rearRight'];
const strength=[1,1.16,1.4,1.65,2.65];
export function chassisDemand(frame,weight,loads,torque,acceleration){
 const twist=Math.abs(loads.frontLeft+loads.rearRight-loads.frontRight-loads.rearLeft)/weight;
 const corner=Math.max(loads.frontLeft,loads.frontRight,loads.rearLeft,loads.rearRight)/weight;
 return (.48*Math.abs(acceleration)/9.81+.52*Math.abs(torque)/(.42*weight)+twist+.65*Math.max(0,corner-.35))/(1.62*strength[frame]);
}
export function updateStress(spec,car,prior,step,dt){
 const history=prior.stressState;
 if(history?.failed){car.stressState=history;return}
 const elapsed=car.clockS-(history?.time??0);
 const engineFailed=car.mode==='driver'&&car.powertrain.engine.failedParts?.length;
 if(elapsed<.016&&!engineFailed)return;
 const p=car.powertrain,e=p.engine,box=spec.powertrain.transmission,manual=box.type==='manual';
 const health=car.engineConditions??{},prev=history?.levels??{},levels={};
 const load=car.launch.loadN,weight=spec.launch.chassis.massKg*9.81;
 const speed=car.launch.planar.forwardSpeedMps;
 const accel=(speed-(history?.speed??prior.launch.planar.forwardSpeedMps))/(history?elapsed:dt);
 const torque=Math.abs(step.driveCarrierTorqueNm);
 const rpm=e.omega*30/Math.PI,rpmLoad=rpm/spec.engine.designRpm;
 const pressure=Math.max(0,e.bmepPa/spec.engine.designBmepPa),coolant=car.environment.coolantC;
 const heat=(temperature,limit)=>Math.max(0,(temperature-20)/(limit-20));
 const set=(key,demand,condition=health[key]??1,rise,fall)=>{
  if(!Number.isFinite(demand))throw Error('Invalid stress input '+key);
  levels[key]=recoverStress(prev[key]??0,demand,condition,elapsed,rise,fall);
 };
 set('chassis',chassisDemand(spec.frameLevel??0,weight,load,torque,accel),health.chassis??1,.48,1.9);
 set('gearbox',Math.max(p.gearboxLoad??0,heat(p.gearbox.temperatureC,210)),1-p.gearbox.wear,.15);
 set('coupler',heat(p.coupler.temperatureC,manual?box.clutch.fadeEndC:180),1-p.coupler.wear,.1,1.6);
 const diffHeat=Math.max(...Object.values(car.launch.diff).map(d=>heat(d.temperatureC,235)));
 set('diff',Math.max(diffHeat,torque/(weight*(spec.frameLevel===4?1.95:1.5))),1-Math.max(...Object.values(car.launch.diff).map(d=>d.wear??0)));
 const service=car.environment.service,plug=service.sparkPlug;
 const dry=1-service.oilLevel*service.oilQuality*(1-deficit(health,'oilPump')),low=1-service.coolantLevel*(service.coolantQuality??1);
 const dirt=service.filter.installed?1-service.filter.condition:1.3;
 const misfire=plug.installed?Math.max(1-plug.condition,plug.appearance==='normal'?0:.65):1;
 const running=e.running?Math.min(1,rpmLoad):0;
 const compressor=spec.engine.adders?.turbo??spec.engine.adders?.supercharger;
 ancillaryStress(set,spec.supportSlots??[],health,{speed:running,pressure,heat:Math.max(0,coolant-75)/70,
  boost:Math.max(0,p.boostPsi??0)/Math.max(1,compressor?.psi??40),torque:torque/(weight*(spec.frameLevel===4?2.4:1.65)),oil:dry,low});
 const scuff=deficit(health,'rings'),spring=deficit(health,'valve-springs');
 set('rings',.36*pressure+running*(.19+.62*dry+.15*dirt+.28*deficit(health,'pistons'))+Math.max(0,coolant-110)/110);
 set('valves',rpmLoad**2*(.63+.45*spring)+running*(.22*misfire+.3*deficit(health,'cams')));
 set('block',pressure*.53+running*(.32*dry+.28*low+.24*misfire+.17*dirt+.34*scuff));
 set('crankshaft',pressure*.32+rpmLoad**2*.31+running*(.55*dry+.35*misfire));
 set('cylinder-head',pressure*.41+Math.max(0,coolant-95)/70+running*(.57*low+.32*misfire+.37*deficit(health,'valves')));
 set('cams',rpmLoad**2*.72+running*(.38*dry+.28*spring));
 set('valve-springs',(rpm/(spec.engine.floatRpm??spec.engine.designRpm))**2*.84);
 set('radiator',Math.max(0,coolant-75)/70);
 set('engine-cooling',Math.max(0,coolant-75)/85+rpmLoad*.13+running*.65*low);
 set('intake',pressure*.42+Math.max(running,.52*Number(e.running))*.72*dirt);
 set('exhaust',pressure*rpmLoad*.48+running*.6*misfire);
 if(spec.engine.adders?.turbo||spec.engine.adders?.supercharger){
  const kit=spec.engine.adders.turbo??spec.engine.adders.supercharger;
  set('induction',Math.max(0,p.boostPsi??0)/Math.max(1,kit.psi??40)*.81+running*(service.filter.installed?.12*dirt:.38),health.induction??kit.health??1);
 }
 if(spec.engine.adders?.nitrous)set('nitrous',p.nitrousActive?.83:0,health.nitrous??1);
 let tyre=0;
 for(const k of wheels)tyre=Math.max(tyre,heat(car.tyreStates[k].treadTempC,260),load[k]/weight*1.25);
 set('tyres',tyre,Math.min(...wheels.map(k=>car.tyreStates[k].condition)));
 for(const end of ['front','rear']){
  const left=end+'Left',right=end+'Right';
  const brakes=[car.launch.brakes[left],car.launch.brakes[right]];
  set(end+'-brake',heat(Math.max(...brakes.map(b=>b.temperatureC)),760),1-Math.max(...brakes.map(b=>b.wear)));
  const normal=(load[left]+load[right])/weight;
  if(health[end+'-springs']!=null)set(end+'-springs',normal*.87);
  if(health[end+'-shocks']!=null)set(end+'-shocks',Math.abs(load[left]-load[right])/weight+normal*.7);
 }
 for(const [key,c] of Object.entries(car.launch.parachutes?.canopies??{})){
  set(key.split(':')[0],c.phase==='packed'?0:Math.abs(speed)/170,c.condition);
 }
 let failed='';
 if(car.mode==='driver')failed=Object.keys(levels).find(k=>levels[k]>=1)||'';
 if(engineFailed||failed){
  failed=failed||e.failedParts[0];
  Object.assign(levels,e.partStress);
  for(const key of e.failedParts??[])levels[key]=1;
  const hits=propagate(levels,health,rpmLoad,spec.supportSlots??[]);
  car.stressState={levels,failed,hits,time:car.clockS,speed};
 }else car.stressState={levels,failed,time:car.clockS,speed};
}
