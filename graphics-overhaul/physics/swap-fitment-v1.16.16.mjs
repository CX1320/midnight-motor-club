import {MOTORS,SETS} from './engine-projects-v1.16.3.mjs';

// Wear records use "cams", whereas the physical upgrade uses "cam".
export const swapSlots=Object.freeze(['crankshaft','pistons','rods','bearings',
 'cylinder-head','cam','valve-springs','valvetrain','headGasket']);
export const inLongBlock=slot=>slot==='block'||slot==='cams'||swapSlots.includes(slot);
export function motorFits(item,motor){
 if(item.blockMotor)return true; // Installing this part changes the required family.
 if(item.requiredMotor)return motor===item.requiredMotor;
 // Conversion manifolds, blower drives and injection patterns follow the
 // motor. Compatible loose pieces are shared when the kit is reassembled.
 if(item.adderKind)return !motor;
 return !motor||(!inLongBlock(item.slot)&&!['intake','exhaust'].includes(item.slot));
}
export function swapStatus(project,upgrades){
 const motor=project?.swapBlock?.motor;
 if(!motor)return '';
 const count=swapSlots.filter(slot=>upgrades.some(p=>p.fittedSlot===slot&&p.requiredMotor===motor)).length;
 const block=upgrades.find(p=>p.fittedSlot==='block'&&p.catalogId?.startsWith('pro16_'));
 const name=block?block.brand+' '+block.line+' 588':MOTORS[motor].name;
 return name+' · '+count+'/'+swapSlots.length+' internals';
}
export function requireComplete(info){
 const missing=info.rows?.find(row=>row.missing&&inLongBlock(row.slot));
 if(missing)throw Error('Missing '+missing.name+'. Fit matching parts before running.');
}
export function validateLongBlock(engine,fitted){
 const motor=fitted.block?.blockMotor;
 if(motor){
  if(motor!==engine||Object.values(fitted).some(p=>!motorFits(p,motor)))throw Error('Parts must match the fitted block.');
  if(swapSlots.some(slot=>fitted[slot]?.requiredMotor!==motor))
   throw Error('Missing matching internals. Check Service & Repairs.');
  if(['block',...swapSlots].some(slot=>fitted[slot].condition<=0))throw Error('Replace failed parts before running.');
 }else if((engine!=='stock'&&!Object.hasOwn(SETS,engine))||Object.values(fitted).some(p=>p.requiredMotor)){
  throw Error('Missing matching block.');
 }
}
