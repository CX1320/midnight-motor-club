import {candidates as original} from './cash-builds-v1.16.11.mjs';
import {measured} from './cash-qualifying-v1.16.6.mjs';
import {range,fits} from './workshop-catalog-v1.16.16.mjs';
import {modelIds} from './showroom-v1.16.3.mjs';

// Base each progression package on a real factory transmission. No paid
// conversion, tub, race fuel or C&S parts on the three lower shelves.
export function candidates(){
 const all=original(),fresh=all.filter(b=>b.engineId==='stock'&&!Object.keys(b.work).length);
 for(const id of modelIds){
  const factory=fresh.find(b=>b.modelId===id&&b.transmission==='automatic')??fresh.find(b=>b.modelId===id);
  for(const [level,shop] of ['vanta','overpass','rookline'].entries()){
   const slots=['tyres','intake','exhaust','cam','diff','brake-pads'].slice(0,2+2*level);
   const upgrades=slots.map(slot=>range.find(p=>p.slot===slot&&p.shopId===shop&&!p.requiresTubs&&!p.adderKind&&
    !p.requiredMotor&&fits(p,id,factory.transmission))).filter(Boolean).map(p=>({catalogId:p.id,condition:100}));
   if(upgrades.length)fresh.push({...factory,upgrades});
  }
  const tuned=all.filter(b=>b.modelId===id&&b.engineId!=='stock'&&measured[JSON.stringify(b)]>0)
   .sort((a,b)=>measured[JSON.stringify(a)]-measured[JSON.stringify(b)]);
  fresh.push(...tuned.slice(0,2));
 }
 // Time all existing custom two-speed builds again with the new rubber.
 fresh.push(...all.filter(b=>b.work.customBox));
 for(const shop of ['vanta','overpass','rookline'])fresh.push(proCar(shop));
 return [...new Map(fresh.map(b=>[JSON.stringify(b),b])).values()];
}

// Street qualifier and strip test share the same purchasable driveline.
export function proCar(shop,tyre='mt-300-135-15'){
 const ids=range.filter(p=>p.id.startsWith('pro16_'+shop+'_')&&fits(p,'01','automatic')).map(p=>p.id);
 ids.push('cs161-01-'+tyre,'mm10_vanta_01_auto','mm10_vanta_01_converter','mm10_rookline_01_bravex-diff');
 const upgrades=ids.map(catalogId=>({catalogId,condition:100}));
 const work={frame:4,bars:1,chutes:2,autoRatios:[155,100],customBox:1,diffRatio:[305],stallRpm:[3200],'fuel-hemi':'Carby'};
 const service={carbyByEngine:{hemi:{mixture:1,mainJet:2,secondaryJet:2}}};
 const controllers={boostRamp:55,transLaunch:24,proShift:8400,coupling:85,antiLag:1,aero:2,squat:100,lockup:220};
 if(tyre.startsWith('mt'))Object.assign(controllers,{transLaunch:12,boostRamp:66});
 return {modelId:'01',engineId:'hemi',transmission:'automatic',work,upgrades,controllers,service,launch:tyre.startsWith('mt')?.80:1,conditions:{}};
}
