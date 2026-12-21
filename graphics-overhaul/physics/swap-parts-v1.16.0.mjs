// AUD supply-only estimates for one engine. Bore and stroke are nominal.
// Block prices use the nearest AU casting where the exact size isn't listed.
// LS 5.3 uses the Aeroflow 4.000″ price reference only.
// https://rocketindustries.com.au/engine-components/engine-components/blocks
// https://www.superformance.com.au/assets/files/Brands/GM%20Performance%202015%20Catalogue.pdf#page=183
// https://www.streetfx.com.au/frpm-6010-a460x-ford-racing-460-siamese-bore-engine-block
// https://rocketindustries.com.au/da31374175-sbf-shp-iron-block-4-000-bore
// https://www.forcedperformancetuning.com.au/product-page/ford-barra-billet-block
// https://www.australiancar.reviews/_pdfs/Ford_FalconUte_BA-I_Specifications_200210.pdf#page=1
// https://jrsperformance.com.au/products/honda-k-series-billet-block
// https://bulletraceengineering.com.au/shop/honda-k-series/
// Coyote uses 4,951 cc Gen 2 geometry and a Gen 3 production block price proxy.
// https://www-performanceparts.app.ford.com/download/instructionsheets/COYOTE_TECH_GUIDE_062819.PDF#page=10
// https://www.streetfx.com.au/frpm-6010-m504vc-ford-racing-2018-gen-3-5.0l-coyote-production-cyli
// Internal set benchmarks. Heads exclude valves, springs and cam gear sold separately.
// https://www.streetfx.com.au/silic547c.std-piston-premium-forged-forged-3.780-in-bore-1.5-x-1
// https://www.streetfx.com.au/ede60665-edelbrock-cylinder-head-bb-ford-performer-460-95cc
// https://australianauto.com.au/products/ford-windsor-bare-alloy-cylinder-heads-185cc-61cc-289-302-351w
// https://jrsperformance.com.au/products/kelford-cams-barra-race-valve-springs
// https://elusiveracing.com.au/product/manley-connecting-rods-honda-acura-k-series-h-beam/
// https://www.modsdirect.com.au/products/256-ta
// https://www.streetdivision.com.au/product/barra-h-beam-connecting-rods-in-production
// https://www.speedparts.com.au/eagle-ford-302-windsor-v8-forged-h-beam-conrod-set
// https://www.manleyperformance.com/wp-content/uploads/2023/10/Connecting-Rods.pdf#page=21
// https://www.wilminkengineparts.com/content_resources/wilmink-performance/Catalogus/Eagle_Catalogue_2022.pdf#page=37
// https://www.streetfx.com.au/mhl930218880

