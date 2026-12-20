import {validOffset} from './ignition-range-v1.16.7.mjs';
// Adapter for the existing V1.3.28 account-backed workshop data.
// Never confuse quantity with condition, missing components with dirty
// components, or an unreadable record with factory condition.
const appearances=['normal','carbon-fouled','oil-fouled','overheated','worn','ash-fouled'];
const percent=(v,name)=>{
 if(!Number.isInteger(v)||v<0||v>100)throw Error('Unverified '+name);
 return v/100;
};
export function normalizeServiceInputs(plate,inspection,plugSettings,timingOffset){
 if(!/^[A-Z]{3}-[0-9]{3}$/.test(plate))throw Error('Unverified vehicle registration');
 const filter=inspection?.filter,plug=inspection?.sparkPlug;
 if(typeof filter?.installed!=='boolean'||typeof plug?.installed!=='boolean')throw Error('Unverified filter or plugs');
 const oilLevel=percent(inspection.oilPercent,'oil level'),oilQuality=percent(inspection.oilCondition,'oil condition');
 const coolantLevel=percent(inspection.coolantPercent,'coolant level');
 const filterCondition=percent(filter.condition,'filter condition');
 if(!filter.installed&&filterCondition!==0)throw Error('Inconsistent filter condition');
 if(plug.installed?!appearances.includes(plug.appearance):plug.appearance!=='')throw Error('Unverified plug appearance');
 // The existing account inspection currently omits numeric plug wear.
 // Preserve missing data explicitly; a future adapter will expose it.
 const plugCondition=plug.condition===undefined?null:percent(plug.condition,'plug condition');
 if(!plug.installed&&plugCondition!==null&&plugCondition!==0)throw Error('Inconsistent plug condition');
 const gap=plugSettings?.gap,heatRange=plugSettings?.heatRange;
 if(!Number.isInteger(gap)||gap<40||gap>150||gap%5!==0||!Number.isInteger(heatRange)||heatRange<1||heatRange>9)throw Error('Unverified plug settings');
 if(!validOffset(timingOffset))throw Error('Unverified ignition timing offset');
 return Object.freeze({plate,oilLevel,oilQuality,coolantLevel,
  filter:Object.freeze({installed:filter.installed,condition:filterCondition}),
  sparkPlug:Object.freeze({installed:plug.installed,appearance:plug.appearance,condition:plugCondition,gapMm:gap/100,heatRange}),
  ignitionTimingOffsetDegrees:timingOffset,ignitionAvailable:plug.installed,
  needsWearData:plugCondition===null});
}
// Server-backed load at staging, not the cached garage UI. Read again on
// every new run; a failed read blocks calibration rather than granting stock.
export async function loadServiceInputs(account){
 const before=await account.ensureStarterVehicle();
 await Promise.all([account.loadOilService(),account.loadServiceComponents()]);
 const [settings,offset]=await Promise.all([account.loadPlugSettings(),account.loadTiming()]);
 const after=await account.ensureStarterVehicle();
 if(before.plate!==after.plate||before.modelId!==after.modelId)throw Error('Vehicle changed during inspection');
 return normalizeServiceInputs(before.plate,account.getVehicleInspection(before.plate),settings,offset);
}
