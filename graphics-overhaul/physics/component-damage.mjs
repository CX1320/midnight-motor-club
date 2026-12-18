// Owner-approved persistent damage policy. Base chassis is never a stock
// item or a damage target. Only fitted components with a compatible,
// obtainable, explicitly service-replaceable catalog part can be damaged.
import {toteForComponent} from './part-catalog.mjs';
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const money=(v,n)=>{if(!Number.isSafeInteger(v)||v<0)throw new RangeError('Invalid '+n);return v;};
const protectedRole=s=>['chassis','frame','unibody','monocoque','body-shell','structure','vin','registration'].includes(String(s??'').toLowerCase().replace(/[ _]+/g,'-'));
const impactZones=['front-left','front-right','rear-left','rear-right','left','right','front','rear'];
function sameFit(part,build,slot,category){
 return part?.category===category&&Array.isArray(part.fitments)&&part.fitments.some(f=>f.platformId===build.platformId&&f.slot===slot&&(!f.variantIds||f.variantIds.includes(build.variantId)));
}
function damageResponse(raw){
 if(raw==null)return null;
 const weights={};
 for(const [zone,share] of Object.entries(raw.energyShareByZone??{})){
  if(!impactZones.includes(zone))throw new RangeError('Unknown impact region');
  weights[zone]=finite(share,'impact energy share',0,1);
 }
 const onsetJ=finite(raw.onsetJ,'damage onset energy',0),failureJ=finite(raw.failureJ,'damage failure energy',onsetJ+.000001);
 if(!raw.calibrationSource)throw new RangeError('Missing part impact calibration');
 return Object.freeze({energyShareByZone:Object.freeze(weights),onsetJ,failureJ,calibrationSource:raw.calibrationSource});
}
// Service metadata is provided by trusted versioned catalog definitions.
// A compatible replacement may be an equivalent or a different approved
// upgrade; no chassis without a repair path may enter the damage ledger.
export function resolveDamageManifest(build,parts){
 if(!build?.fitted||!parts)throw new RangeError('Missing trusted build/parts');
 const eligible={},protectedSlots=[];
 for(const [slot,fitted] of Object.entries(build.fitted)){
  const p=Object.hasOwn(parts,fitted.id)?parts[fitted.id]:null,s=p?.service;
  if(!p||p.id!==fitted.id||p.revision!==fitted.revision||!sameFit(p,build,slot,fitted.category))throw new RangeError('Stale fitted part: '+slot);
  const tote=toteForComponent(p.componentType);
  if(!tote||s?.replaceable!==true||p.structural===true||protectedRole(slot)||protectedRole(p.category)||protectedRole(p.componentType)){
   protectedSlots.push(slot);continue;
  }
  // A replacement-family label is a trusted engineering compatibility
  // declaration, so a new catalog revision joins the compatible options
  // without rewriting every previous component's replacement list.
  const explicit=Array.isArray(s.replacementIds)?s.replacementIds:[];
  const family=typeof s.replacementFamily==='string'&&s.replacementFamily?s.replacementFamily:null;
  if(!explicit.length&&!family)throw new RangeError('Replaceable component missing a replacement path: '+slot);
  const familyIds=family?Object.entries(parts).filter(([,v])=>v.service?.replaceable===true&&v.service?.replacementFamily===family).map(([id])=>id):[];
  const replacements=[];
  for(const id of [...new Set([...explicit,...familyIds])]){
   const candidate=Object.hasOwn(parts,id)?parts[id]:null;
   // Retired stock may still be owned. Only available compatible catalog
   // replacements guarantee the vehicle can be rebuilt for cash.
   if(candidate?.available===true&&candidate.id===id&&sameFit(candidate,build,slot,fitted.category)&&candidate.componentType===p.componentType&&
     candidate.structural!==true&&!protectedRole(candidate.category)){
    replacements.push(Object.freeze({id,revision:candidate.revision,name:candidate.name,price:money(candidate.price,'catalog price')}));
   }
  }
  if(!replacements.length){protectedSlots.push(slot);continue;}
  eligible[slot]=Object.freeze({slot,id:p.id,revision:p.revision,name:p.name,componentType:p.componentType,toteId:tote.id,
   serviceMinimumCondition:finite(s.serviceMinimumCondition,'service condition limit',0,1),
   laborHours:finite(s.laborHours,'replacement labour hours',0),replacements:Object.freeze(replacements),impact:damageResponse(p.physics?.impactDamage)});
 }
 // Each zone's routed energy is conservative. Remaining collision energy
 // may dissipate in the protected shell, barrier, heat, etc. without
 // leaving a permanent shell damage flag in MMC.
 for(const zone of impactZones){
  const total=Object.values(eligible).reduce((n,p)=>n+(p.impact?.energyShareByZone[zone]??0),0);
  if(total>1+1e-9)throw new RangeError('Impact energy double counted: '+zone);
 }
 return Object.freeze({vehicleId:build.vehicleId,variantId:build.variantId,eligible:Object.freeze(eligible),protectedSlots:Object.freeze(protectedSlots)});
}
export function initialComponentDamage(manifest,conditions){
 return {conditions:Object.fromEntries(Object.keys(manifest.eligible).map(k=>[k,finite(conditions?.[k],'saved condition '+k,0,1)])),events:[]};
}
// Monotonic component condition reports from any subsystem. Unmapped or
// unavailable parts cannot be written as damage. Guest pass preserves the
// complete persistent ledger. Never repair by reporting a higher condition.
export function applyComponentCondition(manifest,previous,{id,conditions,mode='driver',cause}){
 if(!['driver','guest'].includes(mode)||typeof id!=='string'||!id||typeof cause!=='string'||!cause)throw new RangeError('Invalid damage event');
 if(mode==='guest'||previous.events.some(e=>e.id===id))return previous;
 const next={...previous.conditions},changed=[];
 for(const [slot,value] of Object.entries(conditions)){
  if(!Object.hasOwn(manifest.eligible,slot))continue;
  const old=finite(next[slot],'existing component condition',0,1),condition=Math.min(old,finite(value,'measured component condition',0,1));
  if(condition<old){next[slot]=condition;changed.push({slot,from:old,to:condition});}
 }
 return {conditions:next,events:[...previous.events,{id,cause,changed}]};
}
export function applyImpactDamage(manifest,previous,{id,zone,absorbedEnergyJ,mode='driver',cause='collision'}){
 if(!impactZones.includes(zone))throw new RangeError('Invalid impact zone');
 const total=finite(absorbedEnergyJ,'absorbed collision energy',0),conditions={};
 for(const [slot,p] of Object.entries(manifest.eligible)){
  if(!p.impact)continue;
  const e=total*(p.impact.energyShareByZone[zone]??0);
  // A reduced empirical part-load curve, not a universal crash threshold.
  const loss=Math.min(1,Math.max(0,(e-p.impact.onsetJ)/(p.impact.failureJ-p.impact.onsetJ)));
  conditions[slot]=Math.max(0,previous.conditions[slot]-loss);
 }
 return applyComponentCondition(manifest,previous,{id,conditions,mode,cause});
}
export function serviceDamageDiagnosis(manifest,state){
 return Object.values(manifest.eligible).filter(p=>state.conditions[p.slot]<1).map(p=>{
  const condition=finite(state.conditions[p.slot],'component condition',0,1);
  return {slot:p.slot,partId:p.id,name:p.name,toteId:p.toteId,condition,conditionPercent:100*condition,
   replacementRequired:condition===0||condition<p.serviceMinimumCondition,replacementChoices:p.replacements,reasons:state.events.filter(e=>e.changed.some(c=>c.slot===p.slot)).map(e=>e.cause)};
 });
}
// Quote a complete rebuild to restore all damaged parts, based on
// authoritative current market value, replacement prices and labour.
// Economic write-off is a PROVISIONAL threshold, not legal registration
// status. It never deletes the vehicle or changes its plate. The minimum
// eligible quote uses original part if available, otherwise lowest cost
// equal-family compatible part (alternative is explicitly identified).
export function rebuildQuote(manifest,state,{vehicleValue,labourRate,writeOffRatio=1}){
 money(vehicleValue,'vehicle value');money(labourRate,'labour rate');
 if(vehicleValue<=0)throw new RangeError('Missing current car valuation');
 finite(writeOffRatio,'write-off cost ratio',.001);
 const items=serviceDamageDiagnosis(manifest,state).map(d=>{
  const p=manifest.eligible[d.slot];
  const replacement=p.replacements.find(r=>r.id===p.id)??[...p.replacements].sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id))[0];
  const labour=money(Math.ceil(p.laborHours*labourRate),'labour total');
  return {...d,replacement,alternativeReplacement:replacement.id!==p.id,partsCost:replacement.price,labourCost:labour,total:money(replacement.price+labour,'repair row total')};
 });
 const partsCost=money(items.reduce((s,p)=>s+p.partsCost,0),'parts bill'),labourCost=money(items.reduce((s,p)=>s+p.labourCost,0),'labour bill');
 const total=money(partsCost+labourCost,'rebuild total'),requiredTotal=money(items.filter(p=>p.replacementRequired).reduce((s,p)=>s+p.total,0),'required repair total');
 const writtenOff=requiredTotal>=vehicleValue*writeOffRatio&&requiredTotal>0;
 return {vehicleId:manifest.vehicleId,items,partsCost,labourCost,total,requiredTotal,vehicleValue,writtenOff,raceBlocked:writtenOff||items.some(d=>d.replacementRequired),recoverable:true};
}
// The existing Service & Repairs menu can show these lines from a trusted
// account transaction. This is a quote/plan only: not an authorized debit,
// inventory mutation, repair or reset of the car. Rebuild execution must
// transact cash, compatible replacements, fitted instances, condition and
// write-off flag together on a trusted backend.
