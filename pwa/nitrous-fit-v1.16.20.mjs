import {piecesFor} from '../graphics-overhaul/physics/kit-pieces-v1.16.20.mjs';
import {spraySpec} from '../graphics-overhaul/physics/cs-hardware-v1.16.3.mjs';

// An assembly owns its installed pieces. Loose tote inventory never fills
// gaps. A C&S bottle uses the work fitted to this plate instead.
export function completeKit(item){
 const pieces=piecesFor(item);
 return pieces.length>0&&pieces.every(piece=>Number.isSafeInteger(item.pieceHealth?.[piece.key])&&item.pieceHealth[piece.key]>0);
}
export function readyNitrous(part,plate,instance,work,fuel){
 if(!part||!instance||part.id!==instance||part.fittedPlate!==plate||part.fittedSlot!=='nitrous'||
    part.slot!=='nitrous'||!(part.condition>0)||part.health===0||!((part.bottleRemaining??1)>0))return false;
 if(part.modular){
  const spray=spraySpec(work);
  return !!spray&&!(spray.solenoid==='Dry'&&fuel==='Carby');
 }
 return part.adderKind==='nitrous'&&completeKit(part);
}
export function raceUpgrades(fitted){
 return fitted.filter(p=>p.source!=='kitPiece'&&p.fittedPlate!==''&&(p.slot!=='nitrous'||p.sprayReady===true))
  .map(({catalogId,condition,bottleRemaining})=>({catalogId,condition,...(bottleRemaining!=null?{bottleRemaining}:{})}));
}
