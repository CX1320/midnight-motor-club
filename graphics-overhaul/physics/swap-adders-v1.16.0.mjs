// Fictional conversions. AUD estimates per piece, supply only. Custom manifolds,
// piping and drives include matching adapters. Mass, boost response, efficiency
// and flow ceilings are simulation estimates. Targets are gauge pressure in psi.
import {adderShops} from './power-adder-catalog-v1.16.0.mjs';
export const swapAdders=[];
const brands={overpass:'Overpass',rookline:'Rookline',raceworks:'C&S'};
const types={turbo:'Turbochargers',supercharger:'Superchargers',nitrous:'Nitrous kits'};

// Turbo rows: inducer mm, boost, rpm, lag s, installed kg.
// Roots rows: cc/rev, boost, installed kg. Shots in hp, per engine.
const builds={
 hemi:{label:'Hemi588',ports:8,turbos:[[88,24,4250,.43,67],[94,38,5050,.55,71]],shots:[225,375]},
 bbf:{label:'460',ports:8,turbos:[[71,9,2250,.29,39],[79,19,3050,.39,44]],roots:[[2650,6,44],[3100,12,48]],shots:[150,250]},
 sbf:{label:'302W',ports:8,turbos:[[62,8,2360,.26,32],[71,16,3280,.38,37]],roots:[[1900,6,32],[2300,11,36]],shots:[125,200]},
 ls:{label:'LS53',ports:8,turbos:[[62,10,2260,.25,33],[71,19,3120,.36,38]],roots:[[2300,7,36],[2650,13,40]],shots:[150,250]},
 ls60:{label:'LS60',ports:8,turbos:[[62,10,2260,.25,33],[71,19,3120,.36,38]],roots:[[2300,7,36],[2650,13,40]],shots:[150,250]},
 barra:{label:'Barra',ports:6,turbos:[[62,12,2750,.30,29],[71,23,3730,.42,35]],roots:[[1900,8,31],[2300,15,36]],shots:[100,175]},
 k24:{label:'K24',ports:4,turbos:[[54,9,3210,.30,24],[58,18,4050,.41,26]],roots:[[1320,7,24],[1740,13,28]],shots:[75,125]},
 coyote:{label:'Coyote',ports:8,turbos:[[62,9,2470,.27,35],[71,17,3260,.37,39]],roots:[[2300,7,38],[2650,12,42]],shots:[150,250]}
};

// Garrett G30–G55 frame/flow benchmarks. The 588 gets two equal units,
// each fed by one bank. Other V8s use a crossover and a single T4 flange.
// https://www.garrettmotion.com/wp-content/uploads/2025/03/Garrett_Performance_Catalog_03252025.5.pdf
// https://turbopros.com.au/products/garrett-g-series-g35-900-turbo-62mm-standard-rotation-external-wastegate
// https://turbotech.com.au/product/garrett-g40-1150/
// https://turbotech.com.au/product/garrett-g55-1950/
// https://turbotech.com.au/product/g-series-g55-2250/
// Frame, flow hp per unit, AUD each, dump diameter mm, gate mm, efficiency.
const frames={
 54:['G30',660,3250,76,45,.76],58:['G30',770,3690,76,45,.78],
 62:['G35',900,3950,89,50,.74],71:['G40',1150,4400,102,50,.76],
 79:['G42',1450,5290,102,60,.75],88:['G55',1950,8850,127,60,.78],
 94:['G55',2250,9390,127,60,.77]
};
function turbo(motor,index,add){
 const {label,ports,turbos}=builds[motor];
 const [mm,psi,spoolRpm,lagS,kg]=turbos[index];
 const [frame,hp,unit,pipe,gate,efficiency]=frames[mm];
 const twin=motor==='hemi',count=twin?2:1;
 const flange=twin?'T6':ports===4?'G30':'T4',core=twin?950:ports===4?600:ports===6?650:760;
 const nick=index?'Cyclone':'Squall',line=label+' '+nick;
 const spec=(twin?'Twin ':'')+frame+' turbo · '+mm+' mm';
 const pieces=[
  ['unit-'+motor+'-'+mm,line+' · '+spec.replace(' · ',' '),count*unit],
  ['manifold-'+motor+'-'+flange.toLowerCase(),label+' '+flange+(twin?' manifolds ×2':' manifold'),
   twin?6490:ports===4?1330:ports===6?1590:2790],
  ['dump-'+motor+'-'+frame.toLowerCase(),label+(twin?' dumps ×2':' dump pipe')+' · '+pipe+' mm',
   twin?2690:pipe===76?880:pipe===89?1100:1350],
  ['cooler-'+motor+'-'+core,label+' cooler + pipes · '+core+' mm',twin?6250:core===600?1530:core===650?1790:2350],
  twin?['oil-twin-an4','Twin oil lines · AN4/10',350]:['oil-an4','Oil feed + drain · AN4/10',175],
  ['gate-'+count+'x'+gate+'-'+psi,(twin?'Twin ':'')+gate+' mm gate'+(twin?'s':'')+' · '+psi+' psi',
   count*(gate===45?615:gate===50?720:995)]
 ];
 add('turbo',nick,spec+' · '+psi+' psi',kg,{psi,spoolRpm,lagS,flowHp:count*hp,efficiency},
  (twin?'Two turbos, one per bank. ':'Single turbo. ')+'Full boost near '+spoolRpm+' rpm under load.',pieces);
}

