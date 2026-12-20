// House lines fill compatible hardware slots. Kits, consumables, fabrication
// jobs and electronic tune settings stay with their specialist counters.
const copy={
 block:['Thin skirt casting for lighter builds.','Deep skirt casting with extra webbing.'],
 crankshaft:['Light counterweights help it pick up revs.','Heavier counterweights smooth the hit.'],
 pistons:['Light skirts suit frequent short pulls.','Thick crowns for hard cylinder loads.'],
 rods:['Trim I-beams for repeated runs.','Chunky beams for a big hit.'],
 bearings:['Low drag shells for a free spinning bottom end.','Heavy duty shells for sustained load.'],
 'cylinder-head':['Small ports keep air moving off the line.','Larger ports favour the top of the tach.'],
 cam:['Short overlap for a tidy idle and early pull.','Longer duration trades idle quality for revs.'],
 'valve-springs':['Light seat pressure keeps friction down.','Firm springs keep the valves under control at speed.'],
 valvetrain:['Light gear for repeated pulls.','Heavy retainers for brief trips high on the tach.'],
 headGasket:['Coated layers for repeated heat cycles.','Reinforced fire rings for high pressure.'],
 radiator:['Light core saves nose weight.','Thicker core sheds more heat between passes.'],
 'engine-cooling':['Low drag impeller frees up the drive.','High flow pump works harder when hot.'],
 intake:['Long runners suit early torque.','Short runners open up at higher revs.'],
 exhaust:['Narrow primaries keep gas speed up.','Wide collectors suit a hard top end.'],
 gearbox:['Quick shifts and light rotating gear.','Heavier internals for hard launches.'],
 diff:['Tall gearing carries each gear further.','Short gearing for a stronger hit.'],
 tyres:['Street compound for rough asphalt.','Softer compound for a prepared strip.'],
};
function pair(slot,auto){
 if(slot==='coupler')return auto?['Tight converter for an early push.','Loose converter lets the engine wind up.']:['Firm clamp for a quick bite.','Extra thermal mass for a longer slip.'];
 if(slot.endsWith('springs')&&slot!=='valve-springs')return ['Soft pair allows more pitch.','Firm pair limits squat and dive.'];
 if(slot.endsWith('shocks'))return ['Free compression with firm rebound.','Firm compression with a quicker return.'];
 return copy[slot]??['Early bite on a cold stop.','Heat resistant pads for repeated stops.'];
}
function spec(slot,auto,b,k){
 const strength=b?{limit:1.17+k,ultimate:1.25+k,fatigue:.87}:{limit:1.085+k,ultimate:1.12+k,fatigue:.69};
 switch(slot){
 case 'block':return {pressureMargin:(b?.25:.105)+k};
 case 'crankshaft':return {inertia:(b?1.045:.95)+k};
 case 'bearings':return {...strength,drag:b?.997:.96};
 case 'rods':case 'pistons':case 'headGasket':case 'valvetrain':return strength;
 case 'cam':case 'intake':case 'exhaust':case 'cylinder-head':return b?{low:.954+k,high:1.056+k}:{low:1.029+k,high:.981+k};
 case 'valve-springs':return b?{low:.992,high:1.017+k,drag:1.023}:{low:1.003,high:.995+k,drag:.99};
 case 'radiator':case 'engine-cooling':return {cooling:(b?1.2:1.065)+k,drag:b?1.025:.99};
 case 'gearbox':return b?{capacity:1.36+k,ultimate:1.31,shift:.94}:{capacity:1.09+k,ultimate:1.13,shift:.78};
 case 'coupler':return auto?{stall:(b?1.42:1.08)+k,multiplication:b?.99:1.045}:{clamp:(b?1.23:1.48)+k,heat:b?1.54:1.1};
 case 'diff':return {finalDrive:b?3.9:3.31,efficiency:b?.987:.998};
 case 'tyres':return b?{grip:1.025+k,prep:1.14,wear:1.18,compliance:1.065}:{grip:1.10+k,prep:.96,wear:1.03,compliance:.96};
 case 'front-springs':case 'rear-springs':return {rate:(b?1.21:.88)+k};
 case 'front-shocks':case 'rear-shocks':return {compression:(b?1.19:.87)+k,rebound:b?.94:1.18};
 default:return {braking:(b?1.035:1.106)+k,fade:b?95:25};
 }
}
export function houseRanges(range,brands,seller){
 const lines=[],groups=new Map();
 for(const p of range){
  if(p.factory||p.adderKind||p.modular||p.dragUse||p.requiresTubs||p.shopId==='ripco')continue;
  if(!['mm10','mm12'].includes(p.revision)&&p.slot!=='block')continue;
  const key=[p.requiredMotor??p.fitmentModelIds.join('-'),p.slot,p.transmission??'both'].join('_');
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(p);
 }
 for(const [key,templates] of groups){
  const p=templates[0],auto=p.transmission==='automatic',slot=p.slot;
  for(const [index,shop] of ['vanta','overpass','rookline','raceworks'].entries()){
   const present=templates.filter(t=>seller(t)===shop);
   for(let n=new Set(present.map(t=>JSON.stringify(t.physics))).size;n<2;n++){
    const heavy=!!n,brand=brands[shop],id='house19_'+shop+'_'+key+'_'+n;
    const line=(p.requiredMotor?p.requiredMotor.toUpperCase()+' ':'')+(heavy?'Strip':'Street');
    const title=slot==='gearbox'?(auto?'Auto':'Manual'):slot.startsWith('front-')||slot.startsWith('rear-')?slot.replace('-',' '):p.type;
    const physics=spec(slot,auto,heavy,index*.003);
    lines.push({...p,id,partId:id,shopId:shop,brand,house:true,line,physics,
     revision:p.requiredMotor?'mm12':'mm10',name:brand+' '+line+' · '+title+(slot==='diff'?' '+physics.finalDrive.toFixed(2):''),
     description:pair(slot,auto)[n]+(slot==='gearbox'&&auto?' Includes transbrake and D/M.':''),
     price:Math.max(50,Math.round(p.price*(heavy?.94:.72)*(1+index*.025)/5)*5),
     massDelta:(p.massDelta??0)+(heavy?.35:-.15)});
   }
  }
 }
 return lines;
}
