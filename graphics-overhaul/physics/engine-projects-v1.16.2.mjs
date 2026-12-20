import {STARTER_SPECS} from './starter-specs-v1.16.2.mjs';
import {cutMotors,allCars} from './showroom-v1.16.2.mjs';
import {PART_TOTES} from './part-catalog.mjs';
// Game tuning targets, not specifications for a particular production year.
// New OEM assemblies have their own IDs, separate from restorations,
// used imports and a car's original engine. Prices are MMC balance values.
const prices=[4800,2400,2900,8900,13400,4900,4400,9200,12800,15500,4600,2800,10500,8600,11900,3200,11000];
export const factoryMotors=Object.fromEntries(allCars.map(c=>{
 const spec=STARTER_SPECS[c.id],e=spec.engine,i=Number(c.id)-1;
 const estimate=c.estimate??{};
 const layout=c.layout??(i===0?'v6':'i4');
 const name=c.name.replace(/^\d{4} /,''),make=c.make??name.split(' ')[0];
 const code=e.code.split(' · ')[0],source=name.slice(make.length+1);
 return ['oem'+c.id,{...e,name:make+' '+code+' · '+source,code,make,source,model:c.id,drive:spec.drive,
  layout:c.id==='17'?'Boxer four':({v6:'V6',v8:'V8',i4:'Inline four',i6:'Straight six',rotary:'Twin rotor'})[layout],family:layout,
  price:prices[i],engineMass:estimate.engineMass??[175,95,110][i],idle:estimate.idle??[700,850,800][i],
  shift:estimate.shift??[5200,5500,6000][i],cut:estimate.cut??[5900,6500,6500][i],
  inertia:i===0?.28:c.starter?.16:Math.max(.14,e.displacementCc*.000068),
  torqueNm:e.torqueNm??95,torqueRpm:e.torqueRpm??3600}];
}));
export const factoryField=key=>Object.fromEntries(Object.entries(factoryMotors).map(([id,c])=>[id,c[key]]));
export const MOTORS=Object.freeze({
 ...cutMotors,...factoryMotors,
 ls60:{name:'LS 6.0 billet',layout:'V8',displacementCc:5967,powerKW:300,powerRpm:6000,torqueNm:540,torqueRpm:4400,engineMass:202,inertia:.33,idle:800,shift:6400,cut:6800},
 ls:{name:'LS 5.3',layout:'V8',displacementCc:5328,powerKW:240,powerRpm:5300,torqueNm:455,torqueRpm:4000,engineMass:205,inertia:.32,idle:750,shift:5700,cut:6100},
 coyote:{name:'Coyote 5.0',layout:'V8',displacementCc:4951,powerKW:310,powerRpm:6500,torqueNm:530,torqueRpm:4500,engineMass:200,inertia:.29,idle:800,shift:6900,cut:7300},
 barra:{name:'Barra 4.0',layout:'Straight six',displacementCc:3984,powerKW:195,powerRpm:5250,torqueNm:391,torqueRpm:3250,engineMass:220,inertia:.30,idle:750,shift:5550,cut:6000},
 k24:{name:'K24 2.4',layout:'Inline four',displacementCc:2354,powerKW:150,powerRpm:6800,torqueNm:225,torqueRpm:4500,engineMass:145,inertia:.18,idle:850,shift:7000,cut:7400},
 // PLR AJPE 4.9″ raised-cam billet Hemi, MH8 heads. Output is an estimated unboosted
 // crank calibration. The actual race engine is designed for external boost.
 // https://www.prolineracing.net/products/plr-ajpe-588-ci-4-9-bs-hemi
 hemi:{name:'Pro Line 588 Hemi',layout:'V8',displacementCc:9636,powerKW:760,powerRpm:8100,torqueNm:970,torqueRpm:6400,engineMass:265,inertia:.39,idle:1150,shift:8500,cut:9200},
 // Period advertised gross Ford crank outputs. All assembly masses, inertia and RPM limits are estimates.
 // https://www.automobile-catalog.com/car/1969/1410920/lincoln_continental_sedan.html
 bbf:{name:'Ford 460',layout:'V8',displacementCc:7538,powerKW:272,powerRpm:4600,torqueNm:678,torqueRpm:2800,engineMass:305,inertia:.47,idle:700,shift:5000,cut:5600},
 // https://www.ford-torino.de/en/facts-figures/engine-overview/
 sbf:{name:'Ford 302 Windsor',layout:'V8',displacementCc:4942,powerKW:164,powerRpm:4600,torqueNm:407,torqueRpm:2600,engineMass:210,inertia:.30,idle:750,shift:5200,cut:5900}
});
export const PART_LABELS=Object.freeze({
 block:'Engine block',crankshaft:'Crankshaft',pistons:'Piston set',rods:'Connecting rods',bearings:'Bearing set',
 'cylinder-head':'Cylinder head set',cams:'Camshaft set','valve-springs':'Valve springs',valvetrain:'Valvetrain',
 radiator:'Radiator','engine-cooling':'Cooling system'
});
export const COMPONENTS=Object.freeze(PART_TOTES.find(t=>t.id==='engine').types.filter(t=>t!=='complete-engine'));
// Only these motors are assembled from salvage. Retail blocks never enter the draw.
const salvageIds=['ls','coyote','barra','k24'];
export const SETS=Object.freeze(Object.fromEntries([...salvageIds,...Object.keys(cutMotors),...Object.keys(factoryMotors)].map(id=>[id,COMPONENTS.map(k=>id+'/'+k)])));
export const ALL=Object.freeze(Object.values(SETS).flat());
export const pileParts=salvageIds.flatMap(k=>SETS[k]);
export const count=(parts,id)=>Object.hasOwn(SETS,id)?SETS[id].filter(p=>parts.includes(p)).length:0;
export const complete=(parts,id)=>Object.hasOwn(SETS,id)&&count(parts,id)===COMPONENTS.length;
export const discoveries=parts=>Object.keys(SETS).filter(id=>count(parts,id)>0);
export const HOLD_MS=30000;
export function drawPart(parts,random=Math.random){
 const pool=pileParts.filter(p=>!parts.includes(p));
 return pool.length?pool[Math.floor(random()*pool.length)]:null;
}
