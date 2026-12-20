import {cageKg,frameKg,chuteKg,reductionKg,driveDelta,drivetrain,fuelSystem} from './cs-hardware-v1.16.3.mjs';
import {byId,cutLayouts,sizeClass} from './showroom-v1.16.3.mjs';
// Game estimates in kg. Each engine value is an assembly including the
// standard internals, so only changes from those parts affect the vehicle.
// Gen 2 Coyote 445 lb reference, Ford Performance FPP_Gen_2_Coyote_Technical_Reference_2-16.pdf.
import {STARTER_CHASSIS_ANCHORS} from './starter-chassis-anchors-v1.16.3.mjs';
import {factoryField,MOTORS} from './engine-projects-v1.16.3.mjs';
import {chassisTune,fittedSafety} from './raceworks-v1.16.7.mjs';
export const engineKg=(model,engine)=>engine==='coyote'?202:MOTORS[engine]?.engineMass??byId[model]?.estimate.engineMass??({'01':175,'02':95,'03':110}[model]??110);
const layouts={...cutLayouts,...factoryField('family'),ls60:'v8',ls:'v8',coyote:'v8',barra:'i6',k24:'i4',hemi:'v8',bbf:'v8',sbf:'v8'};
const layoutOf=(model,engine)=>layouts[engine]??byId[model]?.layout??(model==='01'?'v6':'i4');
const rows={
 block:[37,68,54,79],crankshaft:[13,24,18,23],pistons:[1.8,3,2.9,3.9],rods:[2.3,4.1,3.8,5.2],bearings:[.35,.59,.48,.65],
 'cylinder-head':[15,24,26,32],cams:[4,6.5,4.1,4.6],'valve-springs':[.7,1,.65,.92],valvetrain:[1.8,3.1,2.6,3.5],
 headgasket:[.2,.32,.38,.47],radiator:[4.2,6,5.8,6.5],'engine-cooling':[4,6,5.5,6],intake:[4,6,5,6],exhaust:[7,10,11,13],
 plug:[.2,.3,.3,.4],filter:[.35,.52,.48,.52]
};
const perModel={manual:[47,26,32],automatic:[68,46,56],clutch:[8,5,5.8],converter:[13,10,10.5],tyres:[38,27,30],diff:[28,18,9],
 // Estimated kg per axle pair. Dampers exclude the separately sold coils.
 'front-springs':[8.4,5.2,5.4],'rear-springs':[7.2,4.6,4.2],
 'front-shocks':[9.6,6.4,7.2],'rear-shocks':[4.8,3.6,5.6],
 'front-brake':[1.9,1.2,1.3],'rear-brake':[1.4,.9,1],pads:[3.3,2.1,2.3]};
