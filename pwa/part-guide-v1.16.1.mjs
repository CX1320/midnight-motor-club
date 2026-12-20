import {partKg,kgText} from '../graphics-overhaul/physics/part-mass-v1.16.1.mjs';
import {drawing,artKey} from './part-art-v1.16.0.mjs';
import {partNote as original} from './part-notes-v1.13.0.mjs';
const extra={
 oilfilter:'Traps grit in engine oil to protect bearings and other moving parts.',
 fuelfilter:'Keeps debris out of the fuel system. A clean filter helps maintain flow.',
 brakefluid:'Transfers pedal pressure to the brakes. Fresh fluid resists boiling when hot.',
 gearbox:'Passes engine torque to the diff. Sound gears keep power flowing through shifts.',
 chutes:'Opens behind the car to slow it after the finish.',
 twin:'Two canopies add drag to help slow a fast car after the finish.',
 pads:'Press against the discs to slow the wheels. Worn pads reduce braking force.',
 diff:'Splits torque between the driven wheels and sets the final drive ratio.',
 converter:'Lets the engine rev at a stop and multiplies torque on launch.',
 clutch:'Connects the engine to the gearbox. Worn friction plates can slip under load.',
 intake:'Channels air into the cylinders. Clear runners help the engine breathe.',
 exhaust:'Carries spent gases away from the cylinders to make room for the next charge.'
};
export function partNote(p){
 if(!p)return '';
 if(p.art||p.modular)return p.description;
 const key=artKey(p.retail||p.source==='upgradeStock'||p.source==='original'?{...p,componentType:undefined}:p);
 if(p.retail&&p.description)return p.description;
 if(p.source==='serviceStock'&&p.kind==='plug'&&p.name?.includes('Iridium'))return 'Fine iridium tips maintain a more reliable spark as the plugs wear.';
 if(p.factory)return extra[key]??(p.slot==='tyres'?'Factory road compound for everyday grip.':'Restores the original factory fit and performance.');
 if(p.contents)return 'Oil, coolant, filter, plugs and a head gasket for a fresh service.';
 if(p.source==='raceworks'){
  if(p.inTote||p.renewBlock)return p.description;
  if(p.slot==='swap'&&p.level==='manual')return p.description;
  if(p.slot==='swap')return 'Fits a stock '+(p.level==='manual'?'manual':'auto')+' box. Resets gear ratios and keeps the diff. The old box and '+(p.level==='manual'?'converter':'clutch')+' go to your totes.';
  if(p.slot==='frame'&&key==='pro')return 'Lightweight tube chassis with a back half and Unlimited cage. Prior work credited.';
  if(p.slot==='frame'&&key==='back')return 'New rear rails and tubs. Retuned dampers control squat on launch.';
  if(p.slot==='frame')return 'A tubular front clip lightens the nose and moves weight rearward.';
  if(p.slot==='chutes')return (key==='twin'?'Two canopies for 200+ mph.':'Slows the car after a 140–199 mph pass.')+' Pull manually or deploy at the finish.';
  if(p.slot.endsWith('-block'))return '23% lighter than stock, with 45% more cylinder pressure capacity. No direct power gain.';
  if(p.slot.endsWith('-head'))return 'Larger ports improve top-end flow with a small trade-off at low revs.';
  return p.description;
 }
 if(p.key&&p.premium)return original({source:'takeoff',billet:true,componentType:key});
 if(p.key&&p.family)return original(p);
 if(p.key)return extra[key]??original({componentType:key});
 if(p.source==='original')return extra[key]??original(p);
 return original(p)||extra[key]||'';
}
export function illustrate(host,part,ctx={}){
 const id=ctx.modelId??globalThis.window?.MMCAccount?.getProfile?.()?.id;
 const engine=ctx.engine??globalThis.window?.MMCAccount?.getFittedMotor?.();
 const transmission=ctx.transmission??globalThis.window?.MMCAccount?.getProfile?.()?.transmission;
 const key=part.art??(part.modular?'nitrous':artKey(part.retail||part.source==='upgradeStock'||part.source==='original'?{...part,componentType:undefined}:part)),note=partNote(part),art=drawing(key);
 if(!note||!art)return;
 let copy=host.querySelector?.('.part-copy');
 if(!copy||copy.className!=='part-copy'){
  copy=host.ownerDocument.createElement('span');copy.className='part-copy';
  host.append(copy);
 }
 copy.textContent=note;
 const label=part.refill||part.pieceKey?'':kgText(partKg(part,{modelId:id,engine,transmission}));
 if(label){
  let mass=host.querySelector?.('.part-kg');
  if(!mass||mass.className!=='part-kg'){mass=host.ownerDocument.createElement('span');mass.className='part-kg';host.append(mass)}
  mass.textContent=label;
 }
 host.setAttribute('data-illustration',key);
 host.style.setProperty('--part-image',art);
}
