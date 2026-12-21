import {modelNames} from './model-names-v1.16.26.mjs';
import {selectData} from './showroom-v1.16.3.mjs';
// Source-backed specification anchors. "null" means NOT verified yet;
// never silently substitute a guessed factory value. Curves and mechanical
// calibration are intentionally not commissioned until researched.
const transmission=(name,ratios,finalDrive,reverseRatio,confidence='confirmed')=>Object.freeze({name,ratios:ratios?Object.freeze(ratios):null,finalDrive,reverseRatio,confidence});
const engine=(code,displacementCc,powerKW,powerRpm,torqueNm,torqueRpm,limiter)=>Object.freeze({code,displacementCc,powerKW,powerRpm,torqueNm,torqueRpm,limiter:Object.freeze(limiter)});
export const STARTER_SPECS=Object.freeze({
 ...selectData('spec'),
 '01':Object.freeze({
  model:modelNames['01'],reference:'Australian 2001 VX 3.8 V6 sedan',drive:'RWD',
  engine:engine('L36 Ecotec',3791,152,5200,305,3600,{type:'factory ECU',cutRpm:null,resumeRpm:null,status:'verify calibration'}),
  manual:transmission('Getrag M35 5-speed',[3.829,2.199,1.401,1,0.809],3.08,3.456),
  automatic:transmission('GM 4L60-E 4-speed',[3.059,1.625,1,0.696],3.08,2.294),
  tyre:'205/65 R15'
 }),
 '02':Object.freeze({
  model:modelNames['02'],reference:'Australian 1982 KE70 4K-C, 5-speed available in XX / 3-speed auto',drive:'RWD',
  engine:engine('4K-C',1290,47,5400,null,null,{type:'carburettor / mechanical ignition',cutRpm:null,resumeRpm:null,status:'verify absence of factory limiter'}),
  manual:transmission('K50 5-speed',[3.789,2.220,1.435,1,0.865],null,4.316,'gear ratios verified; final drive pending'),
  automatic:transmission('3-speed automatic',null,null,null,'gear count verified; ratios and final drive pending'),
  tyre:null
 }),
 '03':Object.freeze({
  model:modelNames['03'],reference:'Australian 1999 Sprint Twin Cam hatch',drive:'FWD',
  engine:engine('G4FK DOHC',1495,74,6000,134,4000,{type:'factory ECU',cutRpm:null,resumeRpm:null,status:'verify calibration'}),
  manual:transmission('Factory 5-speed',[3.615,2.053,1.370,1.031,0.838],3.842,3.250),
  automatic:transmission('A4AF2 4-speed',[2.846,1.581,1,0.685],null,2.176,'gear ratios verified for A4AF2; Australian DOHC final drive pending'),
  tyre:'175/70 R13'
 })
});
export function getStarterSpec(id,kind){
 const car=STARTER_SPECS[id];
 if(!car||!['manual','automatic'].includes(kind))throw new RangeError('Invalid starter or transmission');
 return {car,transmission:car[kind]};
}
export function factoryAnchorsComplete(id,kind){
 const {car,transmission}=getStarterSpec(id,kind);
 // Factory data collection is not a calibrated engine yet. Unknown
 // values prevent pretending a completed factory powertrain exists.
 return transmission.ratios!==null&&transmission.finalDrive!==null&&transmission.reverseRatio!==null&&car.engine.torqueNm!==null&&car.engine.limiter.status==='verified'&&car.tyre!==null;
}