const types={
 block:'Blocks',crankshaft:'Crankshafts',pistons:'Pistons',rods:'Connecting rods',bearings:'Bearings',
 'cylinder-head':'Cylinder heads',cam:'Camshafts','valve-springs':'Valve springs',valvetrain:'Valvetrain',headGasket:'Head gaskets'
};
const strength=(limit,ultimate,fatigue)=>({limit,ultimate,fatigue});
// Each row is [AUD, kg difference from layout baseline, simulation data, specification].
// The engine's base torque curve already includes the matched head and cam.
// Keep the combined change in cylinder filling below 1% at either end.
const motors={
 // Pro Line's 588 listing gives hardware and bore spacing. Allocate roughly 70% of
 // US$105,000 at an assumed A$1.50/US$ to these long-block components, excluding
 // manifold, oil system, accessories and assembly. Separate prices are estimates.
 // Modelled dimensions 4.560″ × 4.500″ give 587.93 ci. The listing doesn't
 // disclose actual bore, stroke or gasket construction. Copper is a 4.9″ proxy.
 // https://www.prolineracing.net/products/plr-ajpe-588-ci-4-9-bs-hemi
 // https://www.prolineracing.net/products/plr-raised-cam-hemi-engine
 // https://images.carid.com/sce-gaskets/items/pdf/sce-gaskets-product-catalog.pdf#page=31
 hemi:{
  line:'Pro Line Hemi 588',layout:'v8',bore:'4.560″',valves:16,
  block:[32300,-19,{pressureMargin:.52},'AJPE billet block','4.9″ bore spacing, 4.560″ bore and 0.650″ raised cam. Bare alloy block.'],
  crankshaft:[10500,8.5,{inertia:1.018},'4.500″ Winberg crank','Billet steel crank with centre counterweights. 4.500″ stroke.'],
  pistons:[4610,1.47,strength(1.38,1.51,.57),'4.560″ Diamond pistons','8 forged pistons with Trend TP1 pins and Total Seal rings.'],
  rods:[3950,.75,strength(1.43,1.56,.72),'8 GRP billet rods','Matched set of eight billet aluminium connecting rods with bolts.'],
  bearings:[860,.11,{drag:.988,...strength(1.31,1.40,.61)},'5-main bearing set','Coated competition shells for 5 main journals and 8 big ends.'],
  'cylinder-head':[28000,9,{low:.999,high:1.003},'AJPE MH8 heads','Bare billet pair for 4.9″ bore centres. Eight valves per head.'],
  cam:[3780,1.45,{low:.996,high:1.004},'Militia roller cam','Tool steel camshaft for the 0.650″ raised cam tunnel.'],
  'valve-springs':[3225,.85,{low:1,high:1.001,drag:1.012},'PSI springs ×16','PSI spring set with Victory 1 titanium retainers and locks.'],
  valvetrain:[22500,2.4,strength(1.41,1.54,.55),'1.062″ valvetrain','Jesel lifters, Manton 3-piece pushrods, Reid rockers and Victory 1 valves.'],
  headGasket:[890,.4,strength(1.45,1.58,.54),'0.062″ copper gaskets','Pair of solid copper head gaskets cut for 4.9″ bore centres.']
 },
 bbf:{
  line:'Ironbark BBF 460',layout:'v8',bore:'4.360″',valves:16,
  block:[8306,26,{pressureMargin:.30},'iron','Siamese bores, 10.322″ deck and four-bolt centre mains.'],
  crankshaft:[2580,6.2,{inertia:1.014},'3.850″'],
  pistons:[1980,.96,strength(1.22,1.31,.71)],
  rods:[1575,1.26,strength(1.23,1.32,.70),'6.605″'],
  bearings:[335,.07,{drag:.995,...strength(1.16,1.22,.78)}],
  'cylinder-head':[4790,4.8,{low:1.002,high:1.001},'95 cc chambers and canted valves.'],
  cam:[685,.38,{low:.999,high:1.003},'262°/270°','0.515″'],
  'valve-springs':[385,.14,{low:1,high:1.001,drag:1.005},125],
  valvetrain:[1675,.54,strength(1.18,1.26,.76),'1.73:1 rockers, lifters and pushrods.'],
  headGasket:[495,.06,strength(1.24,1.32,.70),'0.041″']
 },
 sbf:{
  line:'Ironbark SBF 302W',layout:'v8',bore:'4.000″',valves:16,
  block:[4687,-2,{pressureMargin:.26},'iron','Windsor casting, 8.200″ deck and splayed four-bolt centre mains.'],
  crankshaft:[1845,-1.5,{inertia:.978},'3.000″'],
  pistons:[1480,-.21,strength(1.19,1.26,.74)],
  rods:[1090,-.31,strength(1.20,1.28,.73),'5.090″'],
  bearings:[245,-.04,{drag:.996,...strength(1.14,1.20,.80)}],
  'cylinder-head':[2190,-3,{low:.998,high:1.004},'185 cc intake runners and 61 cc chambers.'],
  cam:[545,-.16,{low:.997,high:1.003},'260°/268°','0.480″'],
  'valve-springs':[310,.05,{low:1,high:1.001,drag:1.004},110],
  valvetrain:[1180,-.14,strength(1.17,1.25,.77),'1.6:1 rockers, lifters and pushrods.'],
  headGasket:[398,.03,strength(1.21,1.30,.73),'0.040″']
 },
 ls:{
  line:'Chev LS 5.3',layout:'v8',bore:'3.780″',valves:16,
  block:[3884,4,{pressureMargin:.24},'iron','Deep-skirt casting with six-bolt mains.'],
  crankshaft:[2150,.3,{inertia:1.004},'3.622″'],
  pistons:[1590,-.13,strength(1.21,1.29,.72)],
  rods:[1240,-.11,strength(1.22,1.31,.71),'6.125″'],
  bearings:[282,-.02,{drag:.996,...strength(1.16,1.23,.77)}],
  'cylinder-head':[2680,-1.5,{low:1.001,high:1.002},'Cathedral ports and small-bore valve spacing.'],
  cam:[635,.06,{low:.998,high:1.003},'258°/266°','0.500″'],
  'valve-springs':[325,.04,{low:1,high:1.002,drag:1.004},115],
  valvetrain:[1220,.05,strength(1.19,1.27,.75),'1.7:1 rockers, roller lifters and pushrods.'],
  headGasket:[345,.02,strength(1.23,1.31,.71),'0.051″']
 },
 barra:{
  line:'Barra 4.0',layout:'i6',bore:'92.26 mm',valves:24,
  block:[17500,-10,{pressureMargin:.38},'billet','6061 aluminium with four-bolt main caps.'],
  crankshaft:[3190,1.8,{inertia:1.011},'99.31 mm'],
  pistons:[1770,.09,strength(1.26,1.35,.67)],
  rods:[1350,.18,strength(1.27,1.36,.66),'153.86 mm'],
  bearings:[325,.03,{drag:.994,...strength(1.20,1.28,.73)}],
  'cylinder-head':[2875,.65,{low:.999,high:1.002},'Twin overhead cams, variable timing and 13.5 mm stud holes.'],
  cam:[1390,.24,{low:.998,high:1.004},'260°/264°','11.5 mm'],
  'valve-springs':[396,.10,{low:1,high:1.002,drag:1.006},100],
  valvetrain:[1480,.08,strength(1.22,1.30,.71),'Roller followers and hydraulic lash adjusters.'],
  headGasket:[265,.02,strength(1.28,1.37,.65),'1.0 mm']
 },
 k24:{
  line:'Hoshin K24 2.4',layout:'i4',bore:'87 mm',valves:16,
  block:[9900,-1,{pressureMargin:.35},'billet','6061 aluminium, four-bolt mains and ductile iron sleeves.'],
  crankshaft:[1990,.92,{inertia:1.007},'99 mm'],
  pistons:[1375,-.08,strength(1.23,1.32,.70)],
  rods:[980,-.19,strength(1.24,1.32,.68),'152 mm'],
  bearings:[235,-.01,{drag:.995,...strength(1.18,1.26,.75)}],
  'cylinder-head':[2290,-.42,{low:.998,high:1.003},'Twin overhead cams, VTEC and 14 mm stud holes.'],
  cam:[1560,.12,{low:.996,high:1.004},'270°/266°','12.5 mm'],
  'valve-springs':[445,.06,{low:1,high:1.002,drag:1.005},80],
  valvetrain:[1170,-.09,strength(1.24,1.32,.69),'VTEC rocker assemblies and lash adjusters.'],
  headGasket:[189,.01,strength(1.25,1.33,.69),'0.8 mm']
 },
 coyote:{
  line:'Coyote 5.0',layout:'v8',bore:'92.2 mm',valves:32,
  block:[3622,-27,{pressureMargin:.12},'alloy','Gen 2 aluminium casting with iron liners and cross-bolted mains.'],
  crankshaft:[1980,-.82,{inertia:.989},'92.7 mm'],
  pistons:[1875,-.29,strength(1.22,1.30,.71)],
  rods:[1545,-.16,strength(1.23,1.31,.70),'5.933″'],
  bearings:[349,-.02,{drag:.994,...strength(1.17,1.25,.76)}],
  'cylinder-head':[4890,7.5,{low:.999,high:1.003},'Gen 2 ports with independent intake and exhaust timing.'],
  cam:[2658,5.8,{low:.995,high:1.004},'270°/270°','13.5 mm'],
  'valve-springs':[775,.52,{low:1,high:1.002,drag:1.006},80],
  valvetrain:[2145,.75,strength(1.23,1.31,.70),'Roller followers and hydraulic lash adjusters.'],
  headGasket:[465,.04,strength(1.24,1.33,.70),'1.0 mm']
 }
};

