import {cutMotors} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
// MMC game prices. Scrap redemptions consume previously stockpiled records.
import {cleanProfile} from './profile-v1.16.3.mjs';
import {disposable,dispose} from './replacements-v1.16.11.mjs';
import {canSwap,SALE_PRICE} from './engine-store-v1.16.11.mjs';
import {foundPercent,removeBest} from './wear-v1.16.11.mjs';
import {MOTORS,SETS,complete} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
export const SCRAP_PRICE=5;
export const CUTS=Object.freeze(Object.fromEntries(Object.entries(cutMotors).map(([id,c])=>[id,c.price])));
const check=(ok,message='Inventory changed. Check the list again.')=>{if(!ok)throw Error(message)};
const threshold=n=>Number.isInteger(n)&&n>=1&&n<=99;
const own=o=>check(o.uid&&o.auth.currentUser?.uid===o.uid,'Player account changed.');
const path=(o,...p)=>o.sdk.doc(o.db,...p);
const profile=o=>path(o,'profiles',o.uid);
const project=o=>path(o,'engineProjects',o.uid);
const prefs=o=>path(o,'yardPreferences',o.uid);
const scrap=(o,id)=>path(o,'scrapStock',o.uid,'items',id);
export async function setMinimum(o,minimum){
 own(o);check(threshold(minimum),'Choose 1 to 99% wear.');
 await o.sdk.setDoc(prefs(o),{minimum});own(o);
}
export function cutOptions(model,d){
 return Object.keys(CUTS).filter(id=>canSwap(model,id)).map(id=>({
  id,name:MOTORS[id].name,price:CUTS[id],owned:complete(d.parts,id),
  duplicates:SETS[id].filter(k=>d.parts.includes(k)).length
 }));
}
export function wornInventory(items,d){
 const out=[];
 for(const item of items){
  if(item.fittedPlate||!item.quantity)continue;
  const push=(score,index=0)=>{
   if(Number.isSafeInteger(score)&&score>0&&score<1e8)out.push({
    item,index,score,wear:(1e8-score)/1e6,id:JSON.stringify([item.source,item.id,index])
   });
  };
  if(item.source==='engineSpare'){
   if(!d.parts.includes(item.part))continue;
   for(let i=item.quantity;i>0;i--)push((d.spareGrades?.[item.part]?.[i]??foundPercent(d.plate,item.part,i))*1e6,i);
  }else if(disposable(item))push(item.health??item.condition*1e6);
 }
 return out.sort((a,b)=>b.wear-a.wear);
}
export async function inventory(o,context,items){
 own(o);
 const [p,s]=await Promise.all([o.sdk.getDocFromServer(prefs(o)),o.sdk.getDocsFromServer(o.sdk.collection(o.db,'scrapStock',o.uid,'items'))]);
 own(o);
 const minimum=p.exists()?p.data().minimum:1;
 return {minimum:threshold(minimum)?minimum:1,cuts:cutOptions(o.modelId,context.project),
  scrap:s.docs.map(r=>({id:r.id,grams:r.data().grams})),worn:wornInventory(items,context.project)};
}
async function trade(o,action){
 own(o);
 return o.sdk.runTransaction(o.db,async tx=>{
  const p=await tx.get(profile(o));check(p.exists());
  const player=cleanProfile(p.data());own(o);check(player.id===o.modelId);
  const change=await action(tx,player);own(o);
  check(change.cash>=0&&change.cash<=1e12,'Check your cash balance.');
  tx.update(profile(o),change);
  return {...player,cash:change.cash};
 });
}
export async function sellScrap(o,rows){
 const ids=rows.map(r=>r.id);
 check(ids.length>0&&new Set(ids).size===ids.length);
 let player;
 // Four pre/post document checks per group fit within the rules budget.
 for(let i=0;i<ids.length;i+=4){
  const batch=ids.slice(i,i+4);
  player=await trade(o,async(tx,p)=>{
   const records=await Promise.all(batch.map(id=>tx.get(scrap(o,id))));
   check(records.every((r,j)=>r.exists()&&r.data().grams===rows[i+j].grams));
   for(const id of batch)tx.delete(scrap(o,id));
   return {cash:p.cash+batch.length*SCRAP_PRICE,yardScrap:batch,yardAt:o.sdk.serverTimestamp()};
  });
 }
 return player;
}
async function sellCopy(o,row,revision){
 return trade(o,async(tx,p)=>{
  const d=(await tx.get(project(o))).data(),key=row.item.part,qty=d.spares?.[key],i=row.index;
  check(d.plate===o.plate&&d.parts.includes(key)&&d.spareRevision===revision&&i>=1&&i<=qty);
  const score=(d.spareGrades?.[key]?.[i]??foundPercent(o.plate,key,i))*1e6;
  check(score===row.score&&score>0&&score<1e8);
  tx.update(project(o),{...removeBest(d,key,qty,i),spares:{...d.spares,[key]:qty-1},tradedPart:key,spareRevision:revision+1});
  return {cash:p.cash+SALE_PRICE};
 });
}
export async function sellWorn(o,rows,minimum){
 check(threshold(minimum)&&rows.length&&new Set(rows.map(r=>r.id)).size===rows.length);
 check(rows.every(r=>r.score>0&&r.score<=(100-minimum)*1e6&&!r.item.fittedPlate));
 // Remove higher indices first so selected copies retain their identity.
 let player,revision,epoch=rows.find(r=>r.item.source==='takeoff')?.item.epoch;
 for(const r of [...rows].sort((a,b)=>b.index-a.index)){
  const item={...r.item};
  if(item.source==='engineSpare'){
   revision??=item.revision;
   player=await sellCopy(o,r,revision++);
  }else{
   check(r.score===(item.health??item.condition*1e6)&&disposable(item));
   if(item.source==='takeoff')item.epoch=epoch;
   player=await dispose(o,item);
   // Every disposition advances the vehicle revision, even for loose upgrades.
   if(epoch!=null)epoch++;
  }
 }
 return player;
}
export async function importCut(o,id){
 check(Object.hasOwn(CUTS,id)&&canSwap(o.modelId,id),'Incompatible front cut.');
 return trade(o,async(tx,p)=>{
  const s=await tx.get(project(o)),d=s.exists()?s.data():{plate:o.plate,parts:[],installed:'stock',claimed:true,search:''};
  check(d.plate===o.plate&&!complete(d.parts,id),'Engine already complete.');
  check(p.cash>=CUTS[id],'Not enough cash.');
  const parts=[...d.parts],spares={...d.spares};
  for(const k of SETS[id]){
   if(parts.includes(k))spares[k]=(spares[k]??0)+1;
   else parts.push(k);
  }
  const at=o.sdk.serverTimestamp();
  tx.set(project(o),{...d,parts,spares,spareRevision:(d.spareRevision??0)+1,frontCut:id,frontCutAt:at});
  return {cash:p.cash-CUTS[id],frontCut:id,frontCutAt:at};
 });
}
