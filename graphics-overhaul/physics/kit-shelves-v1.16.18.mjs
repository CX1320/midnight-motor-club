import {supplier,shopCopy} from './progression-v1.16.18.mjs';
import {sizeClass} from './showroom-v1.16.3.mjs';
import {allKits,piecesFor} from './kit-pieces-v1.16.18.mjs';
import {MOTORS} from './engine-projects-v1.16.3.mjs';

// Shop categories and garage totes use different headings. Keep a single
// physical stock key even when several compatible model lines use the piece.
const air='Intake & exhaust',boost='Intake & boost',exhaust='Exhaust & cooling';
const routes={
 unit:[air,'Turbochargers',boost],roots:[air,'Superchargers',boost],
 dump:[air,'Dump pipes',exhaust],cooler:['Cooling','Intercoolers',boost],
 oil:['Short block','Oil lines','Engine'],gate:[air,'Boost control',boost],
 bypass:[air,'Boost control',boost],pulley:[air,'Pulleys',boost],
 drive:[air,'Belt drives',boost],plenum:[air,'Intake manifolds',boost],
 bottle:[air,'Nitrous bottles',boost],jets:[air,'Nitrous jets',boost],
 feed:[air,'Piping',exhaust],valves:[air,'Nitrous solenoids',boost],
 ports:[air,'Nitrous nozzles',boost],plate:[air,'Nitrous nozzles',boost],
 fogger:[air,'Nitrous nozzles',boost],loom:['Ignition','Wiring','Fuel & ignition']
};
// A shared piece needs a checkout kit that actually fits the current
// engine. Keep its physical receipt common across the different lists.
const shelves=new Map(),byMotor=new Map();
for(const entry of allKits){
 const key=entry.requiredMotor??'stock';
 if(!byMotor.has(key))byMotor.set(key,new Map());
 const group=byMotor.get(key);
 for(const part of piecesFor(entry)){
  if(!group.has(part))group.set(part,[]);
  group.get(part).push(entry);
 }
}
for(const [motor,items] of byMotor)for(const [part,kits] of items){
 const kit=kits[0],kind=part.key.split('-')[3],lead=part===piecesFor(kit)[0];
 const [group,type,category]=kind==='drive'&&motor==='hemi'?[air,'Gear drives',boost]:kind==='manifold'?(kit.adderKind==='turbo'?[air,'Manifolds',exhaust]:[air,'Intake manifolds',boost]):routes[kind];
 const names=kits.map(k=>k.line);
 const matches=names.length===allKits.filter(k=>(k.requiredMotor??'stock')===motor&&k.shopId===part.shopId&&k.fitmentModelIds[0]===part.fitmentModelId).length?
  'All '+kit.brand+' '+({supercharger:'blower',turbo:'turbo',nitrous:'nitrous'})[part.adderKind]+' kits for this car.':
  'Fits '+names.join(', ')+'.';
 const spec=part.name.split(' · ');
 const title=part.adderKind==='nitrous'&&lead?kit.line+' '+spec[0]:spec[0];
 const name=kit.brand+' '+title+' · '+(spec[1]||names[0]+(names.length>1?' + '+(names.length-1)+' more':''));
 const item={...part,shopId:supplier(kit),group,type,category,name,line:title,retail:true,revision:kit.revision,
  ...(lead&&kit.requiredMotor?{requiredMotor:motor,compatibility:MOTORS[motor].name}:{}),
  fitmentModelIds:kit.fitmentModelIds,fitmentTransmissions:kit.fitmentTransmissions,
  id:'piece-'+part.key,pieceKey:part.key,kitId:kit.id,kitLead:lead,kitName:kit.name,
  description:lead?kit.name.split(' · ').slice(1).join(' · ')+'. Open the checklist to fit all six pieces.':matches};
 items.set(part,shopCopy(item));
 if(!shelves.has(part.key))shelves.set(part.key,shopCopy(item));
}
export const shelfPiece=key=>shelves.get(key);
export function shopPieces(shopId,model,inventory,motor){
 const held=new Set();
 for(const item of inventory){
  if(item.source==='kitPiece')held.add(item.pieceKey);
  if(item.fittedPlate&&item.adderKind&&item.condition>0)for(const piece of piecesFor(item))held.add(piece.key);
 }
 return [...byMotor.get(motor??'stock').values()].filter(p=>p.shopId===shopId&&p.fitmentModelId===sizeClass(model))
  .map(p=>({...p,owned:held.has(p.key)}));
}
