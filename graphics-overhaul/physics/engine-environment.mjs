// Calibrated service-state and reduced two-node engine thermal adapter.
// The garage supplies authoritative fluid levels, condition, plugs and tune.
// Curves are fitted engineering data, not universal bonuses or factory specs.
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const appearances=['normal','carbon-fouled','oil-fouled','overheated','worn','ash-fouled'];
function curve(raw,name,minY=0,maxY=1){
 if(!Array.isArray(raw)||raw.length<2)throw new RangeError('Missing '+name+' calibration');
 return Object.freeze(raw.map(([x,y],i)=>{finite(x,name+' axis');finite(y,name+' response',minY,maxY);if(i&&x<=raw[i-1][0])throw new RangeError('Unordered '+name+' calibration');return Object.freeze([x,y]);}));
}
function at(p,x){
 if(x<=p[0][0])return p[0][1];
 for(let i=1;i<p.length;i++)if(x<=p[i][0]){const [a,y]=p[i-1],[b,z]=p[i];return y+(z-y)*(x-a)/(b-a);}
 return p.at(-1)[1];
}
export function defineEngineEnvironment(raw){
 if(!raw?.calibrationSource)throw new RangeError('Missing engine service calibration source');
 const curves={};
 for(const key of ['oilLevelFilm','oilQualityFilm','oilTemperatureFilm','oilRpmFilm','filterAirFactor','plugConditionEfficiency','plugGapEfficiency','plugHeatRangeEfficiency','timingEfficiency','timingKnock','temperatureKnock','coolantLevelCooling'])
  curves[key]=curve(raw[key],key);
 curves.coolingBySpeed=curve(raw.coolingBySpeed,'airflow cooling',0,Infinity);
 const plugAppearanceEfficiency=Object.fromEntries(appearances.map(a=>[a,finite(raw.plugAppearanceEfficiency?.[a],a+' efficiency',0,1)]));
 const thermal={};
 for(const key of ['coolantCapacityJPerC','oilCapacityJPerC'])thermal[key]=finite(raw[key],key,1);
 for(const key of ['coolantCoolingWPerC','oilCoolingWPerC','exchangeWPerC','coolantHeatPerNetW','oilHeatPerNetW','coolantHeatPerDragW','oilHeatPerDragW'])thermal[key]=finite(raw[key],key,0);
 return Object.freeze({...raw,...curves,...thermal,plugAppearanceEfficiency:Object.freeze(plugAppearanceEfficiency),unfilteredAirFactor:finite(raw.unfilteredAirFactor,'unfiltered charge factor',0,2)});
}
export function initialEngineEnvironment({service,coolantC,oilC,vehicleId}){
 if(service?.plate!==vehicleId)throw new RangeError('Service belongs to a different vehicle');
 for(const k of ['oilLevel','oilQuality','coolantLevel'])finite(service[k],k,0,1);
 if(typeof service.filter?.installed!=='boolean'||typeof service.sparkPlug?.installed!=='boolean')throw new RangeError('Missing inspected components');
 finite(service.filter.condition,'filter condition',0,1);
 if(service.sparkPlug.installed){
  finite(service.sparkPlug.condition,'saved plug condition',0,1);
  if(!appearances.includes(service.sparkPlug.appearance))throw new RangeError('Unknown plug appearance');
 }
 finite(service.sparkPlug.gapMm,'plug gap',.01,5);finite(service.sparkPlug.heatRange,'plug heat range',1,9);
 finite(service.ignitionTimingOffsetDegrees,'ignition offset',-180,180);
 return {service:JSON.parse(JSON.stringify(service)),coolantC:finite(coolantC,'initial coolant temperature',-100,300),oilC:finite(oilC,'initial oil temperature',-100,300)};
}
export function engineEnvironmentInputs(spec,state,{rpm,ambientC,damageEnabled}){
 const s=state.service,p=s.sparkPlug;
 const oilFilm=at(spec.oilLevelFilm,s.oilLevel)*at(spec.oilQualityFilm,s.oilQuality)*at(spec.oilTemperatureFilm,state.oilC)*at(spec.oilRpmFilm,rpm);
 const airChargeFactor=s.filter.installed?at(spec.filterAirFactor,s.filter.condition):spec.unfilteredAirFactor;
 const combustionEfficiency=p.installed?at(spec.plugConditionEfficiency,p.condition)*at(spec.plugGapEfficiency,p.gapMm)*at(spec.plugHeatRangeEfficiency,p.heatRange)*
  spec.plugAppearanceEfficiency[p.appearance]*at(spec.timingEfficiency,s.ignitionTimingOffsetDegrees):0;
 const knock=clamp(at(spec.timingKnock,s.ignitionTimingOffsetDegrees)+at(spec.temperatureKnock,state.coolantC),0,1);
 return {ambientC,damageEnabled,oilFilm,coolantC:state.coolantC,oilC:state.oilC,airChargeFactor,combustionEfficiency,knock,ignitionAvailable:p.installed};
}
export function advanceEngineEnvironment(spec,state,{ambientC,groundSpeedMps,netPowerW,dragPowerW},dt){
 finite(dt,'engine thermal step',0,.05);finite(ambientC,'ambient temperature',-100,100);
 const s=state.service,airflow=at(spec.coolingBySpeed,Math.abs(groundSpeedMps)),p=Math.max(0,finite(netPowerW,'net engine power')),drag=finite(dragPowerW,'friction power',0);
 let coolantC=state.coolantC+(p*spec.coolantHeatPerNetW+drag*spec.coolantHeatPerDragW)*dt/spec.coolantCapacityJPerC;
 let oilC=state.oilC+(p*spec.oilHeatPerNetW+drag*spec.oilHeatPerDragW)*dt/spec.oilCapacityJPerC;
 // Thermal exchange conserves heat between the two lumped nodes. Fluid
 // quantity affects heat rejection via an explicit fitted response curve.
 const cc=spec.coolantCapacityJPerC,oc=spec.oilCapacityJPerC;
 const mean=(coolantC*cc+oilC*oc)/(cc+oc),delta=(coolantC-oilC)*Math.exp(-spec.exchangeWPerC*(1/cc+1/oc)*dt);
 coolantC=mean+delta*oc/(cc+oc);oilC=mean-delta*cc/(cc+oc);
 coolantC=ambientC+(coolantC-ambientC)*Math.exp(-spec.coolantCoolingWPerC*airflow*at(spec.coolantLevelCooling,s.coolantLevel)*dt/cc);
 oilC=ambientC+(oilC-ambientC)*Math.exp(-spec.oilCoolingWPerC*airflow*dt/oc);
 // Keep out-of-domain temperatures visible as an explicit failure to
 // continue rather than silently clipping a failed cooling model.
 finite(coolantC,'calibrated coolant temperature',-100,350);finite(oilC,'calibrated oil temperature',-100,350);
 return {...state,coolantC,oilC};
}
