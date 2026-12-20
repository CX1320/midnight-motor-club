// MMC fictional competition lines. Shared 588 dimensions allow mixed internals.
// Per-shop compressor flow, response and long-block margins are game tuning.
import {swapParts} from './swap-parts-v1.16.0.mjs';
import {swapAdders} from './swap-adders-v1.16.0.mjs';
const details={
 pistons:'Eight forged pistons with matched pins and rings.',
 'valve-springs':'Dual springs and titanium retainers to control valve float.',
 valvetrain:'Roller lifters, pushrods, shaft rockers and sixteen valves.'
};
export const competitionParts=[],competitionKits=[];
const labels={block:'billet block',crankshaft:'billet crank',pistons:'forged pistons',rods:'billet rods',bearings:'coated bearings','cylinder-head':'CNC heads',cam:'roller cam','valve-springs':'dual springs',valvetrain:'shaft rockers',headGasket:'copper gaskets'};
for(const [i,[shopId,brand,line,mm,psi,flowHp,lagS]] of [
 ['vanta','Vanta','Pulse',98,65,5600,.32],
 ['overpass','Overpass','Tempest',102,65,5900,.36],
 ['rookline','Rookline','Apex',106,65,6250,.39]
].entries()){
 for(const p of swapParts.filter(p=>p.requiredMotor==='hemi')){
  const id='pro16_'+shopId+'_588_'+p.slot,physics={...p.physics};
  if(physics.limit){physics.limit+=.32+.04*i;physics.ultimate+=.40+.04*i;physics.fatigue*=.72;}
  if(p.slot==='block')physics.pressureMargin=.86+.055*i;
  if(p.slot==='cylinder-head')physics.high=1.055+.01*i;
  if(p.slot==='cam')physics.high=1.04+.008*i;
  competitionParts.push({...p,id,partId:id,shopId,brand,line,physics,name:brand+' '+line+' 588 · '+labels[p.slot],
   description:p.slot==='block'?'Bare billet 588. Remove your engine first. Takes nine matching 588 internals.':
     'Fits all 588 blocks. '+(details[p.slot]??p.description),price:Math.round(p.price*(1.08+i*.1)/10)*10});
 }
 for(const model of ['01','02']){
  const base=swapAdders.find(p=>p.id==='mm13_overpass_'+model+'_hemi_cyclone');
  const id='pro16_'+shopId+'_'+model+'_588_twins',title=line+' 588';
  const pieceSpecs=base.pieceSpecs.map(([key,name,cost,extra],j)=>[
   key.split('-')[0]+'-pro588-'+mm,
   [title+' twin '+mm+' mm turbos',title+' twin manifolds',title+' twin dumps',title+' water intercooler',title+' twin oil lines',title+' gates · '+psi+' psi'][j],
   Math.round(cost*(1.32+i*.14)/10)*10,extra]);
  competitionKits.push({...base,id,partId:id,shopId,brand,line:title,pieceSpecs,name:brand+' '+title+' · Twin '+mm+' mm',
   price:pieceSpecs.reduce((n,row)=>n+row[2],0),massDelta:73+i*3,
   physics:{psi,flowHp,lagS,efficiency:.80,spoolRpm:4200+i*200},
   description:psi+' psi · 588 only. Fit competition internals and cooling before a pull.'});
 }
}
