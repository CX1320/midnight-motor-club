// New-production parts. A row's prices are AUD for VX / KE70 / X3 respectively.
// Construction and dimensions are nominal, for a stock motor. The vehicle model
// selects the kit. Torque and wear coefficients are independent game estimates.
// Each house list runs Rookline / Vanta / Overpass. No price enters the solver.
import {suspensionParts} from './suspension-shop-v1.14.1.mjs';
const houses=['Rookline','Vanta','Overpass'];
const alternatives=['Bravex','Veltrix','Korrin','Nexholt','Tavrek','Rivane'];
const kit=(name,prices,massDelta,physics,description)=>({name,prices,massDelta,physics,description});
const strength=(limit,ultimate,fatigue)=>({limit,ultimate,fatigue});
const flow=(low,high)=>({low,high});
const box=(capacity,shift,ultimate)=>({capacity,shift,ultimate});
const internal={
 crankshaft:[
  kit('Balanced crank',[735,530,590],-.45,{inertia:.963},'Polished journals, balanced to 2 g. Standard stroke.'),
  kit('4340 forged crank',[2140,1980,2075],.22,{inertia:1.019},'Stock stroke, full counterweights. Forged 4340 steel.'),
  kit('Knife-edge crank',[1820,1650,1570],-1.15,{inertia:.91},'Lightened counterweights, 1 g balance.')],
 pistons:[
  kit('High-silicon pistons',[385,269,285],-.09,strength(1.055,1.08,.87),'T6 high-silicon alloy with rings. Matched set.'),
  kit('2618 forged pistons',[1950,1640,1705],.09,strength(1.26,1.35,.69),'Low-silicon 2618 forging with thick crowns. Full ring pack.'),
  kit('4032 forged pistons',[1430,1370,1390],-.18,strength(1.17,1.21,.74),'4032 alloy, short skirt and thin rings. Matched set.')],
 rods:[
  kit('I-beam rods',[735,585,640],-.21,strength(1.13,1.18,.82),'Forged 4140 I-beams, matched to 2 g. Full set.'),
  kit('H-beam rods',[600,810,847],.19,strength(1.24,1.31,.71),'4340 steel, matched to 1 g. Thick beam set.'),
  kit('Lightweight rods',[995,925,950],-.31,strength(1.18,1.25,.78),'Shot-peened 4340 I-beams with 2000-series bolts. Matched set.')],
 bearings:[
  kit('Main & rod bearings',[180,171,162],0,{drag:.973,...strength(1.11,1.14,.84)},'Tri-metal shells with a 180° oil groove. Full main and big-end set.'),
  kit('Endurance bearings',[288,248,268],.02,{drag:.988,...strength(1.23,1.32,.66)},'Coated tri-metal shells, 270° groove. Full main and big-end set.'),
  kit('Low-drag bearings',[244,217,232],-.01,{drag:.946,...strength(1.08,1.13,.89)},'Dry-film overlay with narrow thrust faces. Full main and big-end set.')],
 'cylinder-head':[
  kit('Bowl port heads',[1890,1180,1420],-.45,flow(1.022,1.027),'Three-angle seats, blended bowls and standard port sections.'),
  kit('High-flow heads',[2890,1780,2090],-.95,flow(.977,1.074),'Five-angle seats, enlarged short turns. Hand-finished ports.'),
  kit('Velocity heads',[2450,1560,1820],-.73,flow(1.008,1.049),'CNC bowl work with a 30° inlet back cut. Matched ports.')],
 'valve-springs':[
  kit('Single valve springs',[210,129,315],.03,{low:1,high:1.008,drag:1.004},['120 lb','80 lb','62 lb']),
  kit('Dual valve springs',[385,255,590],.17,{low:.993,high:1.024,drag:1.023},['145 lb','110 lb','92 lb']),
  kit('Beehive springs',[470,370,695],-.06,{low:.999,high:1.016,drag:1.009},['130 lb','95 lb','78 lb'])],
 valvetrain:[
  kit('Chromoly valve gear',[485,340,435],.07,strength(1.17,1.23,.73),'4140 steel retainers and hardened locks. Matched set.'),
  kit('Light valve gear',[890,685,810],-.24,strength(1.24,1.33,.75),'Ti-6Al-4V retainers and matched locks. Full set.'),
  kit('Hardened valve gear',[600,465,620],-.11,strength(1.21,1.29,.68),'Nitrided retainers, 7° locks and matched hardware.')],
 headGasket:[
  kit('MLS gasket set',[150,142,172],.01,strength(1.14,1.17,.81),'Three-layer 1.0 mm stainless steel. Complete engine set.'),
  kit('Stopper gasket set',[345,218,234],.05,strength(1.29,1.36,.63),'Five layers with a 1.2 mm stopper ring. Stainless steel.'),
  kit('Embossed gasket set',[265,186,198],.02,strength(1.21,1.26,.72),'Embossed four-layer steel, 0.9 mm compressed. Coated sealing faces.')],
 radiator:[
  kit('Alloy radiator',[285,245,218],.25,{cooling:1.105},'32 mm alloy core. Brazed tanks.'),
  kit('Twin-row radiator',[525,435,465],1.25,{cooling:1.26},'52 mm two-row core. Welded end tanks.'),
  kit('Crossflow radiator',[625,515,580],.65,{cooling:1.215},'42 mm high-fin-density core. Single row.')],
 'engine-cooling':[
  kit('Electric pump kit',[295,295,295],.31,{cooling:1.07,drag:1.004},'12 V, 80 L/min nominal. Nylon housing.'),
  kit('Alloy pump kit',[365,365,365],.57,{cooling:1.12,drag:1.009},'12 V, 115 L/min nominal. Cast alloy housing.'),
  kit('High-flow pump kit',[400,400,400],.72,{cooling:1.155,drag:1.017},'12 V, 140 L/min nominal. Cast alloy housing.')],
 auto:[
  kit('Shift-kit auto',[2750,1990,2180],.75,box(1.16,.84,1.18),'Rebuilt automatic, recalibrated valve body. Keeps existing ratios.'),
  kit('Heavy-duty auto',[4290,2840,3190],3.4,box(1.49,.82,1.44),'Reinforced clutch packs and extra steels. Stock gear ratios retained.'),
  kit('Quick-shift auto',[3870,2490,2980],1.33,box(1.32,.695,1.26),'Firm valve body and fast-fill servos. Stock gear ratios retained.')],
 manual:[
  kit('Rebuilt manual',[2780,1540,950],.45,box(1.15,.91,1.14),'Refreshed five-speed with upgraded synchros. Retains current gear ratios.'),
  kit('Heavy-duty manual',[4950,3380,2750],2.5,box(1.52,.84,1.47),'Shot-peened helical gears and reinforced shafts. Five-speed.'),
  kit('Short-throw manual',[3480,2450,1880],-.38,box(1.29,.71,1.24),'Light synchro hubs and short-throw selector. Five-speed.')]
};
// House and alternative lines share component slots. Each line describes an
// actual mechanical choice, rather than a scalar performance or price tier.
// Entries are indexed by the three houses, followed by the six brands above.
const cams=[
 // AUD per cam kit, duration at 0.050 in (VX, KE70, X3), nominal lift mm, low/high.
 [[770,395,860],[210,201,203],[12.88,9.1,8.3],1.021,1.037],
 [[770,595,1165],[224,223,225],[13.61,10.5,9.6],.911,1.13],
 [[770,480,1020],[216,211,214],[12.88,9.8,8.9],.981,1.086],
 [[645,365,805],[204,197,199],[12.1,8.8,8],1.026,1.019],
 [[895,650,1290],[228,226,230],[13.8,10.8,9.9],.87,1.143],
 [[735,435,930],[213,207,209],[12.6,9.45,8.6],1.004,1.06],
 [[840,565,1150],[221,219,221],[13.4,10.3,9.3],.943,1.112],
 [[680,415,845],[207,199,201],[12.4,9,8.15],1.024,1.029],
 [[820,510,1095],[219,216,217],[13.1,10,9.1],.962,1.10]
];
const intakes=[
 // AUD, runner length mm, low/high, mass delta.
 [[340,295,370],365,1.026,1.008,.27],[[850,650,750],215,.969,1.056,.65],[[685,510,599],285,1.004,1.039,.19],
 [[465,390,420],325,1.014,1.025,.54],[[590,455,515],395,1.031,.991,.89],[[890,710,770],190,.948,1.063,.43],
 [[725,540,615],255,.995,1.047,.49],[[960,755,840],175,.937,1.07,.08],[[550,470,490],345,1.021,1.019,.75]
];
const headers=[
 // AUD, nominal primary OD (V6 / four), primary length mm, low/high, mass delta.
 [[695,455,407],38,35,620,1.021,1.024,-1.3],[[895,615,825],44,41,430,.958,1.076,-.5],[[745,525,440],41,38,510,1.002,1.049,-1.02],
 [[655,415,425],38,35,680,1.025,1.015,-1.58],[[785,565,590],42,38,465,.981,1.062,-.61],[[1050,755,780],45,42,395,.941,1.081,-.24],
 [[825,545,535],40,37,570,1.012,1.038,-1.45],[[720,495,470],39,36,600,1.016,1.032,-1.22],[[880,695,720],43,40,460,.975,1.069,-.89]
];
const clutches=[
 // AUD, lining, clamp, thermal capacity, mass delta.
 [[535,259,345],'HD organic',1.24,1.15,.18],[[805,504,525],'6-puck ceramic',1.5,1.29,-.52],[[725,420,485],'Kevlar organic',1.31,1.39,.24],
 [[595,335,395],'Full-face organic',1.19,1.22,.12],[[850,570,645],'4-puck ceramic',1.59,1.20,-.78],[[785,475,550],'Sprung ceramic',1.41,1.28,-.28],
 [[935,615,695],'Carbon organic',1.37,1.47,.19],[[645,375,425],'Cushioned organic',1.27,1.32,.07],[[965,595,675],'Rigid ceramic',1.55,1.37,-.46]
];
const converters=[
 // AUD, nominal stall RPM per model, stall torque ratio, mass delta.
 [[850,825,890],[2350,2550,2600],2.04,-.32],[[1470,1280,1450],[3200,3350,3450],1.91,-1.29],[[900,985,1025],[2700,2900,2950],2.10,-.85],
 [[990,940,965],[2500,2650,2700],1.99,-.46],[[1785,1525,1600],[3500,3550,3650],1.865,-1.75],[[1185,1065,1200],[2850,3050,3100],1.96,-.91],
 [[1350,1150,1205],[3000,3200,3250],2.06,-1.02],[[875,860,930],[2250,2500,2550],2.13,-.17],[[1540,1345,1495],[3300,3450,3500],2.01,-1.38]
];
const diffs=[
 // AUD, final drive ratio per car, efficiency, mass delta.
 [[1190,915,1150],[3.46,4.3,4.056],.997,.74],[[2199,1135,1430],[3.91,4.89,4.857],.988,2.09],[[1640,1030,1540],[3.73,4.56,4.647],.994,1.12],
 [[1320,980,1230],[3.23,3.9,3.93],.999,.51],[[1875,1245,1570],[4.11,5.125,5.385],.982,1.35],[[1490,920,1070],[3.55,4.44,4.267],.996,.81],
 [[1790,1290,1650],[3.89,4.778,4.75],.991,1.24],[[1270,955,1165],[3.36,4,4.176],.998,.67],[[2050,1360,1690],[4.3,5.375,5.13],.977,1.64]
];
// Dry asphalt and treated launch pad are independent. Prices are for the
// driven pair. A wider set includes the matching wheels, not the tub work.
const compounds=[
 // Pair AUD, compound, dry, prepared (total), wear, mass, compliance.
 [[358,190,258],'R16',1.14,1.118,1.13,.29,.93],
 [[398,255,278],'V21',1.032,1.271,1.21,.43,1.08],
 [[425,240,275],'O36',1.105,1.19,1.04,.16,1.01],
 [[1140,845,960],'BX7',1.192,1.215,1.27,2.3,.88],
 [[1890,1345,1450],'VX4',1.013,1.434,1.52,3.8,1.17],
 [[1435,1080,1170],'KR3',1.151,1.317,1.34,2.8,1.05],
 [[1620,1195,1290],'NH9',1.057,1.392,1.46,3.3,1.12],
 [[1290,958,1040],'TK8',1.207,1.197,1.41,2.5,.91],
 [[1580,1140,1250],'RV2',1.125,1.342,1.23,2.95,1.03]
];
const axleKits=[
 // AUD, friction material, braking, fade rise, kg
 [[[195,265,287],[233,242,256]],'Organic',1.106,24,.15],
 [[[389,410,499],[335,315,349]],'Sintered',1.048,114,.54],
 [[[315,335,399],[295,285,309]],'Semi-metallic',1.084,76,.29]
];
const linings=[
 [[164,125,145],'BX copper-free',1.092,42,.05],
 [[330,245,315],'VX ceramic',1.057,124,.31],
 [[219,185,235],'KR semi-metallic',1.114,63,.16],
 [[249,195,245],'NH carbon',1.066,108,.23],
 [[190,160,195],'TK aramid',1.121,36,.11],
 [[299,229,275],'RV sintered',1.079,93,.21]
];

