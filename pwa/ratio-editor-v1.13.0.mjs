import {ratioDefaults,validRatios} from '../graphics-overhaul/physics/raceworks-v1.13.0.mjs';

// All stored ratios are in hundredths. Keep pending edits out of the saved
// order until the player confirms the complete set and the quoted price.
export function editRatios(item,plate,cash){
 const diff=item.editor==='diff',defaults=ratioDefaults[item.editor];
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
 node(header,'h2',diff?'Final drive':item.name+' ratios').id='ratio-title';
 node(dialog,'p',diff?'Set the diff from 2.00 to 6.00. This overrides the fitted ratio.':
   'Enter ratios from 0.50 to 5.00. Each gear must be lower than the last.','ratio-guide');
 const list=node(dialog,'div','','ratio-grid');
 const fields=initial.map((n,i)=>{
  const row=node(list,'div','','ratio-row'),title=diff?'Diff':'Gear '+(i+1);
  const label=node(row,'label',title);label.htmlFor='works-gear-'+i;
  const step=delta=>{
   const value=parse(field);
   field.value=(Math.min(diff?600:500,Math.max(diff?200:50,(Number.isInteger(value)?value:n)+delta))/100).toFixed(2);
   validate();
  };
  const minus=btn(row,'−',()=>step(-1));minus.setAttribute('aria-label','Decrease '+title);
  const field=node(row,'input','');field.type='text';field.inputMode='decimal';field.maxLength=5;
  field.id=label.htmlFor;field.value=(n/100).toFixed(2);
  field.addEventListener('focus',()=>field.select());field.addEventListener('input',()=>validate());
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
 btn(footer,'Reset',()=>{fields.forEach((el,i)=>el.value=(initial[i]/100).toFixed(2));validate()});
 let confirmed=null;
 const pay=btn(footer,'Confirm $'+item.price.toLocaleString('en-AU'),()=>{
  const values=validate();if(pay.disabled)return;
  confirmed=values;dialog.close();
 },'ratio-pay');
 function parse(el){
  const v=el.value.trim().replace(',','.');
  return /^(?:\d(?:\.\d{0,2})?|\.\d{1,2})$/.test(v)?Math.round(Number(v)*100):NaN;
 }
 function validate(){
  const ratios=fields.map(parse);
  const invalid=!validRatios(item.slot,ratios),same=JSON.stringify(item.prior??item.factory)===JSON.stringify(ratios);
  const reason=invalid?(diff?'Choose a ratio from 2.00 to 6.00.':'Check the range and descending gear order.'):
   same?'Already fitted. Change a ratio to order.':cash<item.price?'Not enough cash.':'';
  status.textContent=reason||'Each change is a paid order. Check the ratios before confirming.';
  pay.disabled=!!reason;return ratios;
 }
 validate();
 return new Promise(resolve=>{
  dialog.addEventListener('close',()=>{dialog.remove();resolve(confirmed)},{once:true});
  document.body.append(dialog);dialog.showModal();
 });
}
