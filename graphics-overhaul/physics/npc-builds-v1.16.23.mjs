import {candidates as original} from './cash-builds-v1.16.11.mjs';
import {measured} from './cash-qualifying-v1.16.6.mjs';
import {range,fits} from './workshop-catalog-v1.16.23.mjs';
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
 const controllers={boostRamp:55,launchBoost:24,proShift:8400,coupling:85,antiLag:1,aero:2,squat:100,lockup:220};
 if(tyre.startsWith('mt'))Object.assign(controllers,{launchBoost:12,boostRamp:66});
 return {modelId:'01',engineId:'hemi',transmission:'automatic',work,upgrades,controllers,service,launch:tyre.startsWith('mt')?.80:1,conditions:{}};
}

// Extra Cash Days entries never replace a named Macca's booking.
import {STARTER_SPECS} from './starter-specs-v1.16.3.mjs';
import {checkedBuild} from './raceworks-v1.16.7.mjs';
import {swapSlots,motorFits} from './swap-fitment-v1.16.16.mjs';
import {canSwap} from '../../pwa/engine-store-v1.16.23.mjs';
export function cashCandidates(){
 const builds=candidates();
 for(const modelId of modelIds){
  if(!canSwap(modelId,'hemi'))continue;
  const shelf=range.filter(p=>p.enabled&&fits(p,modelId,'automatic')&&motorFits(p,'hemi'));
  const tyre=shelf.filter(p=>p.dragUse==='Street'&&p.treadPattern==='drag-radial')
   .sort((a,b)=>b.widthMm-a.widthMm||b.diameterIn-a.diameterIn)[0];
  const drive=['gearbox','coupler','diff'].map(slot=>shelf.find(p=>p.slot===slot&&p.id.endsWith(slot==='gearbox'?'_auto':slot==='coupler'?'_converter':'_bravex-diff')&&p.shopId===(slot==='diff'?'rookline':'vanta')));
  if(!tyre||!drive.every(Boolean))continue;
  for(const block of shelf.filter(p=>!p.house&&p.blockMotor==='hemi')){
   const parts=['block',...swapSlots].map(slot=>slot==='block'?block:shelf.filter(p=>!p.house&&p.slot===slot&&p.requiredMotor==='hemi'&&p.shopId===(block.shopId==='raceworks'?'rookline':block.shopId))
    .sort((a,b)=>b.price-a.price)[0]);
   if(!parts.every(Boolean))continue;
   const kits=shelf.filter(p=>p.adderKind==='turbo'&&p.requiredMotor==='hemi'&&(block.shopId==='raceworks'||p.shopId===block.shopId))
    .sort((a,b)=>b.physics.flowHp-a.physics.flowHp||b.physics.psi-a.physics.psi);
   if(!kits.length)continue;
   const build=proCar('rookline');
   build.modelId=modelId;
   build.upgrades=[...parts,kits[0],tyre,...drive].map(p=>({catalogId:p.id,condition:100}));
   if(!STARTER_SPECS[modelId].automatic)build.work.swap='automatic';
   if(STARTER_SPECS[modelId].drive==='AWD')build.work.drivetrain='RWD';
   if(block.shopId==='raceworks'){
    build.work.reduction=3;build.controllers.aero=1;build.launch=.85;
   }
   checkedBuild(build.work);
   builds.push(build);
   // Trial each new turbo series on a reference chassis of its size.
   if(['01','02'].includes(modelId)&&block.shopId!=='raceworks'){
    for(const kit of kits.slice(1)){
     builds.push({...build,upgrades:build.upgrades.map(p=>p.catalogId===kits[0].id?{...p,catalogId:kit.id}:p)});
    }
   }
  }
 }
 return [...new Map(builds.map(b=>[JSON.stringify(b),b])).values()];
}
