import {instrument} from './instruments-v1.16.3.mjs';
import {ratioDefaults,validRatios,stallRange} from '../graphics-overhaul/physics/raceworks-v1.16.3.mjs';

// Ratios use hundredths and stall speed uses whole RPM. Keep edits out of the saved
// order until the player confirms the complete set and the quoted price.
export function editRatios(item,plate,cash){
 const timer=item.editor==='delay',diff=item.editor==='diff',stall=item.editor==='stall',defaults=ratioDefaults[item.editor];
 const format=n=>stall?String(n):(n/100).toFixed(2);
 const {min,max,step:increment}=timer?{min:0,max:3000,step:5}:stall?stallRange:{min:diff?200:50,max:diff?600:500,step:1};
 const initial=item.prior?.length===defaults.length?item.prior:item.factory??defaults;
 const dialog=document.createElement('dialog');
 dialog.id='works-ratios';dialog.setAttribute('aria-labelledby','ratio-title');
 const node=(parent,tag,text,cls)=>{
  const n=document.createElement(tag);n.textContent=text;
  if(cls)n.className=cls;parent.append(n);return n;
 };
 const btn=(parent,text,fn,cls)=>{
  const b=node(parent,'button',text,cls);b.type='button';b.onclick=fn;return b;
 };
 const header=node(dialog,'header','');
 node(header,'span','CUT & SHUT   /   '+plate);
 node(header,'h2',timer?'Nitrous delay':stall?'Converter stall':diff?'Final drive':item.name.replace(/ ratios$/i,'')+' ratios').id='ratio-title';
 node(dialog,'p',timer?'Seconds after launch, from 0.00 to 30.00.':stall?'1,800–5,500 RPM in 100 RPM steps. Overrides the fitted converter stall.':
   diff?'Set the diff from 2.00 to 6.00. This overrides the fitted ratio.':
   'Enter ratios from 0.50 to 5.00. Each gear must be lower than the last.','ratio-guide');
 const bench=node(dialog,'section','','ratio-bench');
 const list=node(dialog,'div','','ratio-grid');
 const fields=initial.map((n,i)=>{
  const row=node(list,'div','','ratio-row'),title=timer?'Seconds':stall?'RPM':diff?'Diff':'Gear '+(i+1);
  const label=node(row,'label',title);label.htmlFor='works-gear-'+i;
  const step=delta=>{
   activate();
   const value=parse(field);
   const base=Number.isInteger(value)?value:n;
   const index=delta>0?Math.floor(base/increment):Math.ceil(base/increment);
   field.value=format(Math.min(max,Math.max(min,(index+delta)*increment)));
   validate();
  };
  const minus=btn(row,'−',()=>step(-1));minus.setAttribute('aria-label','Decrease '+title);
  const field=node(row,'input','');field.type='text';field.inputMode=stall?'numeric':'decimal';field.maxLength=5;
  field.id=label.htmlFor;field.value=format(n);
  const tool=instrument(timer?'delay':stall?'stall':'ratio',title,{min,max,step:increment,format,
   read:()=>parse(field),write:n=>{field.value=format(n);validate()}});
  function activate(){
   bench.replaceChildren(tool);tool.sync();
   for(const child of list.children)child.classList.toggle('chosen',child===row);
  }
  label.onclick=activate;
  if(!i)activate();
  field.addEventListener('focus',()=>{activate();field.select()});field.addEventListener('input',()=>validate());
  field.addEventListener('keydown',e=>{
   if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();step(e.key==='ArrowUp'?1:-1)}
   if(e.key==='Enter'){e.preventDefault();field.blur();if(!pay.disabled)pay.focus()}
  });
  const plus=btn(row,'+',()=>step(1));plus.setAttribute('aria-label','Increase '+title);
  return field;
 });
 const status=node(dialog,'p','','ratio-status');status.setAttribute('role','status');
 const footer=node(dialog,'footer','');
 btn(footer,'Cancel',()=>dialog.close());
 btn(footer,'Reset',()=>{fields.forEach((el,i)=>el.value=format(initial[i]));validate()});
 let confirmed=null;
 const pay=btn(footer,timer||stall&&item.prior?'Apply free':'Confirm $'+item.price.toLocaleString('en-AU'),()=>{
  const values=validate();if(pay.disabled)return;
  confirmed=values;dialog.close();
 },'ratio-pay');
 function parse(el){
  if(stall)return /^\d{4}$/.test(el.value.trim())?Number(el.value.trim()):NaN;
  const v=el.value.trim().replace(',','.');
  if(timer)return /^\d{1,2}(?:\.\d{0,2})?$/.test(v)?Math.round(Number(v)*100):NaN;
  return /^(?:\d(?:\.\d{0,2})?|\.\d{1,2})$/.test(v)?Math.round(Number(v)*100):NaN;
 }
 function validate(){
  bench.firstChild.sync();
  const ratios=fields.map(parse);
  const invalid=!validRatios(item.slot,ratios),same=JSON.stringify(item.prior??item.factory)===JSON.stringify(ratios);
  const reason=invalid?(timer?'Choose 0.00 to 30.00 seconds.':stall?'Enter 1,800–5,500 RPM in steps of 100.':diff?'Choose a ratio from 2.00 to 6.00.':'Check the range and descending gear order.'):
   same?(timer?'Already set.':stall?'Already set. Choose another stall speed.':'Already fitted. Change a ratio to order.'):cash<item.price?'Not enough cash.':'';
  status.textContent=reason||(timer?'Free adjustments. All enabled triggers must agree.':stall?'Free adjustments after purchase. Manual conversion removes this upgrade.':'Each change is a paid order. Check the ratios before confirming.');
  pay.disabled=!!reason;return ratios;
 }
 validate();
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>{dialog.remove();resolve(confirmed)},{once:true});
  document.body.append(dialog);dialog.showModal();
 });
}