// Keep old 5.3 receipts and matching service parts resolvable.
motors.ls60={...motors.ls,line:'Chev LS 6.0 billet',bore:'4.000″',
 block:[16800,-18,{pressureMargin:.52},'billet aluminium','4.000″ bore · 3.622″ stroke. Requires matching LS 6.0 internals.'],
 'cylinder-head':[3190,-1.5,{low:1.001,high:1.002},'CNC ports for the 4.000″ bore.']};
function offers([motor,spec]){
 const {line,layout,bore,valves}=spec;
 const cylinders=Number(layout[1]),banks=layout==='v8'?2:1;
 const cams=valves===cylinders*2?1:banks*2;
 const mains=banks===2?5:cylinders+1;
 const fitmentModelIds=motor==='k24'?['01','02','03']:['01','02'];
 function part(slot,title,description){
  const id='mm12_raceworks_'+motor+'_'+slot;
  const [price,massDelta,physics]=spec[slot];
  const componentType=({cam:'cams',headGasket:'head-gasket'})[slot]??slot;
  return {id,partId:id,revision:'mm12',retail:true,factory:false,enabled:true,initialCondition:100,
   shopId:'raceworks',brand:'C&S',line,name:'C&S '+line+' · '+title,price,description,
   family:slot,slot,type:types[slot],componentType,category:slot==='headGasket'?'Consumables':'Engine',
   group:['block','crankshaft','pistons','rods','bearings'].includes(slot)?'Short block':'Cylinder head',
   fitmentModelIds,fitmentTransmissions:['automatic','manual'],layout,requiredMotor:motor,
   ...(slot==='block'?{blockMotor:motor}:{}),massDelta,physics};
 }
 // Pro Mod hardware has its own titles and descriptions in each row.
 if(motor==='hemi')return Object.keys(types).map(slot=>part(slot,spec[slot][3],spec[slot][4]));
 return [
  part('block',bore+' '+spec.block[3]+' block',spec.block[4]+' Bare block.'),
  part('crankshaft',spec.crankshaft[3]+' crankshaft','Balanced 4340 steel forging. Standard stroke.'),
  part('pistons',bore+' forged pistons',cylinders+' forged 2618 pistons with pins, locks and rings. Standard compression.'),
  part('rods',spec.rods[3]+' H-beam rods',cylinders+' forged 4340 rods with bolts. Length measured centre to centre.'),
  part('bearings',mains+'-main bearing set','Coated tri-metal shells for '+mains+' mains and '+cylinders+' big ends. Standard size.'),
  part('cylinder-head',valves+'V alloy '+(banks===2?'heads':'head'),(banks===2?'Bare pair. ':'Bare head. ')+spec['cylinder-head'][3]),
  part('cam',spec.cam[3]+(cams===1?' camshaft':' cams'),cams+' shaft'+(cams===1?'':'s')+'. Advertised duration, '+spec.cam[4]+' intake valve lift.'),
  part('valve-springs',spec['valve-springs'][3]+' lb springs',valves+' valve springs with retainers and locks. Load at installed height.'),
  part('valvetrain',valves+'V valvetrain',valves+' stainless valves. '+spec.valvetrain[3]),
  part('headGasket',spec.headGasket[3]+' MLS '+(banks===2?'gaskets':'gasket'),(banks===2?'Pair of head gaskets':'Single head gasket')+' for '+bore+' bores. Size is compressed thickness.')
 ];
}
export const swapParts=Object.entries(motors).flatMap(offers);
