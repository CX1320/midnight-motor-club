import {steps} from './staged-turbos-v1.16.19.mjs';
import {competitionKits} from './pro-hardware-v1.16.16.mjs';
import {swapAdders} from './swap-adders-v1.16.0.mjs';
import {powerAdders} from './power-adder-catalog-v1.16.0.mjs';

// Chassis, distributor and hardware interface all participate in fitment.
// The AUD split is a game estimate. Price the five supporting parts first,
// then allocate the rest of the original supply quote to the unique part.
export const allPieces=new Map();
const kits=new Map(),none=Object.freeze([]);
export function piecesFor(item){
 return kits.get(item?.catalogId??item?.partId??item?.id)??none;
}

// Compressor frame, inducer mm, manifold flange, dump pipe diameter,
// intercooler width, actuator or external wastegate size in mm.
const turboSizes={
 Whippet:['T20',38,'T2',57,450,0],Kestrel:['T25',42,'T2',57,450,0],
 Willywilly:['T28',47,'T2',63,550,0],Southerly:['G25',48,'G25',63,550,40],
 Tempest:['G30',54,'G30',76,600,45],Monarch:['G30',58,'G30',76,600,45],
 Outback:['G35',62,'G35',89,650,50]
};
function turboParts({line,physics:{psi},fitmentModelIds:[model]}){
 const [frame,mm,flange,pipe,core,gate]=turboSizes[line];
 const intake={450:910,550:1140,600:1530,650:1790}[core];
 const exhaust={T2:740,G25:1100,G30:1330,G35:1530}[flange]+(model==='01'?580:0);
 return [
  ['unit-'+frame+'-'+mm,line+' '+frame+' turbo · '+mm+' mm'],
  ['manifold-'+flange,flange+' exhaust manifold',exhaust],
  ['dump-'+frame+'-'+pipe,frame+' dump pipe · '+pipe+' mm',{57:420,63:565,76:880,89:1100}[pipe]],
  ['cooler-'+core,'Intercooler + pipes · '+core+' mm',intake],
  // The compressor includes the bearing-specific restriction and adapters.
  ['oil-an4','Oil feed + drain · AN4/10',175],
  ['gate-'+frame+'-'+gate+'-'+psi,(gate?gate+' mm wastegate':frame+' actuator')+' · '+psi+' psi',
   {0:250,40:490,45:615,50:720}[gate]]
 ];
}

// Matched inlet bolt patterns and belt lengths are specific to the rotor
// pack on each car. The bypass valve uses a common port on that chassis.
const blowerSizes={Wallaby:[1320,410],Brolga:[1740,500],Wombat:[1900,900],Brumby:[2300,1320]};
function blowerParts({line,physics:{psi},fitmentModelIds:[model]}){
 const six=model==='01',cc=blowerSizes[line][six?0:1],cooled=psi>=9;
 const port=six?38:25,ribs=psi>=11?8:6;
 return [
  ['roots-'+cc,line+' Roots · '+cc+' cc/rev'],
  ['manifold-'+cc,'Inlet manifold · '+cc+' cc',six?1150:695],
  ['pulley-'+cc+'-'+psi,cc+' pulley pair · '+psi+' psi',ribs===8?510:345],
  ['drive-'+cc+'-'+ribs,cc+' belt drive · '+ribs+' rib',ribs===8?740:525],
  ['bypass-'+port,'Bypass valve · '+port+' mm',six?245:185],
  cooled?['cooler-'+cc,cc+' charge cooler + pump',psi>=11?1880:1390]:
   ['plenum-'+cc,cc+' inlet plenum',six?445:315]
 ];
}

function nitrousParts({physics:{shotHp,bottleLb},fitmentModelIds:[model]}){
 const six=model==='01',carb=model==='02',ports=six?6:4,direct=shotHp>75;
 const jetType=direct?'port'+ports:carb?'plate':'fogger';
 const high=shotHp>=75,switched=shotHp>=50;
 return [
  ['jets-'+jetType+'-'+shotHp,(direct?'Port':carb?'Plate':'Fogger')+' jet set · '+shotHp+' hp'],
  ['bottle-'+bottleLb,bottleLb+' lb bottle + mounts',585,{bottle:true}],
  ['feed-an4','Braided feed · AN4',145],
  high?['valves-high','High-flow solenoid pair',710]:['valves-std','Wet solenoid pair',312],
  direct?['ports-'+ports,ports+' foggers + distribution',six?915:695]:
   carb?['plate','Carburettor plate',189]:['fogger','Single wet fogger',125],
  switched?['loom-pressure','Loom + pressure switch',358]:['loom','Arming loom + relay',154]
 ];
}

const designs={turbo:turboParts,supercharger:blowerParts,nitrous:nitrousParts};
export const allKits=[...powerAdders,...swapAdders,...steps,...competitionKits];
for(const kit of allKits){
 const {shopId,adderKind,fitmentModelIds:[fitmentModelId],category,type,componentType}=kit;
 const parts=kit.pieceSpecs?.map(row=>[...row])??designs[adderKind](kit);
 parts[0][2]=kit.price-parts.slice(1).reduce((sum,p)=>sum+p[2],0);
 const pieces=parts.map(([part,name,price,extra])=>{
  const key=[shopId,fitmentModelId,adderKind,part.toLowerCase()].join('-');
  if(!Number.isSafeInteger(price)||price<=0)throw Error('Invalid price for '+key);
  const shared=allPieces.get(key);
  if(shared){
   if(shared.name!==name||shared.price!==price)throw Error('Conflicting kit piece '+key);
   return shared;
  }
  const piece=Object.freeze({key,name,price,adderKind,fitmentModelId,shopId,category,type,componentType,...extra});
  allPieces.set(key,piece);
  return piece;
 });
 kits.set(kit.id,Object.freeze(pieces));
}
