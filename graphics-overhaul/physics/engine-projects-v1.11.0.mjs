import {PART_TOTES} from './part-catalog.mjs';
// Game tuning targets, not specifications for a particular production year.
export const MOTORS=Object.freeze({
 ls:{name:'LS 5.3',layout:'V8',displacementCc:5328,powerKW:240,powerRpm:5300,torqueNm:455,torqueRpm:4000,engineMass:205,inertia:.32,idle:750,shift:5700,cut:6100},
 coyote:{name:'Coyote 5.0',layout:'V8',displacementCc:4951,powerKW:310,powerRpm:6500,torqueNm:530,torqueRpm:4500,engineMass:200,inertia:.29,idle:800,shift:6900,cut:7300},
 barra:{name:'Barra 4.0',layout:'Straight six',displacementCc:3984,powerKW:195,powerRpm:5250,torqueNm:391,torqueRpm:3250,engineMass:220,inertia:.30,idle:750,shift:5550,cut:6000},
 k24:{name:'K24 2.4',layout:'Inline four',displacementCc:2354,powerKW:150,powerRpm:6800,torqueNm:225,torqueRpm:4500,engineMass:145,inertia:.18,idle:850,shift:7000,cut:7400}
});
export const PART_LABELS=Object.freeze({
 block:'Engine block',crankshaft:'Crankshaft',pistons:'Piston set',rods:'Connecting rods',bearings:'Bearing set',
 'cylinder-head':'Cylinder head set',cams:'Camshaft set','valve-springs':'Valve springs',valvetrain:'Valvetrain',
 radiator:'Radiator','engine-cooling':'Cooling system'
});
export const COMPONENTS=Object.freeze(PART_TOTES.find(t=>t.id==='engine').types.filter(t=>t!=='complete-engine'));
export const SETS=Object.freeze(Object.fromEntries(Object.keys(MOTORS).map(id=>[id,COMPONENTS.map(k=>id+'/'+k)])));
export const ALL=Object.freeze(Object.values(SETS).flat());
export const count=(parts,id)=>SETS[id].filter(p=>parts.includes(p)).length;
export const complete=(parts,id)=>Object.hasOwn(MOTORS,id)&&count(parts,id)===COMPONENTS.length;
export const discoveries=parts=>Object.keys(MOTORS).filter(id=>count(parts,id)>0);
export const HOLD_MS=30000;
export function drawPart(parts,random=Math.random){
 const pool=ALL.filter(p=>!parts.includes(p));
 return pool.length?pool[Math.floor(random()*pool.length)]:null;
}
