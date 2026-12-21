import {installedGuards,protection,faultCorner} from './containment-v1.16.23.mjs';
// MMC game tuning. Each channel has a distinct stress source, health and downstream path.
// The service journal uses stable keys independently of the text shown on the dash.
export const groups={},parts={};
function group(key,title,price,street,race,rows,fit='all'){
 const g=groups[key]={key,title,price,street,race,fit,items:[]};
 for(const [source,names] of Object.entries(rows)){
  for(const token of names.split('|')){
   const [id,label,requires=fit]=token.split('/');
   if(parts[id])throw Error('Duplicate service channel '+id);
   const part=parts[id]={id,label,group:key,source,fit:requires,index:g.items.length};
   g.items.push(part);
  }
 }
}
group('bottom','Short motor',940,'Torque plate hone & ring pack','O-ring deck & main girdle',{
 seal:'bore/Bore scoring|blowby/Crankcase blow-by|vent/Crankcase breather',
 combustion:'lift/Head lift|bridge/Inter-cylinder seal|fracture/Block cracking|skirt/Piston skirt',
 rotating:'balance/Crank balance|thrust/Crank end float|main/Main bearings|bigEnd/Big ends',
 liquid:'hydro/Hydrolock',oil:'seizure/Seized motor',knock:'crown/Piston crown|rodExit/Rod through block'
},'piston');
group('timing','Cam drive',540,'Hardened guides & retainers','Race timing drive & rockers',{
 valve:'guides/Valve guides|retainers/Valve retainers|rocker/Rocker arms|pushrod/Pushrods/pushrod|lifters/Lifters|float/Valve float|contact/Valve contact',
 exhaust:'seats/Burnt valves|stem/Valve stem seals',
 timing:'chain/Timing chain/chain|camBelt/Timing belt/belt|tensioner/Tensioner|jump/Timing slip'
},'piston');
group('lube','Lubrication',460,'Baffled sump & high-flow pickup','Dry sump & scavenge stages',{
 oil:'pickup/Blocked pickup|oilFilter/Oil filter|oilCooler/Oil cooler|cavitation/Pump cavitation|gallery/Oil galleries',
 surge:'baffle/Sump surge|windage/Windage tray',seal:'seals/Oil seals|pan/Sump leak',
 contamination:'metal/Metal debris|dilution/Fuel dilution|emulsion/Coolant in oil'
});
group('water','Cooling',420,'High-flow fan & alloy hoses','Remote pump & sealed header tank',{
 water:'core/Radiator blockage|hose/Radiator hoses|cap/Pressure cap|airlock/Air pockets|fan/Cooling fan|coolLeak/Coolant leak|boil/Boiling coolant|pumpVapour/Pump cavitation',
 combustion:'gasLeak/Combustion gas leak',liquid:'waterEntry/Cylinder flooding'
});
group('delivery','Fuel supply',610,'Surge tank & return line','Alcohol-ready cell & twin pumps',{
 surge:'surge/Fuel surge|tank/Fuel cell',fuel:'regulator/Pressure regulator|fuelFilter/Fuel filter|line/Fuel line|rail/Fuel rail/efi|injector/Blocked injector/efi|duty/Injector duty/efi',
 rich:'dribble/Leaking injector/efi|floatBowl/Float bowl/carb|flood/Carby flooding/carb',
 lean:'jet/Main jets/carb|fuelLeak/Fuel leak|fuelSeal/Fuel compatibility'
});
group('spark','Ignition',390,'Spiral leads & sealed coils','High-energy ignition & protected loom',{
 spark:'coil/Ignition coils|blowout/Spark blowout|leads/Plug leads|distributor/Distributor/carb|order/Firing order',
 electric:'starter/Starter motor|earth/Bad earth|fuse/Blown fuse|short/Wiring short|sensor/Engine sensors|ecu/ECU fault|voltage/Voltage drop|comp/Injector compensation/efi'
});
group('air','Charge air',680,'Sealed intake & twin clamps','Water-to-air charge cooling',{
 air:'vacuum/Vacuum leak|duct/Intake duct|dust/Dust ingestion',
 boost:'pipe/Charge pipe/boost|cooler/Intercooler/boost|gate/Wastegate/turbo|creep/Boost creep/turbo|bov/Blow-off valve/turbo|shaft/Turbo shaft/turbo|overspeed/Turbo speed/turbo|pulley/Pulley drive/blower|rotors/Blower rotors/blower',
 reversal:'surging/Compressor surge/turbo',oil:'turboFeed/Turbo oil feed/turbo|boostBearing/Compressor bearing/boost'
});
group('spray','Nitrous supply',560,'Purge valve & bottle blanket','Closed-loop heater & fuel interlock',{
 gas:'solenoid/Nitrous solenoid|wet/Fuel solenoid|nozzle/Blocked jets|distribution/Uneven spray|purge/Nitrous purge|heater/Bottle heater',
 backfire:'backfire/Nitrous backfire|plenum/Intake explosion'
},'nitrous');
group('pipes','Exhaust',460,'Mandrel bends & flex joints','Tuned collectors & thermal shielding',{
 exhaust:'header/Cracked headers|gasket/Exhaust gasket|cat/Catalyst blockage|collector/Backpressure|turbine/Turbine restriction/turbo|scavenge/Scavenging'
});
group('stick','Manual drive',780,'Billet fork & pressure plate','Dog engagement & twin plate',{
 slip:'glaze/Glazed clutch|slipper/Slipper wear|plate/Pressure plate|flywheel/Flywheel|release/Release bearing|cable/Clutch cable/cable|hydClutch/Clutch hydraulics/hydraulic',
 shift:'synchro/Synchros|fork/Selector fork|teeth/Gear teeth|miss/Missed shift|money/Mechanical over-rev',
 transmission:'manualOil/Gear oil|manualInput/Input shaft|manualOutput/Output shaft'
},'manual');
group('auto','Automatic drive',970,'Deep pan & shift kit','Billet stator & race internals',{
 transmission:'atf/ATF condition|pump/Transmission pump|linePressure/Line pressure|pack/Clutch packs|band/Bands|planetary/Planetary gears|valveBody/Valve body|transLeak/ATF leak',
 shift:'flare/Shift flare|delay/Delayed engagement|shiftSol/Shift solenoid',
 slip:'balloon/Converter balloon|stator/Converter stator|lockup/Lockup clutch|transCore/Cooler blockage',
 hold:'brakeSol/Transbrake solenoid/transbrake'
},'auto');
group('drive','Final drive',780,'Heavy duty joints & shafts','Billet axles & braced centre',{
 drive:'uni/Universal joints/shaft|centre/Centre bearing/shaft|cv/CV joints/cv|axle/Axles|splines/Axle splines|pinion/Crown & pinion|lsd/LSD plates/lsd|spool/Spool/spool|transfer/Transfer case/awd|centreDiff/Centre diff/awd',
 vibration:'imbalance/Tailshaft vibration/shaft',gearHeat:'diffOil/Diff oil'
});
group('shell','Structure',1250,'Subframe connectors & seam welds','Reinforced rails & torque boxes',{
 twist:'rails/Chassis rails|welds/Spot welds|engineMount/Engine mounts|boxMount/Gearbox mount|diffMount/Diff mounts|towers/Shock towers|flex/Body flex|distort/Permanent twist',
 corrosion:'rust/Rust',rub:'tub/Wheel tub clearance',impact:'crash/Impact damage'
});
group('handling','Suspension',590,'Poly bushes & matched dampers','Adjustable links & competition dampers',{
 bounce:'shockHeat/Shock heat|springSet/Spring fatigue|breakSpring/Broken spring|bottom/Bottoming out|bush/Bushes|hop/Wheel hop|bar/Anti-roll bar|wheelie/Wheelie bars/bars',
 alignment:'joint/Ball joints|tie/Tie rods|rack/Steering rack|bump/Bump steer|toe/Toe|camber/Camber|caster/Caster',
 twist:'links/Four-link geometry/shaft|squat/Anti-squat/shaft'
});
group('wheels','Wheels & tyres',490,'Long studs & sealed bearings','Beadlocks & forged hubs',{
 rubber:'age/Rubber ageing|flat/Flat spots|puncture/Puncture|burst/Blowout|sidewall/Sidewall|bead/Bead failure',
 vibration:'bearing/Wheel bearings|stud/Wheel studs|nut/Loose nuts|rim/Bent rim|wheelBalance/Wheel balance|growth/Tyre growth',
 rub:'rub/Tyre rubbing',spin:'rimSlip/Rim slip'
});
group('stops','Braking',470,'Braided lines & high-temp fluid','Twin circuits & floating rotors',{
 brake:'rotor/Rotors|warp/Warped rotor|split/Cracked rotor|brakeFluid/Brake fluid|vapour/Fluid boiling|brakeLine/Hydraulic leak|master/Master cylinder|booster/Brake booster|caliper/Seized caliper|drag/Dragging brakes|bias/Brake bias|park/Handbrake|lineLock/Line lock'
});
group('safety','Aero & safety',1150,'Splitter & containment tray','Undertray, chute anchors & fire system',{
 aero:'liftFront/Front lift|wing/Rear wing|floor/Underbody flow|panel/Body panels|yaw/High-speed yaw',
 chute:'deploy/Chute release/chute|tear/Canopy tear/chute|anchor/Chute mount/chute',
 fire:'fireFuel/Fuel fire|fireOil/Oil fire|fireEngine/Engine fire|extinguisher/Fire suppression',
 impact:'shield/Scatter shield|blanket/Engine containment'
});
group('wankel','Rotary',890,'Apex seals & metering kit','Pinned housings & competition porting',{
 seal:'apex/Apex seals|side/Side seals|corner/Corner seals|housing/Rotor housing|compression/Rotor imbalance',
 rotating:'rotorBearing/Rotor bearings|eccentric/Eccentric shaft',
 water:'waterSeal/Water seals|distortion/Housing distortion',
 oil:'meter/Metering pump|premix/Premix ratio',spark:'leading/Leading plugs|trailing/Trailing plugs',
 rich:'rotaryFlood/Rotary flooding',air:'port/Porting'
},'rotary');
export function equipment({modelId,engineId='stock',auto,drive,induction,nitrous,carb,chute,bars,transbrake,spool,lsd}){
 const code=engineId==='stock'?'oem'+modelId:engineId;
 const rotary=['oem13','rew'].includes(code),belt=['oem03','oem17','rb','jz','evo'].includes(code),cable=['02','03','13'].includes(modelId);
 return {all:true,auto,manual:!auto,rotary,piston:!rotary,chain:!belt&&!rotary,belt:belt&&!rotary,
 pushrod:!rotary&&['sbf','bbf','ls','oem01','oem04','oem05','oem06','oem11'].includes(code),
 carb,efi:!carb,boost:!!induction,turbo:induction==='turbo',blower:induction==='supercharger',nitrous:!!nitrous,
 shaft:drive!=='FWD',cv:drive!=='RWD',awd:drive==='AWD',cable:!auto&&cable,hydraulic:!auto&&!cable,
 transbrake:auto&&transbrake,chute:!!chute,bars:!!bars,spool:!!spool,lsd:!!lsd&&!spool};
}
export const channels=fit=>Object.values(parts).filter(p=>fit[p.fit]&&fit[groups[p.group].fit]);
export const fuels={regular:['91 unleaded',91,1,0],premium:['98 premium',98,1,2],race:['Race petrol',110,1,5],ethanol:['E85',105,1.32,3],methanol:['Methanol',115,1.92,4]};
export const weatherAt=(ms=Date.now())=>{
 const t=Math.floor(ms/900000),wave=n=>Math.sin(t*n),temp=23+11*wave(.45),pressure=100+2*wave(.21),humidity=.52+.32*wave(.74);
 return {temp,pressure,humidity,wind:6*wave(.17),cross:4*wave(.38),rain:Math.max(0,wave(.13)-.86)*5,dust:.1+.08*wave(.71),rubber:.5+.4*wave(.32),road:temp+9+7*wave(.46),altitude:Math.round((101.3-pressure)*88+(temp-15)*36+humidity*90)};
};

