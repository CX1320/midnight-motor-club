// MMC balance targets. Dimensions, outputs, driveline ratios and masses are
// gameplay estimates, not homologation data. null price = restoration only.
// Each car shares a workshop size class with a starter, never its identity.
const gearsets={
 m4:[2.78,1.93,1.36,1],m5:[3.32,1.99,1.31,1,.76],m6:[2.66,1.78,1.3,1,.8,.63],
 sti:[3.636,2.375,1.761,1.346,.971,.756],civic:[3.23,2.105,1.458,1.107,.848],swift:[3.55,1.90,1.28,.91,.76],
 a3:[2.46,1.46,1],a4:[2.79,1.55,1,.69],a6:[4.03,2.36,1.53,1.15,.85,.67],zf:[4.17,2.34,1.52,1.14,.87,.69]
};
const gearbox=(key,finalDrive)=>({ratios:gearsets[key],reverseRatio:3.3,finalDrive,name:gearsets[key].length+'-speed',confidence:'MMC estimate'});
const makes={
 '04':'Holden','05':'Holden','06':'Ford','07':'Ford','08':'Holden','09':'Holden','10':'Ford',
 '11':'Ford','12':'Datsun','13':'Mazda','14':'Honda','15':'Ford','16':'Suzuki','17':'Subaru'
};
function car(id,name,price,code,layout,engine,body,manual,auto,finalDrive,paint,style,drive='RWD'){
 const [displacementCc,powerKW,powerRpm,torqueNm,torqueRpm,cut,engineMass]=engine;
 const [kg,length,width,height,wheelbase,frontShare,tyre,profile,rimIn,cdHint]=body;
 const track=width-.245,front=drive!=='RWD',rear=drive!=='FWD';
 const chassis={dimensionsM:{length,width,height,wheelbase,frontTrack:track,rearTrack:track},kerbMassKg:{manual:kg,automatic:kg+22}};
 if(id==='17')Object.assign(chassis.dimensionsM,{frontTrack:1.49,rearTrack:1.495});
 const spec={model:name,drive,engine:{code,displacementCc,powerKW,powerRpm,torqueNm,torqueRpm,limiter:{status:'estimated'}},
  manual:gearbox(manual,finalDrive),automatic:gearbox(auto||'a4',finalDrive),tyre:tyre+'/'+profile+' R'+rimIn};
 const estimate={frontShare,cgHeight:height*.38,frontAreaFactor:.81,tyreWidth:tyre/1000,aspect:profile/100,rimIn,cut,
  idle:cut>7200?900:750,engineMass,unsprung:Math.round(kg*.017+15),shift:Math.min(powerRpm+250,cut-200)};
 const axles={front:{layout:'independent',driven:front},rear:{layout:['04','06','07','08','09','10','11','12','13'].includes(id)?'live-axle':'independent',driven:rear}};
 return Object.freeze({id,name,make:makes[id],price,code,layout,drive,paint,style,chassis,spec,estimate,axles,cdHint,
  size:drive==='FWD'?'03':kg<1250?'02':'01',boxes:auto?['manual','automatic']:['manual']});
}
export const roster=Object.freeze([
 car('04','Holden VL Commodore Turbo',47950,'RB30ET · 3.0 turbo','i6',[2962,150,5600,296,3200,6300,200],[1350,4.76,1.72,1.36,2.67,.55,205,60,15,.35],'m5','a4',3.45,'#bd3034','vl'),
 car('05','Holden VF Series II Commodore SS',37400,'LS3 · 6.2 V8','v8',[6162,304,6000,570,4400,6600,203],[1750,4.96,1.90,1.47,2.92,.53,245,45,18,.31],'m6','a6',3.45,'#e05223','vf'),
 car('06','Ford AU Falcon Forte',3450,'Intech · 4.0 six','i6',[3984,157,4900,357,3000,5650,210],[1510,4.91,1.87,1.45,2.79,.56,205,65,15,.31],'m5','a4',3.23,'#9aafb6','au'),
 car('07','Ford EB Series II Falcon GLi',1250,'4.0 inline-six','i6',[3984,148,4500,348,3000,5500,210],[1460,4.81,1.86,1.42,2.79,.56,205,65,15,.34],'m5','a4',3.27,'#176564','eb'),
 car('08','Holden LJ Torana GTR XU-1',null,'202 · 3.3 triple carb','i6',[3310,142,5600,270,4000,6300,175],[1100,4.39,1.60,1.33,2.54,.56,185,70,13,.42],'m4',null,3.36,'#ec7023','lj'),
 car('09','Holden HK Monaro GTS 327',null,'327 · 5.4 V8','v8',[5358,186,4800,440,3200,5700,245],[1470,4.79,1.82,1.38,2.82,.55,205,70,14,.42],'m4',null,3.36,'#e9b32b','hk'),
 car('10','Ford XY Falcon GT-HO Phase III',null,'351 Cleveland · 5.8 V8','v8',[5763,224,5400,515,3400,6150,260],[1520,4.69,1.87,1.40,2.82,.56,205,70,14,.43],'m4',null,3.25,'#72a329','xy'),
 car('11','Ford TD Cortina 4.1',2600,'250 · 4.1 six','i6',[4098,116,4000,325,2200,5000,203],[1190,4.28,1.70,1.36,2.58,.57,185,70,13,.41],'m4','a3',2.92,'#ba7540','td'),
 car('12','Datsun 1200 Coupe',1950,'A12 · 1.2 four','i4',[1171,51,6000,95,4000,6750,90],[720,3.83,1.50,1.31,2.30,.54,155,80,12,.41],'m4','a3',3.90,'#66aabb','b110'),
 car('13','Mazda RX-3 Coupe',6100,'12A · twin rotor','rotary',[1146,81,7000,135,4000,7900,115],[940,4.07,1.60,1.35,2.31,.51,165,70,13,.41],'m4','a3',3.90,'#9350b2','rx'),
 car('14','2000 Honda Civic EK9 Type R',5200,'B16B · 1.6 VTEC','i4',[1595,136,8200,160,7500,9000,150],[1070,4.18,1.70,1.36,2.62,.62,195,55,15,.33],'civic',null,4.4,'#e9e5d2','ek','FWD'),
 car('15','Ford FG Falcon XR6 Turbo',21800,'Barra 270T · 4.0 turbo','i6',[3984,270,5250,533,3000,6100,235],[1730,4.95,1.87,1.45,2.84,.55,245,40,18,.32],'m6','zf',3.46,'#267ac4','fg'),
 // https://www.carsguide.com.au/suzuki/swift/price/1991/full-time-4wd?id=zUUV
 car('16','1991 Suzuki Swift AWD Sedan',1550,'1.6 inline-four','i4',[1590,68,6000,132,4000,6700,110],[960,4.095,1.60,1.38,2.365,.58,165,70,13,.35],'swift',null,4.10,'#8d334b','swift','AWD'),
 car('17','2005 Subaru Impreza WRX STI MY06',21900,'EJ257 · 2.5 turbo boxer','i4',[2457,206,5600,392,4000,7000,165],[1495,4.465,1.74,1.44,2.525,.59,225,45,17,.33],'sti',null,3.9,'#1956b7','hawkeye','AWD')
]);
export const byId=Object.freeze(Object.fromEntries(roster.map(c=>[c.id,c])));
export const starters=[
 {id:'01',name:'Holden VX Commodore Executive',starter:true,chassis:{dimensionsM:{width:1.84,length:4.89}}},
 {id:'02',name:'Toyota KE70 Corolla',starter:true,chassis:{dimensionsM:{width:1.61,length:4.23}}},
 {id:'03',name:'Hyundai Excel X3',starter:true,chassis:{dimensionsM:{width:1.62,length:4.10}}}
];
export const allCars=[...starters,...roster];
export const modelIds=allCars.map(c=>c.id);
export const sizeClass=id=>byId[id]?.size??id;
export const selectData=key=>Object.fromEntries(roster.map(c=>[c.id,c[key]]));
export const classics=roster.filter(c=>c.price===null);
export const stock=roster.filter(c=>c.price!==null);
export const cutMotors={
 jz:{name:'Supra JZA80 · 2JZ-GTE',layout:'Straight six',drive:'RWD',price:6500,displacementCc:2997,powerKW:206,powerRpm:5600,torqueNm:451,torqueRpm:3600,engineMass:240,inertia:.29,idle:800,shift:6250,cut:6800},
 rb:{name:'Skyline R34 GT-R · RB26DETT',layout:'Straight six',drive:'AWD',price:7200,displacementCc:2568,powerKW:206,powerRpm:6800,torqueNm:392,torqueRpm:4400,engineMass:250,inertia:.26,idle:850,shift:7600,cut:8200},
 rew:{name:'RX-7 FD · 13B-REW',layout:'Twin rotor',drive:'RWD',price:5100,displacementCc:1308,powerKW:190,powerRpm:6500,torqueNm:294,torqueRpm:5000,engineMass:145,inertia:.16,idle:900,shift:7400,cut:8100},
 evo:{name:'Lancer Evo V · 4G63T',layout:'Inline four',drive:'AWD',price:4700,displacementCc:1997,powerKW:206,powerRpm:6500,torqueNm:373,torqueRpm:3000,engineMass:166,inertia:.2,idle:850,shift:7050,cut:7700}
};
export const cutLayouts={jz:'i6',rb:'i6',rew:'rotary',evo:'i4'};
