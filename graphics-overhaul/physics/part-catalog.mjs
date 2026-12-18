// Owner-approved nine fixed physical tote positions. Keys are stable,
// upgrade variants are data, and the component families stay manageable.
const tote=(slot,id,name,label,types)=>Object.freeze({slot,id,name,label,types:Object.freeze(types)});
export const PART_TOTES=Object.freeze([
 tote(1,'consumables','Consumables','SERVICE',['oil','coolant','air-filter','spark-plugs','head-gasket','oil-filter','fuel-filter','other-service']),
 tote(2,'engine','Engine','ENGINE',['complete-engine','block','crankshaft','pistons','rods','bearings','cylinder-head','cams','valve-springs','valvetrain','radiator','engine-cooling']),
 tote(3,'induction-fuel-exhaust','Intake, Fuel & Exhaust','AIR/FUEL',['intake','fuel-pump','injectors','turbo','supercharger','intercooler','exhaust','nitrous-kit','fuel-system','ignition','boost-control']),
 tote(4,'transmission','Transmission','GEARBOX',['gearbox','clutch','torque-converter','flywheel']),
 tote(5,'driveline','Driveline','DRIVELINE',['differential','driveshaft','axles','cv-shafts']),
 tote(6,'suspension-steering','Suspension & Steering','SUSPENSION',['springs','shocks','control-arms','steering-assembly','suspension-kit']),
 tote(7,'wheels-tyres','Wheels & Tyres','WHEELS',['rims','tyres']),
 tote(8,'brakes','Brakes','BRAKES',['front-brakes','rear-brakes','brake-assembly']),
 tote(9,'body-safety','Body & Safety','BODY',['bumpers','body-panels','wings','roll-cage','parachutes','wheelie-bars','chute-auto-release','safety-equipment','body-accessory'])
]);
const byType=new Map(PART_TOTES.flatMap(t=>t.types.map(k=>[k,t])));
export function toteForComponent(component){return byType.get(component)??null;}
// Existing inventory type names map to the approved grouped component
// families. Additional legacy subtypes remain visible; they are not new
// mandatory small replaceable parts. Unknown records must not disappear.
const norm=s=>typeof s==='string'?s.toLowerCase().trim():'';
const alias={};
const groups={
 'oil':['engine oil','oil','oils','gear oil','brake fluid','transmission fluid','power steering fluid'],
 'oil-filter':['oil filters'],'fuel-filter':['fuel filters'],'coolant':['coolant'],'air-filter':['air filters'],'spark-plugs':['spark plugs'],'head-gasket':['head gaskets','gaskets'],'other-service':['other service items'],
 'complete-engine':['complete engines'],'block':['blocks'],'crankshaft':['crankshafts'],'pistons':['pistons'],'rods':['connecting rods'],'bearings':['bearings'],'cylinder-head':['cylinder heads'],'cams':['camshafts'],'valve-springs':['valve springs'],'valvetrain':['valvetrain'],
 'radiator':['radiators'],'engine-cooling':['fans','oil coolers','water pumps','hoses'],
 'intake':['intake manifolds','throttle bodies'],'fuel-pump':['fuel pumps'],'injectors':['injectors'],'fuel-system':['fuel rails','regulators','carburettors','fuel tanks'],
 'ignition':['ecus','ignition coils','wiring','gauges','sensors'],'turbo':['turbochargers'],'supercharger':['superchargers'],'intercooler':['intercoolers'],'boost-control':['boost control'],
 'exhaust':['headers','manifolds','downpipes','catalytic converters','mufflers','piping'],'nitrous-kit':['nitrous kits','nitrous bottles','nitrous jets','nitrous solenoids'],
 'gearbox':['gearboxes'],'clutch':['clutches'],'torque-converter':['torque converters'],'flywheel':['flywheels'],
 'differential':['differentials'],'driveshaft':['driveshafts'],'axles':['axles'],'cv-shafts':['cv shafts','cv axles'],
 'springs':['springs'],'shocks':['dampers','shocks'],'control-arms':['control arms'],'steering-assembly':['steering'],'suspension-kit':['coilovers','sway bars','bushes'],
 'rims':['wheels','rims'],'tyres':['street tyres','drag tyres','other tyres','tyres'],'brake-assembly':['rotors','calipers','pads','brake lines','master cylinders','brake assemblies'],
 'body-panels':['body panels','body kits'],'bumpers':['bumpers'],'wings':['wings'],'roll-cage':['roll cages'],'parachutes':['parachutes'],'wheelie-bars':['wheelie bars'],'chute-auto-release':['automatic chute release'],
 'safety-equipment':['harnesses','fire systems'],'body-accessory':['seats','interior trim','accessories']
};
for(const [k,values] of Object.entries(groups))for(const v of values)alias[v]=k;
export function classifyInventoryPart(part){
 const type=norm(part?.type);
 const key=part?.componentType??(type==='fluid'||type==='fluids'?alias[norm(part.fluidKind)]??'other-service':alias[type]??null);
 const tote=toteForComponent(key);
 return tote?{...part,componentType:key,toteId:tote.id,category:tote.name}:null;
}
export function groupToteInventory(items){
 const grouped=new Map(PART_TOTES.map(t=>[t.id,[]])),unclassified=[];
 for(const item of items){
  if(item?.quantity===0)continue;
  const normalized=classifyInventoryPart(item);
  if(normalized)grouped.get(normalized.toteId).push(normalized);else unclassified.push(item);
 }
 return {totes:PART_TOTES.filter(t=>grouped.get(t.id).length).map(t=>({...t,items:grouped.get(t.id)})),unclassified};
}

// Bridge a published catalog revision to the existing vehicle build contract.
// Catalog identity is immutable; the shop display tote is NOT a fitment slot.
// A shop offer with incomplete engineering data is never race-ready.
export function catalogPartForBuild(entry){
 const {catalogId:id,fitmentCategory:category,fitments,massAtMounts,physics,service}=entry??{};
 const token=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9_.:-]*$/.test(v);
 if(!token(id)||!token(entry?.revision)||!token(category)||!toteForComponent(entry?.componentType)||
  !Array.isArray(fitments)||!fitments.length||!fitments.every(f=>token(f?.platformId)&&token(f?.slot)&&(!f.variantIds||Array.isArray(f.variantIds)&&f.variantIds.length&&f.variantIds.every(token)))||
  !Array.isArray(massAtMounts)||!massAtMounts.length||!physics||typeof physics!=='object'||!service||typeof service!=='object')
  throw new RangeError('Missing catalog engineering definition: '+id);
 if(toteForComponent(entry.componentType).id!==entry.toteId)throw new RangeError('Catalog tote mismatch');
 return JSON.parse(JSON.stringify({id,partId:entry.partId,revision:entry.revision,name:entry.name,category,componentType:entry.componentType,
  available:entry.enabled===true,price:entry.price,fitments,massAtMounts,physics,service,structural:entry.structural===true}));
}