const unit=v=>Math.max(0,Math.min(1,v));
const baseClimate={temp:20,road:29,humidity:.4,pressure:101.3,wind:0,cross:0,dust:.1,rubber:.5,rain:0,altitude:0};
export function initialiseSystems(record,fit,at=Date.now()){
 if(!record)return null;
 const items=channels(fit),age=Math.max(0,(at-(record.at??at))/1000);
 const climate=record.weather??baseClimate;
 const cool=(v,normal)=>normal+Math.max(0,(v??normal)-normal)*Math.exp(-age/240);
 const health=Object.fromEntries(items.map(({id})=>[id,record.health?.[id]??1]));
 return {fit,items,health,climate,rev:record.rev??0,settings:record.settings??{},upgrades:record.upgrades??{},
  fuel:record.fuel??'premium',litres:record.litres??40,charge:record.charge??1,atf:record.atf??1,
  temp:cool(record.temp,climate.temp),bottle:cool(record.bottle,climate.temp),trans:cool(record.trans,climate.temp),
  water:cool(record.water,95),oil:cool(record.oil,95),time:0,speed:0,levels:{},peak:{},failure:'',events:[],effects:{},gauges:{}};
}
import {systems as outletSystems} from './exhaust-systems-v1.16.23.mjs';
export function advanceSystems(prev,spec,car,control,step){
 if(!prev||prev.failure||car.clockS-prev.time<.05)return prev;
 const dt=car.clockS-prev.time,fit=prev.fit,c=prev.climate,u=prev.upgrades,tune=prev.settings;
 const s={...prev,time:car.clockS,health:{...prev.health},peak:{...prev.peak},events:[...prev.events],levels:{}};
 const h=car.engineConditions??{},p=car.powertrain,e=p.engine,env=car.environment,svc=env.service;
 const loss=(...keys)=>Math.max(0,...keys.map(k=>1-(prev.health[k]??h[k]??1)));
 const weak=(...keys)=>unit((loss(...keys)-.22)/.78);
 const old=key=>unit((loss(key)-.4)/.6);
 const strength=g=>u[g]===2?.72:u[g]===1?.85:1;
 const speed=Math.abs(car.launch.planar.forwardSpeedMps),accel=(speed-prev.speed)/dt/9.81;
 s.speed=speed;
 const rpm=e.omega*30/Math.PI,r=Math.min(1.6,rpm/spec.engine.designRpm),v=speed/100;
 const load=Math.max(0,e.bmepPa/spec.engine.designBmepPa),throttle=control.throttle??0;
 const boost=Math.max(0,p.boostPsi??0),psi=boost/Math.max(1,spec.engine.adders?.turbo?.psi??spec.engine.adders?.supercharger?.psi??25),shot=p.nitrousActive?1:0;
 const wheels=Object.values(car.tyreStates),brakes=Object.values(car.launch.brakes);
 const heat=unit((env.coolantC-90)/55),hotOil=unit((env.oilC-100)/65);
 const wheelHeat=Math.max(...wheels.map(w=>w.treadTempC)),disc=Math.max(...brakes.map(b=>b.temperatureC));
 const torque=Math.abs(step.driveCarrierTorqueNm)/(spec.launch.chassis.massKg*9.81);
 const spin=Object.values(car.lastTelemetry?.tyres??{}).some(w=>w.wheelspin)?1:0;
 const shunt=step.shifting||control.downshift||control.upshift?1:0;
 const coupling=Math.max(0,p.coupler.temperatureC-20)/(fit.auto?160:380);
 const brake=control.footBrake??0,braking=Math.max(0,-accel);
 const bearings=weak('main','bigEnd','bearings','rotorBearing'),badSeal=weak('bore','rings','apex','side','corner','compression');
 const surge=Math.max(0,accel-.65)*strength('lube')*(u.lube===2?.04:1);
 const viscosity=(tune.viscosity??40)-40;
 const oilDeficit=unit(Math.max(0,-viscosity)*hotOil*.008+Math.max(0,viscosity)*unit((95-env.oilC)/65)*.006+(fit.rotary?Math.max(0,5-(tune.premix??6))*.065:0)+(1-svc.oilLevel)*1.15+(1-svc.oilQuality)*.35+.08*surge+
  weak('pickup','baffle','cavitation','oilPump','gallery','oilFilter','meter')*.7+bearings*.42+hotOil*.22+loss('dilution','emulsion')*.25);
 const oilPsi=(16+49*unit(r*1.8))*(1-oilDeficit);
 const cooling=weak('core','hose','cap','coolLeak','fan','airlock','waterSeal','gasLeak','pumpVapour');
 const chargeLoss=weak('alternator','earth','short','fuse');
 s.charge=unit(prev.charge+dt*((e.running?.014:0)*(1-chargeLoss)-.006-.024*chargeLoss));
 const volts=12.6*s.charge+1.6*(1-chargeLoss)-2*weak('battery','voltage');
 const electric=unit((12-volts)/6+weak('coil','leads','order','distributor','leading','trailing')*.6);
 const blend=fuels[s.fuel]??fuels.premium,alcohol=blend[2]>1;
 const incompatible=alcohol&&u.delivery!==2;
 const power=Math.max(0,e.netTorqueNm*e.omega/745.7);
 const consumption=(e.running?.00038:0)+power*.000084*blend[2]*(1+weak('dribble','flood')*.6);
 s.litres=Math.max(0,prev.litres-dt*(consumption+.05*weak('line','fuelLeak','tank')));
 const demand=(.32*throttle+.31*load+.12*psi+.13*shot)*blend[2]/(u.delivery===2?1.65:u.delivery===1?1.2:1);
 const starvation=unit(weak('fuelPump','regulator','line','rail','fuelFilter','surge')+.45*unit((8-s.litres)/8)*Math.max(0,accel)*strength('delivery')+Math.max(0,demand-1)*.65);
 const fuelPsi=(fit.carb?6:43.5+boost)*(s.litres>0?1-starvation:0);
 const trim=(tune.mix??0)*.04+(fit.carb?(tune.jets??0)*.008:0);
 const lean=unit(starvation+weak('injector','jet','comp','nozzle','wet')*.55+(incompatible?.45:0)+Math.max(0,-trim));
 const rich=unit(weak('floatBowl','dribble','flood','rotaryFlood')+Math.max(0,trim)+(fit.rotary?Math.max(0,(tune.premix??6)-7)*.028:0));
 const intakeTemp=c.temp+psi*(u.air===2?12:u.air?20:28)+weak('cooler')*35;
 s.temp=prev.temp+(intakeTemp-prev.temp)*unit(dt*(.35+v));
 s.bottle=prev.bottle+dt*((u.spray&&!weak('heater')?29:c.temp)-prev.bottle)*.15-shot*dt*1.2;
 const bottlePsi=Math.max(250,850+(s.bottle-20)*14);
 const knock=unit((98-blend[1])/24*load+.54*lean+.32*unit((s.temp-55)/38)+heat*.43+weak('sensor','ecu')*.28);
 const boostLeak=weak('pipe','bov','shaft','rotors','pulley','boostBearing','overspeed');
 const spark=unit(electric+weak('blowout','sparkPlug')*psi*.43+(1-svc.sparkPlug.condition)*.22*psi);
 const exhaust=weak('header','gasket','cat','collector','turbine','scavenge');
 const egt=300+(450+(outletSystems[spec.exhaustExit]?.heat??0))*unit(load)+200*lean+150*exhaust+100*psi;
 const clutch=weak('glaze','slipper','plate','flywheel','release','hydClutch','cable','stator','lockup','pack','band');
 s.atf=unit(prev.atf-dt*weak('transLeak')*.02);
 const line=unit(s.atf-weak('pump','linePressure','valveBody','atf','shiftSol')*.62);
 const gear=weak('synchro','fork','teeth','manualOil','manualInput','manualOutput','planetary','flare','delay');
 const clearance=weak('bush','joint','tie','rack','bump','toe','camber','caster','towers');
 const instability=weak('stud','nut','rim','wheelBalance','bearing','imbalance','uni','centre','axle','pinion','cv','splines');
 const wheel=weak('puncture','bead','sidewall','burst','flat','rub','age');
 const circuit=weak('brakeLine','master','booster','brakeFluid','vapour','warp','split','rotor');
 const leak=weak('fuelLeak','line','tank'),oilLeak=weak('seals','pan','turboFeed');
 const flame=unit((egt-570)/200)*(leak+oilLeak+.6*weak('short'))*(u.safety===2?.28:1);
 const shiftHeat=unit((p.gearbox.temperatureC-60)/110);
 const alignment=Math.abs(tune.toe??0)+Math.abs(tune.camber??0)*.4+Math.abs(tune.caster??0)*.15;
 const timing=weak('chain','camBelt','tensioner','jump','float','rocker','lifters','pushrod','retainers');
 const crush=weak('waterEntry','hydro','waterSeal','headGasket','bridge');
 const drag=weak('drag','caliper','park','lineLock');
 const driven=weak('uni','centre','axle','pinion','cv','splines','lsd','spool','transfer','centreDiff','diffOil');
 const pressure=unit((1-circuit)*(1-.28*weak('bias','caliper')));
 const aero=weak('liftFront','wing','floor','panel','yaw');
 const shake=weak('flex','rails','welds','engineMount','boxMount','diffMount','distort','rust');
 const fuelCut=s.litres<=0||volts<6;
 const density=(c.pressure/101.3)*(293/(273+c.temp))*(1-.025*(c.humidity-.4));
 const restriction=weak('duct','vacuum','port','dust');
 const air=density*(1-.26*exhaust-.35*restriction)*(1-.002*unit((s.temp-50)/50)*50);
 const engineLoss=unit(badSeal*.36+timing*.22+spark*.55+rich*.34+lean*.65+crush*.5+weak('ecu')*.5);
 const surgeLift=unit(((prev.boost??boost)-boost)/6);
 s.boost=boost;
 const body=(car.stressState?.levels.chassis??0)*strength('shell');
 const trackGrip=1-.42*c.rain-.09*c.dust+.025*(c.rubber-.5)-Math.abs(c.road-32)*.0008;
 const flex=unit(weak('hop','bar','squat','links','springSet','breakSpring','shockHeat','bottom')+.45*shake);
 const friction=unit(1-.58*wheel-.15*clearance-.15*flex-.12*instability-.014*alignment);
 const coolingLoss=unit(cooling*.68+weak('boil','waterEntry')*.4);
 const boostTarget=1-.87*boostLeak;
 const overshoot=.18*weak('gate','creep');
 const geometry=(tune.instant??0)*.002;
 const slipHeat=clutch*(.22+throttle)*9;
 const fluidHeat=unit((disc-250)/350);
 const contamination=weak('vapour','brakeFluid');
 const brakeFade=fluidHeat*contamination;
 const brakeBias=tune.bias??0;
 s.effects={air:air*(1+overshoot*unit(psi)),oil:1-oilDeficit,knock,combustion:fuelCut?0:1-engineLoss,
  drive:Math.max(.1,(1-.45*clutch-.3*(1-line))*(1-.36*driven-.35*gear)),
  boost:boostTarget,nitrous:Math.min(1.12,bottlePsi/850)*(1-weak('solenoid','distribution','purge','nozzle')),
  brake:pressure*(1-.75*brakeFade),hand:1-weak('park'),drag,grip:Math.max(.2,trackGrip*friction*(1+geometry*unit(accel))),
  heat:coolingLoss*6-(u.water?u.water*.18:0),oilHeat:weak('oilCooler','gallery')*4-.12*(u.lube??0),
  transmissionHeat:slipHeat+(fit.auto?weak('transCore','atf','pack')*7+(1-line)*5:weak('manualOil')*5),
  cross:c.cross*(1+aero)*strength('safety'),wind:c.wind,yaw:clearance+instability+shake,
  aero:aero*.4-(u.safety??0)*.025,bar:weak('wheelie'),chute:weak('deploy','tear','anchor'),
  oilLeak,coolantLeak:weak('coolLeak','hose','waterSeal'),limp:weak('ecu','sensor')>.7,
  shiftDelay:gear*.24+(1-line)*.16,transbrake:weak('brakeSol')>.8};
 const rpmRisk=Math.max(0,r-.78);
 const wash=unit((1-svc.oilQuality)*.45+rich*.65+crush*.55+bearings*.5);
 const drive=Math.min(1.45,torque/(spec.frameLevel===4?2.2:1.55));
 const gearHeat=Math.max(0,...Object.values(car.launch.diff).map(d=>(d.temperatureC-20)/210));
 const stress={
  seal:.34*load+.22*r+.43*oilDeficit+.38*badSeal,combustion:.49*load+.32*heat+.38*knock,
  rotating:.54*r*r+.7*oilDeficit+.25*bearings,liquid:crush*1.5,oil:.32*r+.85*oilDeficit+.2*wash,
  knock:.24*load+1.1*knock+.22*heat,valve:.54*r*r+.45*timing+.28*oilDeficit,
  timing:.5*r*r+.37*timing+.29*oilDeficit,exhaust:Math.max(0,(egt-350)/850),
  surge:.22*r+.30*surge+.26*oilDeficit,contamination:.12*r+.79*wash,
  water:.26*r+.6*heat+.42*cooling,fuel:.56*demand+.72*starvation,
  rich:.14*r+.83*rich,lean:.19*load+.8*lean,spark:.28*r+.22*psi+.72*spark,
  electric:.23*r+.87*electric+.18*chargeLoss,air:.32*load+.2*psi+.43*restriction+(!svc.filter.installed?.45:0),
  boost:.43*psi+.21*r+.39*boostLeak+.21*weak('gate'),reversal:surgeLift*(.44+.72*weak('bov')),
  gas:shot*(.55*bottlePsi/850+.43*lean),backfire:shot*(.18+lean+spark),
  slip:coupling*.78+.52*clutch,shift:shunt*(.48+.48*gear+.44*(1-line))+rpmRisk*.35,
  transmission:shiftHeat*.46+.33*drive+.53*(1-line),hold:p.transbrakeActive?.38+.57*coupling:0,
  drive:drive*.72+.29*driven,vibration:.25*v+.35*drive+.4*instability,gearHeat:gearHeat*.78,
  twist:.78*body+.31*shake,corrosion:.035+.14*c.humidity+.19*c.rain,
  rub:.14*v+.34*wheel+.35*flex,impact:car.impact?Math.min(2,car.impact.vehicleAbsorbedEnergyJ/65000):0,
  bounce:.32*drive+.16*spin+.28*flex+.22*braking,alignment:.23*v+.35*clearance+.023*alignment,
  rubber:Math.max(0,wheelHeat-25)/300+.14*spin+.26*wheel,spin:.37*spin+.32*drive,
  brake:Math.max(0,disc-60)/820+.21*brake+.47*circuit+.25*drag,
  aero:.3*v*v+.27*aero+.04*Math.abs(c.cross),chute:control.manualDeploy||control.autoArmed&&car.finish?.52*v:0,
  fire:flame*1.6
 };
 s.trans=p.coupler.temperatureC;s.water=env.coolantC;s.oil=env.oilC;
 s.gauges={oilPsi,volts,fuelPsi,egt,lambda:1+lean*.32-rich*.33,boost,bottlePsi,compression:1-badSeal*.59,
  leakDown:3+badSeal*68+timing*12,oil:env.oilC,coolant:env.coolantC,disc,charge:s.temp,
  line:fit.auto?line*175:0,duty:demand*100,brake:pressure*100,atf:s.atf*100,
  blowBy:badSeal,oilLeak,coolantLeak:s.effects.coolantLeak,leak,knock,spark,flame,bearings,lean,rich};
  const special={
   bridge:weak('lift','headGasket')*.58,fracture:weak('main','seizure')*.67,rodExit:weak('bigEnd','rods')*.78,
   jump:weak('chain','camBelt','tensioner')*.58,waterEntry:weak('gasLeak','waterSeal','headGasket')*.57,
   shaft:weak('boostBearing','turboFeed')*.54,rotors:weak('boostBearing','pulley')*.59,gate:weak('bov')*.33,
   pack:(1-line)*.54,planetary:weak('pack','band')*.45,teeth:weak('synchro','fork')*.61*shunt,
   cv:weak('hop')*.44*drive,axle:weak('hop','cv','uni')*.59*drive,rails:weak('welds','rust')*.43,
   distort:weak('rails','rust')*.43,split:weak('warp')*.41*brake,burst:weak('puncture','bead')*.72*v,
   shockHeat:weak('bush','springSet')*.41,rotorBearing:weak('meter','premix')*.7,apex:weak('meter','premix')*.62,
   extinguisher:flame*.4,booster:weak('vacuum')*.35,
   fireOil:oilLeak*heat*.38,fireFuel:leak*heat*.38,
   transfer:weak('centreDiff')*.52*drive,
   manualOil:shiftHeat*.35,camBelt:old('tensioner')*.62,
   pickup:surge*.1,starter:car.clockS<1?.25:0,age:.05,premix:fit.rotary?Math.abs((tune.premix??6)-6)*.075:0,
   duty:Math.max(0,demand-.83),brakeFluid:fluidHeat*.16,vapour:brakeFade*.62,bias:Math.abs(brakeBias)*.011*brake,
   surge:starvation*.35,windage:rpmRisk*.42,boil:Math.max(0,env.coolantC-107)/80,
   cavitation:oilDeficit*.25,blowout:psi*.16,overspeed:Math.max(0,psi-1)*.45,
   contact:timing*r*.62,chain:timing*.39,heat:hotOil*.18,
   flat:braking*.1,puncture:c.dust*.34*v,camber:Math.abs(tune.camber??0)*.07*v,
   shake:instability*.2,rimSlip:spin*.22,stud:drive*.17,
   hydClutch:control.clutchPedal*.08||0,delay:gear*.45,miss:shunt*gear*.5,money:control.downshift?rpmRisk*2:0,
   metal:bearings*.52,emulsion:crush*.65,dilution:rich*.4,heater:Math.abs(s.bottle-25)/100,
   fuelSeal:incompatible?.65:0,pulley:Math.max(0,(tune.pulley??100)-100)*.02
  };
 for(const part of prev.items){
  const {id,group,source,index}=part,wear=1-prev.health[id],last=prev.levels[id]??0;
  // Oil mixing requires coolant ingress. Rich mixture and bearing wear
  // still stress the separate dilution and metal channels.
  const loadSource=id==='emulsion'?crush*.44:stress[source];
  const faultLoad=wear>.6?Math.max(0,wear-.6)*1.6*Math.min(1,loadSource*2):0;
  const force=(loadSource+(special[id]??0)+faultLoad)*(.93+(index%5)*.026)*strength(group);
  if(!Number.isFinite(force))throw Error('Invalid load on '+id);
  const target=force*(1+.8*wear);
  const tau=target>last?.37/(1+wear):1.9*(1+2*wear);
  const level=unit(last+(target-last)*(-Math.expm1(-dt/tau)));
  s.levels[id]=level;s.peak[id]=Math.max(prev.peak[id]??0,level);
  if(car.mode==='driver'){
   s.health[id]=Math.max(0,prev.health[id]-dt*(force*.000034+level**5*.0015)*(1+.42*wear));
   if(level>=1||s.health[id]===0){
    s.health[id]=0;s.failure||=id;s.events.push(id);
   }
  }
 }
 if(fuelCut&&car.mode==='driver')s.failure||=s.litres<=0?'emptyTank':'flatBattery';
 return s;
}
export const names=Object.fromEntries(Object.values(parts).map(p=>['fault_'+p.id,p.label]));
Object.assign(names,{fault_emptyTank:'Out of fuel',fault_flatBattery:'Flat battery'});
export function systemReport(state){
 const {rev,litres,fuel,charge,atf,temp,trans,bottle,water,oil,health,peak,gauges,events,failure,time}=state;
 return {rev,litres,fuel,charge,atf,temp,trans,bottle,water,oil,health,peak,gauges,events,failure,time};
}
export function systemStress(state,stress){
 if(!state)return stress;
 const levels={...stress?.levels};
 let peak=0,key='';
 for(const [id,v] of Object.entries(state.levels))if(v>peak){peak=v;key=id}
 if(key)levels['fault_'+key]=peak;
 return {...stress,levels};
}
const dependencies={
 crown:['pistons','rings'],main:['crankshaft','rods'],bigEnd:['rods','bearings'],rodExit:['block','rods'],fracture:['block'],seizure:['crankshaft','bearings'],
 pickup:['oilPump','bearings'],gallery:['bearings','cams'],metal:['bearings','oilPump'],hydro:['rods','pistons'],contact:['valves','pistons'],
 jump:['valves','cams'],camBelt:['valves'],chain:['valves'],retainers:['valves','cylinder-head'],lift:['headGasket'],bridge:['headGasket'],core:['radiator'],
 hose:['engine-cooling'],boil:['headGasket'],overspeed:['induction'],shaft:['induction'],turboFeed:['induction'],turbine:['induction'],plenum:['intake'],backfire:['intake','nitrous'],
 fuelLeak:['fuelPump'],order:['pistons'],money:['rods','valves'],teeth:['gearbox'],planetary:['gearbox'],stator:['coupler'],balloon:['coupler'],
 axle:['diff'],uni:['tailshaft'],cv:['diff'],rails:['chassis'],welds:['chassis'],crash:['chassis'],burst:['tyres'],stud:['tyres'],tear:['chute0'],
 fireFuel:['fuelPump','intake'],fireOil:['block','oilPump'],fireEngine:['block','intake']
};
export function applyConsequences(car,result){
 const sys=car.systems;
 if(!sys||car.mode!=='driver')return;
 const report=systemReport(sys),health={...sys.health};
 report.health=health;
 report.corner=faultCorner(car);
 report.primary=car.stressState?.failed??'';
 const guards=installedGuards(sys);
 const hit=(key,value)=>{if(health[key]!=null)health[key]=Math.max(0,health[key]-value)};
 const fail=car.stressState?.failed;
 const containment=sys.upgrades.safety===2?.35:sys.upgrades.safety?.65:1;
 if(fail==='rods'||fail==='pistons'){hit('rodExit',.43*containment);hit('bore',.36);hit('metal',.41)}
 if(fail==='headGasket'){hit('emulsion',.5);hit('waterEntry',.28)}
 if(fail==='coupler'||fail==='gearbox')hit('shield',.35*containment);
 if(car.impact){
  const impact=unit(car.impact.vehicleAbsorbedEnergyJ/100000)*containment;
  for(const k of ['crash','rails','distort','rim','joint','rack','panel','towers'])hit(k,impact);
 }
 // Bill collateral damage only once per type of incident.
 const broken=new Set([...sys.events,fail?.replace(/^fault_/,'')]);
 const incident=(ids,guard,part,amount)=>{
  if(ids.some(id=>broken.has(id))&&!guards[guard])hit(part,amount);
 };
 incident(['rodExit','rods','fracture','block'],'diaper','pan',.48);
 if(sys.fit.shaft)incident(['uni','centre','tailshaft'],'loop','floor',.7);
 if(sys.fit.blower)incident(['pulley','rotors','induction'],'straps','panel',.75);
 incident(['coupler','plate','balloon','flywheel','planetary','gearbox'],'scatter','floor',.46);
 if(['fireOil','fireEngine','fireFuel'].some(id=>broken.has(id))){
  if(guards.suppression)health.extinguisher=0;
  else{hit('duct',.8);hit('panel',.6);hit('leads',.67)}
 }
 for(const id of sys.events)for(const key of dependencies[id]??[]){
  if(result[key]!=null||car.engineConditions?.[key]!=null)
   result[key]=Math.max(0,(result[key]??car.engineConditions[key])-(key==='block'?containment:1)*(guards[protection[id]]?.09:.32));
 }
 if(result.coolantQuality!=null)result.coolantQuality=Math.max(0,result.coolantQuality-
  sys.time*.005*Math.max(0,1-(health.gasLeak??1),1-(result.headGasket??1)));
 if(result.coolantLevel!=null)result.coolantLevel=Math.max(0,result.coolantLevel-(sys.effects.coolantLeak??0)*sys.time*.012);
 result.systems=report;
}

