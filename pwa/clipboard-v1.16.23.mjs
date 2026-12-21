import {drivetrain,fuelSystem} from '../graphics-overhaul/physics/cs-hardware-v1.16.3.mjs';
import {slots,wearLabel} from './wear-v1.16.23.mjs';
import {MOTORS,PART_LABELS} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
import {STARTER_SPECS} from '../graphics-overhaul/physics/starter-specs-v1.16.3.mjs';
import {fittedSafety,CAGES,raceworksMenu} from '../graphics-overhaul/physics/raceworks-v1.16.7.mjs';
import {vehicleMass,kgText} from '../graphics-overhaul/physics/part-mass-v1.16.16.mjs';

// Diagnosis only lists faults. Use the full set of live bindings, including
// healthy factory components, with one row per physical upgrade instance.
export function installedParts(ctx,service={}){
 const {engine,modelId,transmission,work={},fitted=[],bindings={},conditions}=ctx;
 const safety=fittedSafety({cage:ctx.cage??'none',parachutes:ctx.parachutes??0},work);
 const menu=raceworksMenu(work,engine,modelId,transmission);
 const rows=[],seen=new Set(),auto=transmission==='automatic';
 if(auto&&[1,2].includes(ctx.controllers?.transCooler)){
  rows.push({slot:'transCooler',type:'Trans cooler',name:'Transmission cooler',line:ctx.controllers.transCooler===2?'Fan-assisted':'Plate',status:'Fitted'});
 }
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
   rows.push({...part,status:part.slot==='nitrous'&&part.sprayReady===false?'N₂O off':status});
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
  if(kind==='filter'&&item?.installed===false){rows.push({key:kind,slot:kind,name,status:'Optional'});continue}
  if(item?.installed===false)rows.push({key:kind,slot:kind,name,status:"Missing",missing:true});
  if(item?.installed)rows.push({kind,shopId:item.shopId,name:item.name??(item.iridium?'Iridium spark plugs':name),line:item.line,status:Number.isFinite(item.condition)?wearLabel(item.condition):'Fitted'});
 }
 if(work.jet||work.solenoid||work.nozzle){
  const spec=[work.jet&&work.jet+' hp',work.solenoid,work.nozzle].filter(Boolean).join(' · ');
  rows.push({slot:'spray',source:'raceworks',name:spec,status:'N₂O'});
 }
 if(['timer','button','wot'].some(k=>work[k]!=null)){
  const gates=[work.button&&'Button',work.wot&&'WOT',work.timer&&((work.delay?.[0]??0)/100).toFixed(2)+' s'].filter(Boolean);
  rows.push({slot:'wiring',source:'raceworks',name:gates.join(' + ')||'Off',status:'Triggers'});
 }
 const cage=CAGES.indexOf(safety.cage);
 for(const part of menu){
  if(part.slot==='tubs'&&part.installed&&!part.superseded)rows.push({...part,status:'Fitted'});
  if((part.slot==='bars'||part.slot==='ecu')&&part.installed)rows.push({...part,status:'Fitted'});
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

const sellers={raceworks:'C&S',ripco:'Ripco',rookline:'Rookline',vanta:'Vanta',overpass:'Overpass'};
const components={...slots,...PART_LABELS,block:'Block',pistons:'Pistons',rods:'Rods',bearings:'Bearings',
 'cylinder-head':'Heads',cams:'Cams',cam:'Cams','engine-cooling':'Cooling',headGasket:'Head gasket',
 'brake-pads':'Pads',induction:'Boost',nitrous:'Nitrous',filter:'Air filter',plug:'Spark plugs',
 'front-springs':'F springs','rear-springs':'R springs','front-shocks':'F shocks','rear-shocks':'R shocks',
 bars:'Bars',tubs:'Tubs',frame:'Chassis',ecu:'ECU',reduction:'Weight',cage:'Cage',autoRatios:'Gear set',manualRatios:'Gear set',
 diffRatio:'Final drive',stallRpm:'Stall',spray:'Nitrous',wiring:'Wiring'};
export function partLine(p,ctx){
 const key=p.slot??p.kind,slot=key?.endsWith('-block')?'block':key?.endsWith('-head')?'cylinder-head':key;
 const auto=ctx.transmission==='automatic';
 const label=slot==='coupler'&&auto?'Converter':components[slot]??p.type??slot??'Part';
 const job=p.source==='raceworks'||/^works-/.test(p.id??'')||/^chute/.test(slot);
 const motorPart=PART_LABELS[slot]||slot==='headGasket';
 const shop=p.shopId??(job||motorPart&&ctx.engine?.startsWith('oem')?'raceworks':'');
 let detail=p.line||p.name.replace(/^C&S /,'').split(' · ')[0];
 if(slot==='emulsion')return {label:'Oil',detail:'Coolant in oil',shop:''};
 if(slot==='filter'&&p.status==='Optional')return {label,detail:'Open intake',shop:''};
 if(p.status==='Missing')return {label,detail:'—',shop:''};
 if(slot==='chassis')detail=['Stock','Tube front','Back half','Tube front + back half','Pro Mod'][ctx.work?.frame??0];else if(p.dragUse)detail=(p.dragUse==='Street'?'M/T ':'Hoosier ')+p.size.replaceAll(' ','');
 else if(slot==='spray')detail=p.name;
 else if(slot==='gearbox'&&!p.id)detail=auto?'Stock auto':'Stock manual';
 else if(slot==='diffRatio')detail=(ctx.work.diffRatio[0]/100).toFixed(2)+':1';
 else if(slot==='stallRpm')detail=ctx.work.stallRpm[0]+' rpm';
 else if(slot==='tubs')detail=p.level===2?'Mini':'Big';
 else if(slot==='cage')detail=detail.replace(' cage','');
 else if(slot==='ecu')detail='Programmable';
 else if(/^chute/.test(slot))detail='Drag chute';
 else if(p.factory)detail='Stock';
 else if(p.physics?.stall&&!p.line)detail='High stall '+Math.round((ctx.modelId==='01'?2100:2400)*p.physics.stall);
 else if(!p.id&&!job&&!p.line&&!p.shopId&&!p.name.includes('Iridium')){
  detail=motorPart&&ctx.engine!=='stock'?(MOTORS[ctx.engine]?.name??'Stock').split(' · ')[0]:'Stock';
 }
 return {label,detail,shop};
}

export function renderClipboard(dialog,car,ctx,service,offers=[],fit=null){
 const get=id=>dialog.querySelector('#clipboard-'+id);
 const list=get('list');
 const engine=MOTORS[ctx.engine]?.name??STARTER_SPECS[ctx.modelId].engine.code;
 // Existing cars can still have a pre-billet Raceworks engine package.
 const packageName=['','CNC heads & race cams','Forged stroker','Extreme turbo build'][ctx.work?.[ctx.engine]];
 get('car').textContent=[car,ctx.plate,engine,drivetrain(ctx.modelId,ctx.work),fuelSystem(ctx.modelId,ctx.engine,ctx.work),packageName,kgText(vehicleMass({...ctx,service}).kg).replace(' kg','\u00a0kg')].filter(Boolean).join(' · ');
 const rows=installedParts(ctx,service);
 if(service.coolantInOil)rows.unshift({slot:'emulsion',name:'Coolant in oil',status:'Flush'});
 // Fill down each column in the original fitment order.
 list.replaceChildren();
 const lines=rows.map(p=>partLine(p,ctx));
 list.classList.add('has-lines');
 let key=get('key');
 if(!key){
  key=document.createElement('div');key.id='clipboard-key';list.before(key);
 }
 key.replaceChildren();
 for(const [id,name] of Object.entries(sellers))if(lines.some(l=>l.shop===id)){
  const entry=document.createElement('span');entry.dataset.shop=id;entry.textContent=name;key.append(entry);
 }
 for(const columns of [1,2,3]){
  list.style.setProperty('--rows-'+columns,Math.max(1,Math.ceil(rows.length/columns)));
 }
 for(const [i,part] of rows.entries()){
  const offer=part.status==='Missing'&&offers.find(o=>o.key===part.key&&o.missing);
  const action=offer?.item&&fit;
  const row=document.createElement(action?'button':'div'),label=document.createElement('span'),state=document.createElement('span');
  const detail=document.createElement('span'),line=lines[i];
  row.className='clipboard-row';
  if(!action)row.setAttribute('role','listitem');
  label.textContent=line.label;
  detail.className='build-name';detail.textContent=line.detail;detail.dataset.shop=line.shop;
  row.title=part.slot==='emulsion'?'Drain and refill with fresh oil or flush in Service → Systems → Lubrication':part.name;
  row.setAttribute('aria-label',[line.label,part.name,sellers[line.shop],part.status].filter(Boolean).join(', '));
  state.textContent=part.status;
  if(part.status.endsWith('% wear')){
   const unit=document.createElement('span');
   unit.className='wear-unit';unit.textContent=' wear';
   state.textContent=part.status.slice(0,-5);state.append(unit);

  }
  if(part.status==='Flush'||part.status==='100% wear'||part.status==='Missing')state.className='failed';
  if(offer&&action){
   const spare=offer.item;
   const title=spare.name||part.name;
   row.type='button';row.dataset.fit=offer.key;
   detail.textContent='Fit '+title;
   row.title='Fit '+title+' · '+Math.round(offer.next/1e6)+'% condition · Free';
   row.setAttribute('aria-label',line.label+' missing. '+row.title);
   row.onclick=()=>fit(offer,row,detail);
  }else if(part.status==='Missing'){
   row.dataset.empty='true';detail.textContent='Not in totes';
  }
  row.append(label,detail,state);
  list.append(row);
 }
 list.scrollTop=0;
}