// AU Roots pricing benchmarks. Shared bypass ports use the standard kits'
// valve sizes. Each manifold, drive, cooler and pulley set fits one rotor pack.
// https://www.harrop.com.au/tvs2650-chev-ls-engine-kit
// https://www.harrop.com.au/superchargers/generic-superchargers/
// https://www.harrop.com.au/tvs1320-toyota-86-subaru-brz
const packs={
 1320:[3990,475,.73],1740:[4395,620,.69],1900:[4745,745,.73],
 2300:[5195,890,.71],2650:[5890,1100,.74],3100:[7190,1300,.73]
};
function roots(motor,index,add){
 const {label,ports,roots}=builds[motor], [cc,psi,kg]=roots[index];
 const [unit,flowHp,efficiency]=packs[cc],nick=index?'Bison':'Boulder';
 const id=motor+'-'+cc,port=ports===4?25:38,ribs=index?10:8;
 const pieces=[
  ['roots-'+id,label+' '+nick+' · '+cc+' cc/rev blower',unit],
  ['manifold-'+id,label+' inlet · '+cc+' cc',ports===4?1100:ports===6?1450:1850],
  ['pulley-'+id+'-'+psi,label+' pulley pair · '+psi+' psi',index?650:510],
  ['drive-'+id,label+' '+cc+' drive · '+ribs+' rib',index?1050:740],
  ['bypass-'+port,'Bypass valve · '+port+' mm',port===38?245:185],
  ['cooler-'+id,label+' '+cc+' cooler + pump',cc>=2650?2310:cc>=1900?1880:1575]
 ];
 add('supercharger',nick,cc+' cc/rev Roots blower · '+psi+' psi',kg,
  {psi,spoolRpm:index?1250:1100,lagS:index?.085:.065,flowHp,efficiency},
  'Water-to-air charge cooler and '+ribs+'-rib belt drive.',pieces);
}