const alias={headGasket:'headgasket',cam:'cams','brake-pads':'pads',chute0:'chutes',chute1:'chutes'};
const round=n=>Math.round(n*1000)/1000;
export function partKg(p,{modelId='01',engine='stock',transmission='manual'}={}){
 // Count installed hardware once, after the separate pieces have been assembled.
 if(Number.isFinite(p.kg))return p.kg;
 if(p.modular)return round(p.massDelta-(1-(p.bottleRemaining??1))*p.physics.bottleLb*.45359237);
 const physical=p.slot??p.fittedSlot;
 if(physical==='induction'||physical==='nitrous')return round(p.massDelta??0);
 const [motor,k]=(p.part||p.wearKey||p.key||'').split('/');
 const blockMotor=physical==='block'&&p.blockMotor;
 const layout=blockMotor?layoutOf(modelId,blockMotor):p.layout??(['i4','i6','v6','v8','rotary'].includes(motor)?motor:layoutOf(modelId,k?motor:engine));
 const i=['i4','i6','v6','v8'].indexOf(layout==='rotary'?'i4':layout),m=Number(sizeClass(modelId))-1;
 // Loose blocks use the casting for the new motor, even when viewed on a different car.
 if(blockMotor)return round(rows.block[i]+(p.massDelta??0));
 // A special piston, cam or intake kit still displaces the matching engine assembly.
 const raw=['pistons','cam','intake'].includes(physical)?physical:k??p.kind??p.family??p.componentType??p.key??p.slot;
 let slot=alias[raw]??raw;
 if(p.contents)return round(4.35+5.2+rows.filter[i]+rows.plug[i]+rows.headgasket[i]);
 if(p.volumeLitres)return round(p.volumeLitres*.87);
 if(p.source==='raceworks'){
  if(slot==='frame')return frameKg[Number(p.id?.split('-').at(-1)??p.level)];
  if(slot==='cage')return cageKg[p.level];
  if(slot==='chutes')return p.level*chuteKg;
  if(slot==='swap')slot=p.level;
  if(slot==='diffRatio')return 5.5;
  if(slot.endsWith('Ratios'))return p.editor===5?11:p.editor===2?5:7;
  if(slot.endsWith('-head'))slot='cylinder-head';
  if(slot.endsWith('-block'))slot='block';
 }
 const auto=(p.transmission??transmission)==='automatic';
 if(slot==='gearbox')slot=auto?'automatic':'manual';
 if(slot==='coupler')slot=auto?'converter':'clutch';
 let kg=rows[slot]?.[i]??perModel[slot]?.[m]??({oil:4.35,coolant:5.2,chutes:chuteKg,oilfilter:.4,fuelfilter:.25,brakefluid:1.05})[slot];
 if((p.premium||p.billet||p.source==='raceworks')&&slot==='block')kg*=.77;
 if((p.premium||p.billet||p.source==='raceworks')&&slot==='cylinder-head')kg*=.91;
 if(p.retail)return round(kg+p.massDelta);
 if(p.family&&p.source!=='original')kg=({intake:kg+1.2,exhaust:kg*.66,cams:kg*1.07,clutch:kg*.91,converter:kg*.83,diff:kg+2.4,tyres:kg+5.6,pads:kg+.35})[slot]??kg;
 return round(kg);
}
export const kgText=n=>Number.isFinite(n)?Number(n.toFixed(2)).toLocaleString('en-AU',{maximumFractionDigits:2})+' kg':'';
export function vehicleMass({modelId,transmission,engine='stock',work={},fitted=[],service={},cage='none',parachutes=0}){
 const ctx={modelId,engine,transmission};
 const anchor=STARTER_CHASSIS_ANCHORS[modelId];
 const hardware=fittedSafety({cage,parachutes},work);

 const installed=slot=>fitted.find(p=>p.slot===slot||p.fittedSlot===slot);
 const component=slot=>partKg(installed(slot)??{slot},ctx);
 // The swap assembly already includes its nominal block, even on a smaller donor car.
 const block=installed('block');
 const delta=slot=>slot==='block'&&block?.blockMotor?(block.massDelta??0):component(slot)-partKg({slot},ctx);
 const gearbox=component('gearbox');
 const tyreDelta=delta('tyres');
 const brakeDelta=delta('front-brake')+delta('rear-brake');
 const suspensionDelta=delta('front-springs')+delta('rear-springs')+delta('front-shocks')+delta('rear-shocks');
 let engineMass=engineKg(modelId,engine)+component('induction')+delta('intake')+delta('exhaust')+delta('cam');
 for(const k of ['block','crankshaft','pistons','rods','bearings','cylinder-head','valve-springs','valvetrain','radiator','engine-cooling','headGasket'])engineMass+=delta(k);
 for(const [slot,part] of [['block','block'],['head','cylinder-head']]){
  if(work[engine+'-'+slot])engineMass+=partKg({slot:part,premium:true},ctx)-partKg({slot:part},ctx);
 }
 if(service.filter?.installed===false)engineMass-=partKg({slot:'filter'},ctx);
 if(service.sparkPlug?.installed===false)engineMass-=partKg({slot:'plug'},ctx);
 const oil=service.oilLevel??(service.oilPercent??100)/100,coolant=service.coolantLevel??(service.coolantPercent??100)/100;
 const fluids=(oil-1)*4.35+(coolant-1)*5.2;
 const swapCorrection=modelId==='02'&&transmission==='automatic'?25:0;
 const gearSet=transmission==='automatic'?(work.autoRatios?.length===2?-3:work.autoRatios?.length===3?-1:0):0;
 const chassis=chassisTune(work.frame??0,hardware.cage,drivetrain(modelId,work)==='RWD'?'rear':'front');
 const conversion=driveDelta(modelId,work)+(fuelSystem(modelId,engine,work)===fuelSystem(modelId,engine)?0:fuelSystem(modelId,engine,work)==='EFI'?2:-2);
 const extras=(work.jet?0.03:0)+(work.solenoid==='Wet'?1.1:work.solenoid==='Dry'?.55:0)+
  ({Plate:.65,Fogger:.3,'Direct port':1.6}[work.nozzle]??0)+['timer','button','wot'].filter(k=>work[k]!=null).length*.12;
 // A full tube-frame car replaces the steel shell and interior. Keep
 // engine, tyres, transmission and fitted equipment as separate masses.
 const shell=work.frame===4?1050+engineKg(modelId,'stock')-175:(anchor.kerbMassKg[transmission]??1491);
 const kg=round(shell+swapCorrection+engineMass-engineKg(modelId,'stock')+
  chassis.massDelta+component('nitrous')+delta('gearbox')+brakeDelta+suspensionDelta+delta('coupler')+delta('diff')+delta('brake-pads')+tyreDelta+gearSet+hardware.parachutes*chuteKg+(work.bars?12:0)+fluids+reductionKg[work.reduction??0]+conversion+extras);
 return {kg,engineMass:round(engineMass),gearbox:gearbox+gearSet,tyres:component('tyres'),coupler:component('coupler'),
  pads:component('brake-pads')+brakeDelta,diff:component('diff'),tyreDelta,frontDelta:engineMass-engineKg(modelId,'stock')};
}
