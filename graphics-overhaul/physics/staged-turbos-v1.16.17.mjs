import {competitionKits} from './pro-hardware-v1.16.16.mjs';
// Compatible entry and intermediate packages retain the same six-piece workflow.
export const steps=competitionKits.map(base=>{
 const [line,psi,flowHp,lagS,mm,priceFactor]={
  vanta:['Street 588',15,2200,.22,62,.32],
  overpass:['Club 588',30,3200,.26,76,.51],
  rookline:['Outlaw 588',47,4400,.31,88,.71]
 }[base.shopId];
 const id=base.id.replace('pro16_','step17_');
 const pieceSpecs=base.pieceSpecs.map(([key,name,cost,extra],i)=>[
  key.split('-')[0]+'-step588-'+mm,
  line+' '+['twin '+mm+' mm turbos','manifolds','dump pipes','intercooler','oil lines','gates · '+psi+' psi'][i],
  Math.round(cost*priceFactor/10)*10,extra]);
 return {...base,id,partId:id,line,pieceSpecs,name:base.brand+' '+line+' · Twin '+mm+' mm · '+psi+' psi',
  description:psi+' psi · Twin turbo conversion for the 588 family.',price:pieceSpecs.reduce((n,r)=>n+r[2],0),
  massDelta:Math.round(35+mm*.32),physics:{psi,flowHp,lagS,efficiency:.8,spoolRpm:2200+mm*15}};
});
