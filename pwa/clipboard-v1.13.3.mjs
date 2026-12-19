import {slots,wearLabel} from './wear-v1.13.1.mjs';
import {illustrate} from './part-guide-v1.13.1.mjs';
import {MOTORS,PART_LABELS} from '../graphics-overhaul/physics/engine-projects-v1.11.0.mjs';
import {STARTER_SPECS} from '../graphics-overhaul/physics/starter-specs.mjs';
import {fittedSafety,CAGES,raceworksMenu} from '../graphics-overhaul/physics/raceworks-v1.13.0.mjs';
import {vehicleMass,kgText} from '../graphics-overhaul/physics/part-mass-v1.13.1.mjs';

// Diagnosis only lists faults. Use the full set of live bindings, including
// healthy factory components, with one row per physical upgrade instance.
export function installedParts(ctx,service={}){
 const {engine,modelId,transmission,work={},fitted=[],bindings={},conditions}=ctx;
 const safety=fittedSafety({cage:ctx.cage??'none',parachutes:ctx.parachutes??0},work);
 const menu=raceworksMenu(work,engine,modelId,transmission);
 const rows=[],seen=new Set(),auto=transmission==='automatic';
 const labels={...slots,...PART_LABELS,headGasket:'Head gasket',coupler:auto?'Torque converter':'Clutch',gearbox:auto?'Automatic gearbox':'Manual gearbox'};
 const parts={...conditions};
 for(let i=0;i<safety.parachutes;i++)parts['chute'+i]??=null;
 for(const [slot,health] of Object.entries(parts)){
  const binding=bindings[slot];
  const part=binding?.id&&fitted.find(p=>p.id===binding.id);
  const status=health===null?'Fitted':wearLabel(health*100);
  if(part){
   if(seen.has(part.id))continue;
   seen.add(part.id);
   rows.push({...part,status});
   continue;
  }
  const billet=slot==='block'?engine+'-block':slot==='cylinder-head'?engine+'-head':null;
  const upgrade=billet&&work[billet]&&menu.find(p=>p.slot===billet);
  rows.push(upgrade?{...upgrade,status}:{key:binding??slot,slot,name:labels[slot]??slot,status});
 }
 for(const part of fitted){
  if(!seen.has(part.id))rows.push({...part,status:wearLabel((part.health??part.condition*1e6)/1e6)});
 }
 for(const [kind,name,item] of [['filter','Air filter',service.filter],['plug','Spark plugs',service.sparkPlug]]){
  if(item?.installed)rows.push({kind,name,status:Number.isFinite(item.condition)?wearLabel(item.condition):'Fitted'});
 }
 const cage=CAGES.indexOf(safety.cage);
 for(const part of menu){
  if(part.slot==='cage'&&part.id==='works-cage-'+cage)rows.push({...part,level:cage,status:'Fitted'});
  if(part.slot==='frame'&&part.installed){
   const level=Number(part.id.split('-').at(-1));
   if(work.frame===4?level===4:level!==4)rows.push({...part,level,status:'Fitted'});
  }
  if(part.editor&&work[part.slot]?.length===(part.editor==='diff'?1:part.editor)){
   const ratios=work[part.slot].map(r=>(r/100).toFixed(2)).join(' / ');
   rows.push({...part,name:part.slot==='diffRatio'?'Custom final drive':part.name+' gear set',status:'Custom',
    description:(part.slot==='diffRatio'?'Final drive ratio ':'Gear ratios ')+ratios});
  }
 }
 return rows;
}

export function renderClipboard(dialog,car,ctx,service){
 const get=id=>dialog.querySelector('#clipboard-'+id);
 const list=get('list'),prev=get('prev'),next=get('next'),footer=dialog.querySelector('footer');
 const engine=MOTORS[ctx.engine]?.name??STARTER_SPECS[ctx.modelId].engine.code;
 // Existing cars can still have a pre-billet Raceworks engine package.
 const packageName=['','CNC heads & race cams','Forged stroker','Extreme turbo build'][ctx.work?.[ctx.engine]];
 get('car').textContent=[car,ctx.plate,engine,packageName,kgText(vehicleMass({...ctx,service}).kg)].filter(Boolean).join(' · ');
 const rows=installedParts(ctx,service);
 let start=0,size=0,selected=-1;
 function paint(){
  list.replaceChildren();
  rows.slice(start,start+size).forEach((part,i)=>{
   const button=document.createElement('button'),label=document.createElement('span'),state=document.createElement('span');
   button.type='button';button.className='clipboard-row';
   label.textContent=part.name;state.textContent=part.status;
   if(part.status==='100% wear')state.className='failed';
   button.append(label,state);
   const index=start+i;
   button.setAttribute('aria-expanded',String(index===selected));
   if(index===selected)illustrate(button,part,ctx);
   button.onclick=()=>{
    selected=selected===index?-1:index;
    paint();list.children[i].focus({preventScroll:true});
    list.children[i].scrollIntoView({block:'nearest'});
   };
   list.append(button);
  });
  footer.hidden=rows.length<=size;
  get('page').textContent=(start+1)+'–'+Math.min(start+size,rows.length)+' of '+rows.length;
  prev.disabled=start===0;next.disabled=start+size>=rows.length;
 }
 function resize(){
  const narrow=innerWidth<570;
  const count=Math.max(2,Math.min(16,Math.floor((innerHeight*.95-(narrow?230:184))/(innerHeight<500?34:42))));

  // Reserve space so the panel and paging buttons stay in place for taps.
  list.style.minHeight=(count*(innerHeight<500?34:42)+(narrow?85:65))+'px';
  size=count;start=Math.floor((selected>=0?selected:start)/size)*size;
  paint();
 }
 function turn(step){
  start+=step*size;selected=-1;paint();
  if(step>0&&next.disabled)prev.focus();
  if(step<0&&prev.disabled)next.focus();
 }
 prev.onclick=()=>turn(-1);next.onclick=()=>turn(1);
 resize();
 window.addEventListener('resize',resize);
 dialog.addEventListener('close',()=>window.removeEventListener('resize',resize),{once:true});
}
