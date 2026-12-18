// Server-only wire boundary. JSON clients may send complete control snapshots,
// never elapsed time, torque, positions, QTE grades or results.
import {REACTION_DIRECTIONS} from '../../graphics-overhaul/physics/lane-qte.mjs';
const analog=['throttle','clutchPedal','footBrake','handbrake'];
const digital=['upshift','downshift','transbrake','bump','manualDeploy','autoArmed','diffLock','starter','selectReverse','selectForward'];
export const INPUT_STALE_MS=350;
export const MAX_INPUTS_PER_SECOND=120;
const exact=(value,allowed,name)=>{
 if(value===null||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new RangeError('Invalid '+name);
 for(const k of Reflect.ownKeys(value))if(!allowed.includes(k)||!Object.hasOwn(Object.getOwnPropertyDescriptor(value,k),'value'))throw new RangeError('Unknown '+name+' field');
};
export function normalizeRaceInput(message,matchId){
 exact(message,['matchId','sequence','controls'],'race packet');
 if(message.matchId!==matchId||!Number.isSafeInteger(message.sequence)||message.sequence<0)throw new RangeError('Invalid race packet identity or sequence');
 const c=message.controls;
 exact(c,[...analog,...digital,'heldDirections'],'controls');
 const out={};
 for(const k of analog){
  if(!Object.hasOwn(c,k)||!Number.isFinite(c[k])||c[k]<0||c[k]>1)throw new RangeError('Invalid pedal '+k);
  out[k]=c[k];
 }
 for(const k of digital){
  if(Object.hasOwn(c,k)&&typeof c[k]!=='boolean')throw new RangeError('Invalid button '+k);
  out[k]=c[k]===true;
 }
 const held=Object.hasOwn(c,'heldDirections')?c.heldDirections:{};
 exact(held,REACTION_DIRECTIONS,'QTE directions');
 out.heldDirections={};
 for(const k of REACTION_DIRECTIONS){
  if(Object.hasOwn(held,k)&&typeof held[k]!=='boolean')throw new RangeError('Invalid QTE direction');
  out.heldDirections[k]=held[k]===true;
 }
 return {sequence:message.sequence,controls:out};
}
export const safeRaceControls=()=>({throttle:0,clutchPedal:1,footBrake:1,handbrake:0,heldDirections:{}});
export function initialInputState(nowMs){return {sequence:-1,receivedAtMs:null,windowStartedMs:nowMs,windowCount:0,controls:safeRaceControls()};}
export function acceptRaceInput(previous,packet,nowMs){
 if(packet.sequence<=previous.sequence)throw new RangeError('Stale or replayed race input');
 if(!Number.isFinite(nowMs)||nowMs<previous.windowStartedMs||previous.receivedAtMs!==null&&nowMs<previous.receivedAtMs)throw new RangeError('Invalid trusted server clock');
 const freshWindow=nowMs-previous.windowStartedMs>=1000;
 const count=freshWindow?1:previous.windowCount+1;
 if(count>MAX_INPUTS_PER_SECOND)throw new RangeError('Race input rate exceeded');
 return {sequence:packet.sequence,receivedAtMs:nowMs,windowStartedMs:freshWindow?nowMs:previous.windowStartedMs,windowCount:count,controls:packet.controls};
}
export function controlsAtServerTime(input,nowMs,starterTorqueNm){
 if(input.receivedAtMs===null||nowMs-input.receivedAtMs>=INPUT_STALE_MS)return safeRaceControls();
 // Starter strength may ONLY come from a trusted fitted vehicle definition.
 return {...input.controls,starter:input.controls.starter&&starterTorqueNm>0,
  starterTorqueNm:input.controls.starter?starterTorqueNm:0};
}
