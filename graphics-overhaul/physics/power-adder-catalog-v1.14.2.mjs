// Complete hardware kits, AUD supply only. These are fictional applications.
// Retail benchmarks below exclude installation and custom tuning. Kit mass,
// spool, response time, net efficiency and flow limits are game estimates.
// Capacity in hp is a compressor airflow ceiling, never a promised power gain.
export const adderShops={turbo:'overpass',supercharger:'rookline',nitrous:'raceworks'};
const brands={overpass:'Overpass',rookline:'Rookline',raceworks:'C&S',vanta:'Vanta'};
const types={turbo:'Turbochargers',supercharger:'Superchargers',nitrous:'Nitrous kits'};
export const powerAdders=[];
function add(model,adderKind,line,spec,price,massDelta,physics,description){
 const shopId=adderShops[adderKind],brand=brands[shopId],bottle=adderKind==='nitrous';
 const id=['mm11',shopId,model,line.toLowerCase()].join('_');
 powerAdders.push({id,partId:id,revision:'mm11',enabled:true,retail:true,factory:false,initialCondition:100,
  shopId,brand,line,name:brand+' '+line+' · '+spec,group:'Intake & exhaust',category:'Intake & boost',
  type:types[adderKind],componentType:bottle?'nitrous-kit':adderKind,slot:bottle?'nitrous':'induction',
  family:adderKind,adderKind,fitmentModelIds:[model],fitmentTransmissions:['automatic','manual'],
  price,massDelta,description,physics});
}

// AVO 1.6 kit $4,400 and G30-660 conversion $7,699, both with intercooling.
// https://mx5mania.com.au/products/avo-turbo-kit-na6-1989-1993
// https://the86shop.com.au/products/pulsar-g30-660-turbo-kit
// Compressor inducer and flow classes, including the 47.2 mm GT2860RS.
// https://www.garrettmotion.com/racing-and-performance/performance-catalog/garrett-performance-turbo-archive-index/
// https://www.garrettmotion.com/wp-content/uploads/2025/03/Garrett_Performance_Catalog_03252025.5.pdf#page=22
// Each frame has a nominal inducer (mm) and flow ceiling (hp).
const turbos={
 Whippet:['T20',38,230],Kestrel:['T25',42,270],Willywilly:['T28',47,360],
 Southerly:['G25',48,550],Tempest:['G30',54,660],Monarch:['G30',58,770],Outback:['G35',62,900]
};
// Product line, AUD, installed kg, target psi, full boost rpm, lag seconds, efficiency.
const turboKits={
 '01':[
  ['Willywilly',5250,23.1,6,2000,.22,.69],['Southerly',6590,24.5,8,2400,.24,.77],
  ['Tempest',7990,27.3,12,2940,.31,.76],['Monarch',8890,29.4,15,3420,.39,.78],
  ['Outback',9750,31.8,18,3890,.48,.74]
 ],
 '02':[
  ['Whippet',4290,16.2,5,2280,.17,.66],['Kestrel',4880,17.8,7,2870,.20,.72],
  ['Willywilly',5690,19.6,10,3670,.32,.70],['Southerly',6450,20.3,13,3980,.34,.77],
  ['Tempest',7490,23.4,16,4810,.53,.75]
 ],
 '03':[
  ['Whippet',4400,16.5,5,2070,.16,.66],['Kestrel',4990,18.1,7,2590,.19,.72],
  ['Willywilly',5790,20.2,10,3360,.29,.70],['Southerly',6590,20.9,14,3670,.31,.77],
  ['Tempest',7699,24.1,17,4490,.46,.75]
 ]
};
for(const [model,kits] of Object.entries(turboKits)){
 for(const [line,price,kg,psi,spoolRpm,lagS,efficiency] of kits){
  const [frame,mm,flowHp]=turbos[line];
  add(model,'turbo',line,frame+' turbo · '+mm+' mm · '+psi+' psi',price,kg,
   {psi,spoolRpm,lagS,flowHp,efficiency},
   'Intercooled kit · '+mm+' mm inducer · full boost near '+spoolRpm+' rpm under load.');
 }
}