// The same product line carries its own size or component specification
// on every platform. Model designations are independent of performance.
const modelLines={
 crankshaft:['Tin Run B2','Foundry F43','Cyclone K1'],
 pistons:['Castaway T6','Ironclad P26','Slipstream P40'],
 rods:['Sidekick I41','Deadbolt H4340','Sparrow I43'],
 bearings:['Sleeper B180','Vault B270','Quicksilver DF'],
 'cylinder-head':['Backyard H3','Cathedral H5','Razor H30'],
 'valve-springs':['Jackaroo VS','Double Coil D2','Hornet BH'],
 valvetrain:['Cobber CR','Halo Ti','Lockjaw N7'],
 headGasket:['Patchwork M3','Firewall S5','Sealcoat M4'],
 radiator:['Coolabah A32','Glacier T52','Frostbite X42'],
 'engine-cooling':['Billabong E80','Torrent E115','Undertow E140'],
 auto:['Kickback A1','Fortress HD','Lightning QF'],
 manual:['Ratchet M5','Atlas H5','Snapshift ST'],
 'front-brake':['Anchor F1','Black Label FS','Calibre FM'],
 'rear-brake':['Latch R1','Ember RS','Afterglow RM'],
 cam:['Rattlecan','Blackout','Switchback','Tappet','Nightshift','Echo','Outlaw','Chatter','Wildfire'],
 intake:['Ramjet','Vortex','Crosswind','Breeze','Longreach','Squall','Windjammer','Afterburn','Jetstream'],
 exhaust:['Bark','Thunder','Howler','Tin Roof','Siren','Banshee','Growler','Rasp','Rumble'],
 clutch:['Mate C1','Hammer C6','Velvet K2','Daily O1','Talon C4','Cobra CS','Phantom CF','Easybite O2','Lockstep CR'],
 converter:['Windup','Haymaker','Slingshot','Kickstart','Fury','Impulse','Sling','Grunt','Sting'],
 diff:['Pinion','Jackal','Torque Cut','Cruiser','Javelin','Ripsaw','Vector','Coyote','Wolfpack'],
 tyres:['Sidewinder','Monsoon','Nightjar','Bluegum','Viper','Adder','Recoil','Redback','Midnight'],
 pads:['Dustup BX','Obsidian VX','Forge KR','Ghost NH','Tungsten TK','Cinder RV']
};
function productLabel(key,i,m,part){
 const line=modelLines[key][key==='pads'?i-3:i];
 switch(key){
  case 'cam':return line+' C'+cams[i][1][m]+' · '+cams[i][1][m]+'° camshaft'+(m===2?'s':'');
  case 'intake':return line+' I'+intakes[i][1]+' · '+intakes[i][1]+' mm intake';
  case 'exhaust':return line+' E'+headers[i][3]+' · '+headers[i][m===0?1:2]+' mm headers';
  case 'converter':return line+' S'+converters[i][1][m]+' · '+converters[i][1][m]+' rpm converter';
  case 'clutch':return line+' · '+[238,180,215][m]+' mm '+['organic','ceramic','Kevlar','organic','ceramic','ceramic','carbon','organic','ceramic'][i]+' clutch';
  case 'diff':return line+' D'+Math.round(diffs[i][1][m]*1000)+' · '+diffs[i][1][m]+':1 diff';
  case 'tyres':return line+' '+compounds[i][1]+' · '+part.size+' tyres';
  case 'pads':return line+' · '+linings[i-3][1].split(' ')[1]+' brake linings';
  case 'valve-springs':return line+' · '+internal[key][i].description[m]+' '+['single','dual','beehive'][i]+' valve springs';
  case 'engine-cooling':return line+' · '+[80,115,140][i]+' L/min water pump';
  case 'radiator':return line+' · '+[32,52,42][i]+' mm radiator';
  case 'headGasket':return line+' · '+['1.0','1.2','0.9'][i]+' mm MLS head gasket';
  case 'cylinder-head':return line+' · '+['3-angle','5-angle','CNC'][i]+' cylinder head'+(m===0?'s':'');
  case 'bearings':return line+' · '+['180° tri-metal','270° coated','dry-film'][i]+' bearings';
  case 'pistons':return line+' · '+['T6 alloy','2618 forged','4032 forged'][i]+' pistons';
  case 'valvetrain':return line+' · '+['4140','titanium','7° nitrided'][i]+' retainers';
  case 'crankshaft':return line+' · '+['2 g balanced','4340 forged','1 g knife-edge'][i]+' crank';
  case 'rods':return line+' · '+['4140 I-beam','H-beam','4340 I-beam'][i]+' rods';
  case 'manual':return line+' · 5-speed '+['synchro','HD','short-throw'][i]+' manual';
  case 'auto':return line+' · '+[4,3,4][m]+'-speed '+['shift kit','HD','fast-fill'][i]+' auto';
  case 'front-brake':
  case 'rear-brake':return line+' · '+part.name+' '+part.mm+' mm '+['organic','sintered','semi-metallic'][i];
  default:throw Error('Missing display label for '+key);
 }
}

