// Supplier is separate from the maker and the immutable player receipt.
const departments={
 crankshaft:'vanta',rods:'vanta',pistons:'overpass',bearings:'overpass',headGasket:'overpass',
 'cylinder-head':'rookline',cam:'rookline','valve-springs':'rookline',valvetrain:'rookline'
};
export const tyreShops=new Map([
 ['26 × 9.5 R15','vanta'],['26 × 9-15','vanta'],
 ['28 × 11.5 R15','overpass'],['28 × 10.5-15','overpass'],
 ['28 × 12.5 R15','rookline'],['30 × 12.5 R15','rookline'],['31 × 14-15','rookline'],
 ['30 × 13.5 R15','raceworks'],['32 × 14-15','raceworks']
]);
export function supplier(p){
 if(p.house)return p.shopId;
 if(p.adderKind)return {turbo:'overpass',supercharger:'rookline',nitrous:'raceworks'}[p.adderKind];
 if(p.dragUse)return tyreShops.get(p.size);
 if(p.requiredMotor==='hemi'&&departments[p.slot])return departments[p.slot];
 return p.shopId;
}
export function jobSupplier(item){
 if(item.slot==='tubs')return item.level===2?'vanta':'overpass';
 if(item.slot==='autoRatios')return item.preset?'overpass':'raceworks';
 return ({
  stallRpm:'vanta',diffRatio:'raceworks',
  coupling:'overpass',boostRamp:'overpass',squat:'overpass',
  slipper:'vanta',biteDelay:'vanta',twoStep:'rookline',launchBoost:'overpass',manualRatios:'raceworks',transLaunch:'rookline',lockup:'rookline',boostMode:'overpass',antiLag:'overpass'
 })[item.slot]??'raceworks';
}
export const guide={
 vanta:'Vanta · 588 cranks & rods · mini tubs · clutch slipper & stall',
 overpass:'Overpass · 588 pistons, bearings & gaskets · big tubs · ECU boost control',
 rookline:'Rookline · 588 heads & valvetrain · transbrake & two-step',
 raceworks:'C&S · Pro Mod chassis · custom gear ratios & final drive · race shifts · aero'
};
import {jets} from './cs-hardware-v1.16.3.mjs';
const pitches={
 block:'A stout casting for the day the factory bottom end starts to look nervous.',
 crankshaft:'Balanced for the long pull. A favourite with the late-shift crowd.',
 pistons:'Forged crowns for hot nights and hard launches. Keep an ear out for knock.',
 rods:'A little extra meat in the beam for the serious end of the rev range.',
 bearings:'A smooth surface for a busy crank. Fresh oil still earns its keep.',
 'cylinder-head':'Port work for engines that like to breathe up top.',
 cam:'A profile for drivers who like to hang onto a gear.',
 'valve-springs':'Keep the valves following the cam when the needle climbs.',
 valvetrain:'Light hardware for a busy top end.',
 radiator:'A deeper core for those back-to-back passes.',
 'engine-cooling':'Keeps coolant moving when the motor gets busy.',
 headGasket:'A tighter seal for hard pulls. Watch the temperature gauge.',
 coupler:'Built for a harder hit off the line. Give the tyres a chance to catch up.'
};
const code=s=>s?.replace?.(/\b(\d+)\s*hp\b/gi,(_,n)=>'Series '+(jets.includes(+n)?String(jets.indexOf(+n)+1).padStart(2,'0'):String.fromCharCode(65+Math.floor(Math.log2(+n)))));
// Keep sizes, ratios, fitment and real control settings. Output belongs on the dyno.
export function shopCopy(p){
 const item={...p};
 for(const k of ['name','description','spec','kitName','line'])if(typeof p[k]==='string')item[k]=code(p[k]);
 if(p.slot==='jet')item.description='A matched jet set for the bottle. Requires a solenoid, nozzle and wiring.';
 else if(p.requiredMotor==='hemi'&&p.slot==='block')item.description='Bare 588. Remove the engine first. Rotating parts at Vanta, pistons and seals at Overpass, top end at Rookline.';
 else if(p.slot&&pitches[p.slot]&&(p.requiredMotor==='hemi'||/\d+%|stress|load margin/i.test(p.description)))item.description=(p.requiredMotor==='hemi'?'588 only. ':'')+pitches[p.slot];
 if(p.kitLead&&p.kitId?.includes('_588_')){
  const note=p.kitId.startsWith('step17_')?'Quick to wake up between shifts.':'Leave room for these twins to wind up.';
  item.description='588 only. '+note+' Open the six-piece kit.';
 }
 if(!p.house&&p.slot==="gearbox"&&!p.factory&&p.transmission==='automatic')item.description='Transbrake included. Choose D or M to call each shift yourself.';
 return item;
}