// PLR lists the raised-cam Hemi with a centrifugal drive. F-3 volute size,
// airflow and installed drive data use the ProCharger catalogue. Australian
// head-unit prices are estimates from comparable imported units.
// https://www.prolineracing.net/products/plr-raised-cam-hemi-engine
// https://downloads.procharger.com/uploads/catalogs/04292021_Mustang_catalog_Website_RSS.pdf#page=38
// https://www.ebay.com.au/itm/285033342635
// https://www.ebay.com.au/itm/332875193038
function centrifugal(index,add){
 const [nick,frame,psi,caseIn,cfm,flowHp,unit,kg]=index?
  ['Vortex','F-3X-140',40,13.5,4500,3500,17720,58]:['Tornado','F-3R-136',25,12,4000,3000,15690,54];
 const id='hemi-'+frame.toLowerCase();
 const pieces=[
  ['roots-'+id,'Hemi588 '+nick+' · '+frame+' blower',unit],
  ['manifold-hemi-mh8','MH8 billet inlet manifold',8650],
  ['plenum-'+id,frame+' discharge plenum',1690],
  ['drive-'+id,frame+' crank drive · '+psi+' psi',index?9490:8790],
  ['bypass-hemi-twin','Twin relief valves · 60 mm',1730],
  ['cooler-hemi-water','Hemi water cooler + pump',4950]
 ];
 add('supercharger',nick,frame+' centrifugal blower · '+psi+' psi',kg,
  {psi,centrifugal:true,spoolRpm:index?8650:8150,lagS:.085,flowHp,efficiency:index?.78:.76},
  'Gear-driven centrifugal · '+caseIn+'″ volute · '+cfm+' cfm.',pieces);
}

// Direct-port wet hardware, one nozzle per cylinder. The high-flow V8
// plumbing uses AN6 throughout, including both 588 jet calibrations.
// https://rceperformance.com.au/brand/nos/direct-port-systems/8-cylinder.html
// https://rocketindustries.com.au/nos05030-fi-direct-port-hi-press-efi-kit
// https://rocketindustries.com.au/nos05040-fi-nos-direct-port-6cyl-kit
function nitrous(motor,index,add){
 const {ports,shots}=builds[motor],shotHp=shots[index],eight=ports===8,pro=motor==='hemi';
 const pieces=[
  ['jets-'+motor+'-'+shotHp,ports+'-port jets · '+shotHp+' hp',pro?365:ports===8?228:ports===6?190:164],
  ['bottle-10','10 lb bottle + mounts',585,{bottle:true}],
  eight?['feed-an6','Braided feed · AN6',225]:['feed-an4','Braided feed · AN4',145],
  pro?['valves-race','Race solenoids · 2 pairs',1540]:['valves-high','High-flow solenoid pair',710],
  ['ports-'+ports,ports+' foggers + distribution',eight?1290:ports===6?915:695],
  ['loom-pressure','Loom + pressure switch',358]
 ];
 add('nitrous',index?'Firestorm':'Ember',shotHp+' hp nitrous · 10 lb bottle',pro?18.9:eight?16.2:ports===6?15.2:14.6,
  {shotHp,bottleLb:10},ports+'-port wet kit · one fogger per cylinder and a pressure switch.',pieces);
}

for(const [motor,{label}] of Object.entries(builds)){
 for(const model of motor==='k24'?['01','02','03']:['01','02']){
  function add(adderKind,nick,spec,massDelta,physics,description,pieces){
   const shopId=adderShops[adderKind],brand=brands[shopId],bottle=adderKind==='nitrous';
   const line=label+' '+nick,id=['mm13',shopId,model,motor,nick.toLowerCase()].join('_');
   const pieceSpecs=pieces.map(([key,name,price,extra={}])=>[key,name,price,extra]);
   const price=pieceSpecs.reduce((sum,p)=>sum+p[2],0);
   swapAdders.push({id,partId:id,revision:'mm13',enabled:true,retail:true,factory:false,initialCondition:100,
    shopId,brand,line,name:brand+' '+line+' · '+spec,group:'Intake & exhaust',category:'Intake & boost',
    type:types[adderKind],componentType:bottle?'nitrous-kit':adderKind,slot:bottle?'nitrous':'induction',
    family:adderKind,adderKind,fitmentModelIds:[model],fitmentTransmissions:['automatic','manual'],
    requiredMotor:motor,price,massDelta,description,physics,pieceSpecs});
  }
  for(const i of [0,1])turbo(motor,i,add);
  for(const i of [0,1])motor==='hemi'?centrifugal(i,add):roots(motor,i,add);
  for(const i of [0,1])nitrous(motor,i,add);
 }
}
