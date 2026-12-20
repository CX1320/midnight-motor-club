import {groups} from '../graphics-overhaul/physics/systems-v1.16.23.mjs';
import {workshop} from './car-workshop-v1.16.15.mjs';
import {byId,cutMotors,sizeClass} from '../graphics-overhaul/physics/showroom-v1.16.3.mjs';
import {factoryMotors,SETS,complete} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {controllerValue} from '../graphics-overhaul/physics/controllers-v1.16.20.mjs';
import {raceworksMenu,checkedBuild} from '../graphics-overhaul/physics/raceworks-v1.16.7.mjs';
import {CATALOG_BY_ID} from '../graphics-overhaul/physics/workshop-catalog-v1.16.23.mjs';

// Starter sale benchmarks in AUD. Hoist models have a null purchase price.
// Sources and matching details are recorded in DEVELOPMENT.md.
export const saleBenchmark=Object.freeze({'01':3800,'02':3250,'03':3100});
const slots=[...new Set(Array.from(CATALOG_BY_ID.values(),p=>p.slot))];
function check(ok,message='Build changed. Review the sale again.'){if(!ok)throw Error(message)}

// Some C&S saves only have the last receipt. Reprice the current work
// once from the catalogue, including credits already built into the frame.
export function installedWork(work,motor,model,box,removed={},swapBlock=null){
 const rows=raceworksMenu({},motor,model,box);
 const superseded=new Set(Object.values(removed).map(p=>p.billet));
 let cost=0;
 for(const [key,value] of Object.entries(checkedBuild(work))){
  if(superseded.has(key)||key==='customBox'||key==='delay')continue;
  if(swapBlock&&[motor+'-head',motor+'-block',motor].includes(key))continue;
  if(key==='cage'&&work.frame===4)continue;
  if(key==='tubs'&&(work.frame===4||sizeClass(model)!=='03'&&[2,3].includes(work.frame)))continue;
  if(key==='frame'&&value===3){
   cost+=rows.filter(p=>p.slot==='frame'&&p.level<4).reduce((s,p)=>s+p.price,0);
   continue;
  }
  if(key==='swap'){
   const from=value==='manual'?'automatic':'manual';
   cost+=raceworksMenu({},motor,model,from).find(p=>p.slot==='swap').price;
   continue;
  }
  const item=rows.find(p=>{
   if(p.slot!==key)return false;
   if(key==='autoRatios')return p.level===value.length&&(work.customBox?!!p.editor:!!p.preset);
   if(p.toggle||p.editor)return true;
   return p.level===value;
  });
  if(item)cost+=item.price;
 }
 return cost;
}

export async function reviewSale({doc,tx,uid,car,project,active}){
 const {plate,modelId,transmission}=car;
 const found=byId[modelId]?.price===null;
 const price=found?0:(byId[modelId]?.price??saleBenchmark[modelId]);
 check(found||Number.isSafeInteger(price)&&price>0,'No sale price for this car yet.');
 const setup=active?project:project?.parked?.[plate],motor=setup?.installed??'stock';
 const workRef=doc('raceworks',plate),wearRef=doc('vehicleWear',plate);
 const order=(await tx.get(workRef)).data(),work=order?.work??{},wear=(await tx.get(wearRef)).data();
 const fitted=[];
 for(const slot of slots){
  const ref=doc('vehicleBuilds',plate,'slots',slot),id=(await tx.get(ref)).data()?.instanceId;
  if(!id)continue;
  const stock=doc('upgradeStock',uid,'items',id),part=(await tx.get(stock)).data();
  check(part?.fittedPlate===plate&&part.fittedSlot===slot);
  const cost=part.paidPrice??CATALOG_BY_ID.get(part.catalogId)?.price;
  check(Number.isSafeInteger(cost)&&cost>=0);
  fitted.push({ref,stock,id,cost,part:{...CATALOG_BY_ID.get(part.catalogId),...part,id}});
 }
 const swap=setup?.swapBlock;
 if(swap)check(fitted.some(p=>p.id===swap.instanceId));
 const transfer=!swap&&motor!=='stock';
 if(transfer)check(complete(project.parts,motor));
 const engineCost=transfer?(factoryMotors[motor]?.price??cutMotors[motor]?.price??0):0;
 const systemsRef=doc('vehicleSystems',plate),systems=(await tx.get(systemsRef)).data();
 let packageCost=0;
 for(const [key,level] of Object.entries(systems?.upgrades??{})){
  if(key.includes('/')&&!key.startsWith(motor+'/'))continue;
  const group=groups[key.split('/').at(-1)];
  if(group&&(level===1||level===2))packageCost+=Math.ceil(group.price*(level===1?1:2.5));
 }
 const hardware=packageCost+controllerValue(order?.controllers)+installedWork(work,motor,modelId,transmission,wear?.removed,swap);
 const parts=fitted.reduce((n,p)=>n+p.cost,engineCost+hardware);
 const {plan,repair}=await workshop({doc,tx,car,project,setup,wear,work,fitted,found,credit:Math.round(parts*7/10)});
 const base=found?(plan.ready?plan.value:0):Math.round(price*7/10);
 const total=found?base+plan.credit:Math.round((price+parts)*7/10);
 const signature=JSON.stringify([plate,modelId,transmission,motor,work,fitted.map(p=>p.id),total]);
 return {plan,repair,quote:{plate,modelId,found,base,parts:total-base,total,signature},commit(){
  for(const {ref,stock} of fitted){tx.delete(stock);tx.delete(ref)}
  tx.delete(workRef);
  if(systems)tx.delete(systemsRef);
  if(!transfer)return;
  // The fitted assembly leaves the stand. Promote a loose duplicate of
  // each component if one exists. Never consume a second complete set.
  const parts=new Set(project.parts);
  for(const part of SETS[motor]){
   if(project.spares?.[part]>0){
    const n=project.spares[part]--;
    if(project.spareGrades?.[part])delete project.spareGrades[part][n];
   }else{
    parts.delete(part);
    if(project.spares)delete project.spares[part];
    if(project.spareGrades)delete project.spareGrades[part];
   }
  }
  project.parts=[...parts];project.spareRevision=(project.spareRevision??0)+1;
  if(project.fuelling)delete project.fuelling[motor];
 }};
}
