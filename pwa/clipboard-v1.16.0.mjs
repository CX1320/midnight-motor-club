import {drivetrain,fuelSystem} from '../graphics-overhaul/physics/cs-hardware-v1.16.0.mjs';
import {slots,wearLabel} from './wear-v1.16.0.mjs';
import {MOTORS,PART_LABELS} from '../graphics-overhaul/physics/engine-projects-v1.16.0.mjs';
import {STARTER_SPECS} from '../graphics-overhaul/physics/starter-specs-v1.16.0.mjs';
import {fittedSafety,CAGES,raceworksMenu} from '../graphics-overhaul/physics/raceworks-v1.16.0.mjs';
import {vehicleMass,kgText} from '../graphics-overhaul/physics/part-mass-v1.16.0.mjs';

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
  const missing=ctx.rows?.find(row=>row.slot===slot&&row.missing);
  if(missing){rows.push({...missing,status:'Missing'});continue}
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
  if(item?.installed)rows.push({kind,name:item.name??(item.iridium?'Iridium spark plugs':name),line:item.line,status:Number.isFinite(item.condition)?wearLabel(item.condition):'Fitted'});
 }
 if(work.jet||work.solenoid||work.nozzle){
  const spec=[work.jet&&work.jet+' hp',work.solenoid,work.nozzle].filter(Boolean).join(' · ');
  rows.push({name:spec,status:'N₂O'});
 }
 if(['timer','button','wot'].some(k=>work[k]!=null)){
  const gates=[work.button&&'Button',work.wot&&'WOT',work.timer&&((work.delay?.[0]??0)/100).toFixed(2)+' s'].filter(Boolean);
  rows.push({name:gates.join(' + ')||'Off',status:'Triggers'});
 }
 const cage=CAGES.indexOf(safety.cage);
 for(const part of menu){
  if(part.slot==='tubs'&&part.installed&&!part.superseded)rows.push({...part,status:'Fitted'});
  if(part.slot==='ecu'&&part.installed)rows.push({...part,status:'Fitted'});
  if(part.slot==='cage'&&part.id==='works-cage-'+cage)rows.push({...part,level:cage,status:'Fitted'});
  if(part.slot==='frame'&&part.installed){
   const level=Number(part.id.split('-').at(-1));
   if(work.frame===4?level===4:level!==4)rows.push({...part,level,status:'Fitted'});
  }
  if(part.slot==='reduction'&&work[part.slot]===part.level)
   rows.push({...part,status:'Fitted'});
  if(part.preset&&part.installed)rows.push({...part,status:'Fitted'});
  if(part.slot==='autoRatios'&&part.editor&&menu.some(p=>p.preset&&p.installed))continue;
  if(part.editor==='stall'&&work.stallRpm)rows.push({...part,name:'C&S stall · '+work.stallRpm[0]+' rpm',status:'Custom'});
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
 const list=get('list');
 const engine=MOTORS[ctx.engine]?.name??STARTER_SPECS[ctx.modelId].engine.code;
 // Existing cars can still have a pre-billet Raceworks engine package.
 const packageName=['','CNC heads & race cams','Forged stroker','Extreme turbo build'][ctx.work?.[ctx.engine]];
 get('car').textContent=[car,ctx.plate,engine,drivetrain(ctx.modelId,ctx.work),fuelSystem(ctx.modelId,ctx.engine,ctx.work),packageName,kgText(vehicleMass({...ctx,service}).kg).replace(' kg','\u00a0kg')].filter(Boolean).join(' · ');
 const rows=installedParts(ctx,service);
 // Fill down each column in the original fitment order.
 list.replaceChildren();
 list.classList.toggle('has-lines',rows.some(p=>p.line));
 for(const columns of [1,2,3]){
  list.style.setProperty('--rows-'+columns,Math.max(1,Math.ceil(rows.length/columns)));
 }
 for(const part of rows){
  const row=document.createElement('div'),label=document.createElement('span'),state=document.createElement('span');
  row.className='clipboard-row';
  row.setAttribute('role','listitem');
  label.textContent=part.name;
  // A rotation can change the number of columns without reopening the clipboard.
  if(part.line&&part.name.includes(' · ')){
   const spec=part.name.split(' · ')[1].replace('semi-metallic','semi-met.').replace('beehive valve','beehive');
   const short=document.createElement('span');
   short.className='short-label';
   short.textContent=part.line.split(' ').at(-1)+' '+spec;
   label.className='full-label';
   row.title=part.name;
   row.setAttribute('aria-label',part.name+', '+part.status);
   row.append(short);
  }
  state.textContent=part.status;
  if(part.status.endsWith('% wear')){
   const unit=document.createElement('span');
   unit.className='wear-unit';unit.textContent=' wear';
   state.textContent=part.status.slice(0,-5);state.append(unit);
   row.setAttribute('aria-label',part.name+', '+part.status);
  }
  if(part.status==='100% wear')state.className='failed';
  row.append(label,state);
  list.append(row);
 }
 list.scrollTop=0;
}
