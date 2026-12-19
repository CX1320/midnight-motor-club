// Cumulative snapshots, never per-frame deductions. Each engine internal has
// its own history, even though the old inventory bound them to one engine.
import {raceSimulationReport} from './race-simulation-v1.13.0.mjs';
export function passCondition({spec,car}){
 if(car.mode==='guest')return {};
 const {engine,...out}=raceSimulationReport(spec,car).damage.conditions;
 const initial=car.engineConditions;
 const {cycles,pressureCycles,heatSeconds}=car;
 const lose=(key,loss)=>{out[key]=Math.max(0,(out[key]??initial[key]??1)-loss)};
 for(const [k,v] of Object.entries(car.powertrain.engine.damage))out[k]=1-v;
 // Estimated game maintenance intervals. Rotation, combustion pressure and
 // heat do distinct work in addition to the existing overload/failure model.
 for(const k of ['cams','valve-springs','valvetrain'])lose(k,cycles*8e-8);
 for(const k of ['crankshaft','rods','pistons','bearings'])lose(k,cycles*4e-8+pressureCycles*2e-7);
 lose('intake',cycles*1e-8);lose('exhaust',pressureCycles*3e-8);
 lose('block',pressureCycles*2.5e-7);
 lose('cylinder-head',pressureCycles*1e-7+heatSeconds*2e-6);
 lose('headGasket',pressureCycles*2e-7);
 for(const k of ['engine-cooling','radiator'])lose(k,heatSeconds*4e-6);
 // Preserve impact and sand damage even on a DNF. Glancing touches and
 // slow roll-ins have a dead zone. No damage to the permanent shell.
 const impact=car.impact;
 if(impact&&!impact.needsOffTrackSurfaceResponse){
  const hit=Math.max(0,(impact.vehicleAbsorbedEnergyJ-1500)/160000);
  const front=impact.region.includes('front'),rear=impact.region.includes('rear');
  if(!rear){lose('radiator',hit*(front?1:.28));lose('engine-cooling',hit*.4);lose('front-brake',hit*.24)}
  if(!front)lose('rear-brake',hit*.24);
  if(spec.powertrain.centreShare!=null||(spec.powertrain.axle==='front'?!rear:!front))lose('diff',hit*.16);
  lose('tyres',hit*.45);
 }
 const sand=Math.max(0,(car.launch.shutdown.trapEntrySpeedMps??0)-5)**2/2500;
 if(sand){lose('tyres',sand*.18);lose('front-brake',sand*.12);lose('radiator',sand*.25)}
 // The compressor wears with rotation, pressure and heat. Solenoid wear
 // follows pounds sprayed. Gas level is independent of mechanical wear.
 if(initial&&car.mode==='driver'){
  if(Object.hasOwn(initial,'induction'))lose('induction',cycles*6e-8+pressureCycles*3e-7+heatSeconds*4e-6);
  if(Object.hasOwn(initial,'nitrous')&&spec.engine.adders?.nitrous){
   lose('nitrous',Math.max(0,car.powertrain.sprayedLb??0)*.001);
   const remaining=car.powertrain.nitrousRemaining;
   if(Number.isFinite(remaining))out.bottleRemaining=Math.max(0,Math.min(1,remaining));
  }
 }
 // Only bought axle pairs have their own wear bindings. Distance and
 // incident load are cumulative, so reading the result twice costs nothing.
 if(initial&&car.mode==='driver'){
  const travel=Math.max(0,car.launch.planar.distanceM);
  const force=impact&&!impact.needsOffTrackSurfaceResponse?Math.max(0,impact.vehicleAbsorbedEnergyJ-1500)/160000:0;
  for(const axle of ['front','rear']){
   const hit=force*(impact?.region?.includes(axle)?1:.25);
   const spring=axle+'-springs',damper=axle+'-shocks';
   if(Object.hasOwn(initial,spring))lose(spring,travel*3e-8+hit*.21+sand*.018);
   if(Object.hasOwn(initial,damper))lose(damper,travel*8e-8+hit*.34+sand*.054);
  }
 }
 return out;
}