// Adjust contact limits, keeping the drivetrain loaded even when the road is wet.
const contactCache=new WeakMap();
export function roadTyre(base,grip){
 const index=Math.round(grip*40);
 if(index===40)return base;
 let cache=contactCache.get(base);
 if(!cache)contactCache.set(base,cache=new Map());
 if(!cache.has(index)){
  const surfaces={...base.surfaces};
  for(const name of ['prepped','dry']){
   if(!surfaces[name])continue;
   const intact={...surfaces[name].intact};
   for(const key of ['driveMu','brakeMu','lateralMu'])if(Array.isArray(intact[key]))
    intact[key]=intact[key].map(([x,y])=>[x,y*index/40]);
   surfaces[name]={...surfaces[name],intact};
  }
  cache.set(index,{...base,surfaces});
 }
 return cache.get(index);
}
export const settings={
 mix:['Fuel trim',[-2,-1,0,1,2]],toe:['Toe °',[-1,-.5,0,.5,1]],camber:['Camber °',[-3,-2,-1,0,1]],caster:['Caster offset °',[-2,-1,0,1,2]],
 bias:['Brake bias offset %',[-10,-5,0,5,10]],rear:['Rear tyre kPa',[160,180,200,220,240]],front:['Front tyre kPa',[160,180,200,220,240]],
 instant:['Instant centre offset %',[-10,-5,0,5,10]],viscosity:['Oil grade (hot)',[20,30,40,50,60]],premix:['Premix ml/L',[0,4,6,8,10]],
 pulley:['Blower drive %',[85,95,100,105,110]],jets:['Jet trim %',[-10,-5,0,5,10]]
};
export function startChecks(record,fit){
 if(!record)return;
 const failed=channels(fit).find(k=>record.health?.[k.id]===0);
 if(failed?.id==='emulsion')throw Error('Coolant in the oil. Drain and refill with fresh oil or flush it in Service → Systems → Lubrication. Check the head gasket and seals.');
 if(failed)throw Error(failed.label+' failed. Open Service → Systems.');
 if(record.litres<=0)throw Error('Empty tank. Refuel in Service → Systems.');
 if(record.charge<.4)throw Error('Flat battery. Charge in Service → Systems.');
}
export function dynoSupply(env,record,fit,rpm){
 if(!record)return;
 const loss=(...keys)=>Math.max(0,...keys.map(k=>1-(record.health?.[k]??1)));
 const starve=Math.max(loss('line','regulator','fuelFilter','rail'),fit.efi?loss('injector','duty','comp'):loss('jet','floatBowl'));
 const spark=loss('coil','earth','sensor','ecu','leads','order','voltage');
 const seal=fit.rotary?loss('apex','side','corner','compression'):loss('bore','jump','guides','seats');
 const leak=fit.boost?loss('pipe','cooler','shaft','rotors','pulley'):0;
 const air=loss('duct','cat','vacuum','collector','header');
 const fuel=(fuels[record.fuel]?.[2]??1)>1&&record.upgrades?.delivery!==2?.36:0;
 env.airChargeFactor*=Math.max(.1,1-(air*.32+leak*.43)*unit(rpm/4500));
 env.combustionEfficiency*=Math.max(.05,1-starve*.45*unit(rpm/4000)-spark*.53-seal*.38-fuel);
}
