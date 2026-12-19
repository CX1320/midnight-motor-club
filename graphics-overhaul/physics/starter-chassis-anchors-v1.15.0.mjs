import {selectData} from './showroom-v1.15.0.mjs';
// Published Australian variant dimensions, NOT complete calibrated
// suspension data. Kerb weights exclude driver; vehicle build mass must
// account for driver, actual fuel, physical components and any upgrades.
// Never treat overall vehicle height as CG height or guess corner weights.
const make=(x)=>Object.freeze({...x,dimensionsM:Object.freeze(x.dimensionsM),kerbMassKg:Object.freeze(x.kerbMassKg),sources:Object.freeze(x.sources)});
export const STARTER_CHASSIS_ANCHORS=Object.freeze({
 ...selectData('chassis'),
 '01':make({
  dimensionsM:{length:4.891,width:1.842,height:1.450,wheelbase:2.788,frontTrack:1.569,rearTrack:1.587},
  // Manual listing reports tare 1491 kg and kerb 1471 kg (inconsistent).
  // Retain the source and unresolved field rather than swap numbers.
  kerbMassKg:{manual:null,automatic:1499},
  publishedManualMassConflict:'Carsales VX 3.8 5-speed sedan: tare 1491, kerb 1471; verify before use',
  publishedAutoMassNote:'RedBook labels both tare and kerb 1499; fuel reference requires verification',
  sources:['https://www.redbook.com.au/cars/details/2001-holden-commodore-executive-vx-auto/SPOT-ITM-231936/','https://www.carsales.com.au/research/holden/commodore/2001/executive/e853f54b-902c-4af3-ad60-9e4fd9396ca2/']
 }),
 '02':make({
  dimensionsM:{length:4.185,width:1.610,height:1.395,wheelbase:2.4,frontTrack:null,rearTrack:null},
  kerbMassKg:{manual:910,automatic:910},
  publishedMassNote:'CarsGuide lists identical 910 kg for each transmission; independently verify scale weights. Track-width fields in that source are malformed.',
  sources:['https://www.carsguide.com.au/toyota/corolla/price/1982/xx?id=IFFT','https://www.carsguide.com.au/toyota/corolla/price/1982/xx?id=LFFT']
 }),
 '03':make({
  dimensionsM:{length:4.103,width:1.620,height:1.394,wheelbase:2.400,frontTrack:1.420,rearTrack:1.410},
  kerbMassKg:{manual:961,automatic:988},
  sources:['https://www.redbook.com.au/cars/details/1999-hyundai-excel-sprint-twin-cam-manual/SPOT-ITM-236720/','https://www.redbook.com.au/cars/details/1999-hyundai-excel-sprint-twin-cam-auto/SPOT-ITM-236721?Cr=2']
 })
});
