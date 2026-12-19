// AUD per axle pair. Split kit prices are estimates for interchangeable game
// parts. Rates, valving and mass deltas are MMC calibration, not dyno data.
// Australian price references for street springs and dampers
// https://www.4wddepot.com.au/king-springs-f-r-low-ehd-coils-for-holden-commodor~837655
// https://www.superspares.com.au/2-x-front-kyb-excel-g-strut-shocks-for-holden-comm
// https://www.superspares.com.au/2-x-rear-kyb-excel-g-shock-absorbers-for-holden-co~9396039
// https://www.aussusp.com.au/king-springs-front-low-coil-springs-for-toyota-cor~27945
// https://www.superspares.com.au/2-x-rear-gabriel-guardian-shock-absorbers-for-toyo~11127708
// https://www.aussusp.com.au/king-springs-front-standard-height-coil-springs-fo~27551
// https://www.superspares.com.au/front-rear-sachs-shock-absorbers-for-hyundai-excel~16351452
// Complete kit anchors for the competition range ($3,890 / $1,649 / $3,090)
// https://racingsolutions.com.au/products/holcomvx-pdrag
// https://bcracing.com.au/products/bc-racing-coilover-kit-br-ra-toyota-corolla-sedan-ke70-ae71-ae72-79-87
// https://gameonmotorsports.com.au/products/mca-haixl-ps
// https://qa1.net/resources/front-suspension-tuning-for-your-drag-car

const brands={rookline:'Rookline',vanta:'Vanta',overpass:'Overpass'};
// Reference mass including driver, using MMC's stock automatic for each model.
// The solver scales each corner for actual vehicle mass, wear and chassis tune.
const stockKg={'01':1577,'02':1013,'03':1066};
const slots=['front-springs','rear-springs','front-shocks','rear-shocks'];
// Springs [pair price, kg change, rate]. Shocks [pair price, kg change,
// compression, rebound]. Each multiplier applies to its own corner baseline.
const sets={
 rookline:{
  '01':[[205,-.30,.89],[211,-.25,.84],[378,.20,.85,.96],[168,.12,.80,.92]],
  '02':[[199,-.16,.87],[185,-.18,.82],[283,.14,.81,.94],[135,.10,.77,.91]],
  '03':[[209,-.09,.98],[205,-.20,.78],[295,.16,.89,.99],[275,.12,.74,.88]]
 },
 overpass:{
  '01':[[245,.34,1.14],[235,.26,1.10],[585,.55,1.06,1.15],[430,.38,1.02,1.13]],
  '02':[[229,.22,1.10],[219,.14,1.06],[389,.25,1.03,1.12],[226,.18,.99,1.09]],
  '03':[[240,.28,1.18],[249,.10,1.04],[420,.32,1.09,1.20],[374,.24,.97,1.07]]
 },
 vanta:{
  '01':[[395,-.55,.76],[435,.50,1.24],[1695,.85,1.27,.64],[1365,.70,1.19,1.42]],
  '02':[[275,-.28,.79],[249,.30,1.18],[774,.40,1.20,.68],[351,.26,1.13,1.36]],
  '03':[[335,.16,1.09],[365,.74,1.78],[1195,.54,.96,1.51],[1195,.52,1.61,1.35]]
 }
};
const names={
 rookline:['Bandit F5','Wombat R5','Outback F8','Stubby R8'],
 vanta:['Longbow F7','Rampart R7','Blackjack F9','Sentinel R9'],
 overpass:['Orbit F4','Ricochet R4','Silencer F6','Shadow R6']
};
export function suspensionParts(){
 const products=[];
 for(const [shopId,models] of Object.entries(sets))for(const [model,parts] of Object.entries(models)){
  const brand=brands[shopId],mass=stockKg[model];
  for(const [index,slot] of slots.entries()){
   const [price,massDelta,value,rebound]=parts[index];
   const [axle,componentType]=slot.split('-'),spring=componentType==='springs';
   const type=(axle==='front'?'Front ':'Rear ')+componentType;
   const id=['mm10',shopId,model,slot].join('_');
   const line=names[shopId][index];
   const spec=spring?(mass*21*value/1000).toFixed(1)+' N/mm':
    'Bump/rebound '+Math.round(mass*1.1*value)+'/'+Math.round(mass*1.6*rebound)+' N·s/m';
   products.push({
    id,partId:id,revision:'mm10',shopId,brand,retail:true,factory:false,enabled:true,
    family:slot,slot,type:spring?'Springs':'Dampers',componentType,category:'Suspension & brakes',group:'Suspension',
    initialCondition:100,fitmentModelIds:[model],fitmentTransmissions:['automatic','manual'],
    line,name:brand+' '+line+' · '+type.toLowerCase()+' '+spec.replace('Bump/rebound ',''),price,massDelta,
    description:spring?'Axle pair · nominal rate per spring.':'Axle pair · nominal bump/rebound per shock.',
    physics:spring?{rate:value}:{compression:value,rebound}
   });
  }
 }
 return products;
}

// Rates feed the transient pitch and wheel-load solver directly. A separate,
// bounded correction approximates contact lost to unresolved surface texture.
// It is centred on factory suspension. Matching depends on axle layout,
// sidewall compliance and surface, never a brand name or a purchase price.
export function suspensionSetup(fitted,conditions,drive){
 const health=slot=>conditions?.[slot]??fitted[slot].condition/100;
 function axle(end){
  const s=end+'-springs',d=end+'-shocks';
  const rate=fitted[s]?fitted[s].physics.rate*(.84+.16*health(s)):1;
  const damper=field=>fitted[d]?fitted[d].physics[field]*(.48+.52*health(d)):1;
  return {rate,compression:damper('compression'),rebound:damper('rebound')};
 }
 const front=axle('front'),rear=axle('rear'),fwd=drive==='front';
 const modified=slots.some(slot=>!!fitted[slot]);
 const casing=(fitted.tyres?.physics?.compliance??1)-1;
 function contact(surface){
  const prep=surface==='prepped';
  // Each row is a target response, expressed relative to the stock corner.
  const aim=prep?(fwd?[1.16,1.6,1.07,1.45,1.52,1.22]:[.81,1.19,1.15,.72,1.22,1.32]):
   (fwd?[.94,.91,.83,1.04,.88,.99]:[.96,.89,.93,1.04,.84,.97]);
  const rates=[front.rate,rear.rate,front.compression,front.rebound,rear.compression,rear.rebound];
  const weights=fwd?[1.3,.7,1.15,1.25,1,.6]:[.7,1.35,.55,1.25,1.15,1];
  let diff=0;
  for(let i=0;i<rates.length;i++){
   const driven=(i<2?i:Math.floor((i-2)/2))===(fwd?0:1);
   const target=aim[i]+(driven?casing*(i<2?.48:.67):0);
   diff+=weights[i]*((1-target)**2-(rates[i]-target)**2);
  }
  return 1+Math.max(-.055,Math.min(.045,diff*(prep?.095:.23)));
 }
 return {front,rear,modified,contact};
}