function design(key,i,m){
 if(Object.hasOwn(internal,key)){
  const base=internal[key][i];
  if(key==='valve-springs')return {...base,description:base.description[m]+' nominal seat load · matched spring set.'};
  return base;
 }
 switch(key){
 case 'cam':{
  const [prices,angle,lift,low,high]=cams[i];
  return kit('Cam set',prices,[.03,.14,.08,-.09,.19,-.07,.12,-.06,.09][i],flow(low,high),
   angle[m]+'° duration at 0.050″ · '+lift[m]+' mm nominal valve lift.');
 }
 case 'intake':{
  const [prices,length,low,high,kg]=intakes[i];
  return kit('Intake manifold',prices,kg,flow(low,high),length+' mm effective runners · cast alloy plenum.');
 }
 case 'exhaust':{
  const [prices,six,four,length,low,high,kg]=headers[i];
  const pattern=m===0?'Twin 3-1':(i===0||i===3||i===6||i===7)?'4-2-1':'4-1';
  return kit('Headers',prices,kg,flow(low,high),pattern+' · '+(m===0?six:four)+' mm OD · '+length+' mm primaries.');
 }
 case 'clutch':{
  const [prices,disc,clamp,heat,kg]=clutches[i];
  return kit('Clutch kit',prices,kg,{clamp,heat},disc+' disc · '+[238,180,215][m]+' mm · cover and release bearing.');
 }
 case 'converter':{
  const [prices,stall,tr,kg]=converters[i];
  return kit('Torque converter',prices,kg,{stall:stall[m]/(m===0?2100:2400),multiplication:tr/1.9},
   stall[m]+' rpm nominal stall · '+tr+':1 stall ratio. Actual stall varies with engine torque.');
 }
 case 'diff':{
  const [prices,finalDrive,efficiency,kg]=diffs[i];
  return kit('Final drive',prices,kg,{finalDrive:finalDrive[m],efficiency},
   finalDrive[m]+':1 · matched gear set. A custom final drive takes priority.');
 }
 case 'tyres':{
  const [prices,code,grip,prepared,wear,kg,compliance]=compounds[i],wide=i>=3;
  const [widthMm,size,rimWidthIn]=(wide?[[235,'26 × 9.25 R15',7],[205,'22.7 × 8 R13',6],[195,'22.7 × 7.7 R15',6]]:
   [[205,'205/65R15',6],[155,'155/80R13',4.5],[175,'175/70R13',5]])[m];
  const axle=m===2?'front':'rear';
  const note=wide?rimWidthIn+'″ rims. Small or big tubs required.':'Factory rim width.';
  return {...kit(code+' radials',prices,kg,{grip,prep:prepared/grip,wear,compliance},
   size+' · Matching rims and branded skinnies (AWD matched). '+note),size,widthMm,rimWidthIn,axle,requiresTubs:wide,
   treadPattern:wide?'drag-radial':'street',type:'Tyres',componentType:'tyres'};
 }
 case 'front-brake':
 case 'rear-brake':{
  const [prices,material,braking,fade,kg]=axleKits[i];
  const rear=key==='rear-brake',drum=rear&&m!==0;
  const mm=(rear?[286,200,180]:[296,218,242])[m];
  return {...kit(rear?'Rear brakes':'Front brakes',prices[Number(rear)],kg,{braking:braking-(rear?.014:0),fade:fade-(rear?8:0)},
   mm+' mm '+(drum?'drums':'rotors')+' · '+material.toLowerCase()+' '+(drum?'shoes':'pads')+' · axle pair.'),mm};
 }
 case 'pads':{
  const [prices,material,braking,fade,kg]=linings[i-3];
  return kit('Brake lining kit',prices,kg,{braking,fade},material+' · '+(m?'front pads and rear shoes.':'front and rear pads.'));
 }
 default:throw Error('No aftermarket specification for '+key);
 }
}
export function aftermarketStock(entries,published){
 const stock=[];
 const add=(base,brand,key,sku)=>{
  const model=base.fitmentModelIds[0],index=[...houses,...alternatives].indexOf(brand);
  const m=Number(model)-1;
  const {prices,...data}=design(key,index,m);
  const name=productLabel(key,index,m,data);
  const id=['mm10',base.shopId,model,sku].join('_');
  stock.push({...base,...data,brand,name:brand+' '+name,price:prices[m],line:name.split(' · ')[0],revision:'mm10',
   id,partId:id,enabled:true,retail:true,factory:false,initialCondition:100});
 };
 for(const base of entries){
  if(base.slot==='block'||base.revision!=='mm7'||!houses.includes(base.brand))continue;
  const key=base.id.split('_')[3];
  add(base,base.brand,key,key);
 }
 for(const base of published.values()){
  const {family,brand}=base;
  const group=({intake:'Intake & exhaust',exhaust:'Intake & exhaust',cam:'Cylinder head',clutch:'Transmission',
   converter:'Transmission',diff:'Transmission',tyres:'Wheels & tyres',pads:'Brakes'})[family];
  add({...base,group},brand,family,brand.toLowerCase()+'-'+family);
 }
 // Static ride-height estimates per axle, in metres. Dampers change motion only.
 const drops={rookline:[.015,.015],overpass:[.035,.035],vanta:[.025,.045]};
 return stock.concat(suspensionParts().map(p=>{
  if(p.componentType!=='springs')return p;
  const dropM=drops[p.shopId][Number(p.slot.startsWith('rear'))];
  return {...p,dropM,description:Math.round(dropM*1000)+' mm lower. '+p.description};
 }));
}
