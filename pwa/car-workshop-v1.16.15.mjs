import {isIridium} from './service-v1.16.11.mjs';
import {PART_TOTES} from '../graphics-overhaul/physics/part-catalog.mjs';
import {currentParts} from './wear-v1.16.11.mjs';
const FULL=100000000;
const values={'08':8000,'09':12000,'10':15000};
const prices=[260,2100,620,1150,750,850,580,640,1000];
const names=['Service','Engine','Intake, fuel & exhaust','Transmission','Driveline','Suspension & steering','Wheels & tyres','Brakes','Body & safety'];
const buckets=[[],[],['induction','nitrous','intake','exhaust'],['gearbox','coupler'],['diff'],['front-springs','rear-springs','front-shocks','rear-shocks'],['tyres'],['front-brake','rear-brake','brake-pads'],['chute0','chute1']];
const category=slot=>Math.max(1,buckets.findIndex(list=>list.includes(slot)));
const condition=()=>25+Math.floor(Math.random()*61);
export function seedFind(tx,doc,car){
 const health={};
 for(const key of ['stock/bearings','stock/headGasket','intake','gearbox','diff','tyres','front-brake','rear-brake'])health[key]=condition()*1e6;
 tx.set(doc('vehicleWear',car.plate),{epoch:0,health,removed:{}});
 tx.set(doc('vehicleService',car.plate,'items','filter'),{installed:true,condition:condition(),appearance:'',action:'wear',stockId:''});
 car.restoration={spent:0,suspension:condition(),body:condition()};
}
export async function workshop({tx,doc,car,project,setup,wear,work,fitted,found,credit}){
 const {plate,modelId,transmission}=car;
 const record=wear??{epoch:0,health:{},removed:{}};
 const progress={spent:0,suspension:found?75:100,body:found?75:100,...car.restoration};
 const groups=PART_TOTES.map(({id},i)=>({id,name:names[i],condition:100,items:[],cost:0,blocked:false}));
 const fixes=groups.map(()=>[]),seen=new Set();
 function add(i,name,n,fix,price=prices[i],key=name){
  if(n>=FULL)return;
  if(!Number.isSafeInteger(n)||n<0)throw Error('Check vehicle condition.');
  const g=groups[i];
  g.condition=Math.min(g.condition,Math.floor(n/1e6));
  g.items.push({name,key,n});g.blocked||=!fix;
  if(fix){g.cost+=Math.ceil(price*(FULL-n)/FULL);fixes[i].push(fix)}
 }
 const parts=fitted.map(p=>p.part);
 const {rows,bindings}=currentParts(record,{...setup,parts:project?.parts??[],installed:setup?.installed??'stock'},parts,work,transmission);
 if(setup?.emptyBay)add(1,'Engine bay empty · fit an engine',0,null);
 const health={...record.health};
 for(const r of rows){
  const binding=bindings[r.slot],i=category(r.slot);
  if(r.missing){add(i,r.name,0,null);continue}
  if(typeof binding==='string'){
   add(i,r.name,r.health,()=>{health[r.key]=FULL},Math.ceil(prices[i]/(i===1?4:Math.max(1,Math.min(2,buckets[i].length)))),r.key);
  }else{
   if(seen.has(binding.id))continue;
   seen.add(binding.id);
   const {stock,part,cost}=fitted.find(p=>p.id===binding.id);
   add(i,part.name,r.health,()=>{
    const changes={condition:100,health:FULL};
    if(part.pieceHealth)changes.pieceHealth=Object.fromEntries(Object.keys(part.pieceHealth).map(k=>[k,FULL]));
    tx.update(stock,changes);
   },Math.max(1,cost),part.id);
  }
 }
 for(const [k,i,title] of [['suspension',5,'Spring seats'],['body',8,'Harness & trim']])
  add(i,title,progress[k]*1e6,()=>{progress[k]=100});
 const oilRef=doc('vehicleOil',plate),oil=(await tx.get(oilRef)).data();
 if(oil)add(0,'Engine oil',Math.min(oil.oilCondition,oil.oilPercent)*1e6,()=>tx.delete(oilRef),95);
 for(const [kind,label,cost] of [['filter','Air filter',48],['coolant','Coolant',65],['plug','Spark plugs',82]]){
  const ref=doc('vehicleService',plate,'items',kind),d=(await tx.get(ref)).data();
  if(d)add(0,label,!d.installed?0:kind==='plug'&&d.appearance!=='normal'?Math.min(90,d.condition)*1e6:d.condition*1e6,()=>{
   if(kind==='plug'&&d.installed&&isIridium(d.stockId))tx.update(ref,{appearance:'normal',condition:100,action:'clean'});
   else tx.delete(ref); // The service store treats an absent row as a fresh factory item.
  },cost);
 }
 const ready=groups.every(g=>g.condition===100);
 const roadworthy=groups.every(g=>g.condition>=70&&!g.blocked);
 const remaining=groups.reduce((sum,g)=>sum+g.cost,0);
 const signature=JSON.stringify([plate,progress,groups.map(g=>[g.cost,g.items])]);
 const value=found?values[modelId]:0;
 const plan={plate,found,groups,ready,roadworthy,spent:progress.spent,remaining,value,credit,signature};
 return {plan,repair(request,profile){
  const i=groups.findIndex(g=>g.id===request.group),g=groups[i];
  if(!g||g.blocked||!g.cost||request.signature!==signature)throw Error('Repair changed. Reopen Repairs.');
  if(profile.cash<g.cost)throw Error('Not enough cash.');
  for(const apply of fixes[i])apply();
  tx.set(doc('vehicleWear',plate),{...record,health,epoch:record.epoch+1});
  progress.spent+=g.cost;car.restoration=progress;profile.cash-=g.cost;
 }};
}