// Pricing brackets: VT–VY V6 centrifugal packages $5,300–5,700 and
// Harrop 86/BRZ intercooled Roots kit $10,735. Displacement here applies
// to positive-displacement blowers only. Small-engine brackets are estimates.
// https://raptorsc.com.au/holden/holden-commodore-vt-vy-3-8l-kits/
// https://www.harrop.com.au/tvs1320-toyota-86-subaru-brz
// https://www.eaton.com/au/en-gb/catalog/engine-solutions/tvs-r410.html
// https://www.eaton.com/au/en-gb/catalog/engine-solutions/tvs-r900.html
// https://www.eaton.com/au/en-gb/catalog/engine-solutions/tvs-r1320.html
// https://www.eaton.com/au/en-gb/catalog/engine-solutions/tvs-r1740.html
// https://www.eaton.com/au/en-gb/catalog/engine-solutions/tvs-r1900.html
// https://www.eaton.com/gb/en-gb/catalog/engine-solutions/tvs-r2300.html
// Product line, AUD, installed kg, cc/rev, psi, rpm, fill seconds, hp, efficiency.
const blowers={
 '01':[
  ['Wallaby',5390,22.6,1320,6,1250,.05,475,.64],['Brolga',7050,26.1,1740,9,1090,.06,620,.69],
  ['Wombat',8490,30.5,1900,11,1030,.07,745,.73],['Brumby',10990,36.4,2300,16,970,.09,890,.71]
 ],
 '02':[
  ['Wallaby',3650,12.7,410,4,1340,.04,145,.62],['Brolga',4480,14.2,500,6,1180,.05,176,.65],
  ['Wombat',7380,19.3,900,9,1060,.07,330,.69],['Brumby',10190,25.9,1320,11,950,.08,475,.73]
 ],
 '03':[
  ['Wallaby',3780,13.1,410,4,1450,.04,145,.62],['Brolga',4620,14.8,500,6,1260,.05,176,.65],
  ['Wombat',7550,20.2,900,9,1130,.07,330,.69],['Brumby',10735,26.7,1320,11,1010,.08,475,.73]
 ]
};
for(const [model,kits] of Object.entries(blowers)){
 for(const [line,price,kg,cc,psi,spoolRpm,lagS,flowHp,efficiency] of kits){
  add(model,'supercharger',line,cc+' cc/rev blower · '+psi+' psi',price,kg,
   {psi,spoolRpm,lagS,flowHp,efficiency},
   'Belt-driven Roots kit · '+(psi>=9?'water-to-air intercooler':'bypass valve')+' and matched pulleys.');
 }
}

// Australian 10 lb wet kits. Single-nozzle $1,386 to $2,136.75,
// direct-port four $2,656.50 and six $2,903.25. The 4K-C uses a carb plate
// for single-point delivery. Every kit includes one full 10 lb bottle.
// https://rocketindustries.com.au/nos07005-sniper-efi-kit-4-6-cyl
// https://rocketindustries.com.au/nos05130-nos-single-fogger-uni-wet-kit
// https://rocketindustries.com.au/nos05030-fi-direct-port-hi-press-efi-kit
// https://rocketindustries.com.au/nos05040-fi-nos-direct-port-6cyl-kit
const bottleLb=10;
for(const model of ['01','02','03']){
 const six=model==='01',carb=model==='02';
 const metering=carb?'Carburettor plate':'Single fogger';
 const kits=[
  ['Flicker',35,carb?1450:1386,12.4,metering+' · braided feed line'],
  ['Flashpoint',50,carb?1660:1590,12.9,metering+' · pressure switch'],
  ['Bluebell',75,carb?2090:2137,13.4,metering+' · high-flow solenoids'],
  ['Bushfire',six?125:85,six?2903:2657,six?15.2:14.6,'Direct port · '+(six?'six':'four')+' fogger nozzles']
 ];
 for(const [line,shotHp,price,kg,hardware] of kits){
  add(model,'nitrous',line,shotHp+' hp nitrous · '+bottleLb+' lb bottle',price,kg,
   {shotHp,bottleLb},'Wet kit · '+hardware+' and bottle mounts.');
 }
}
