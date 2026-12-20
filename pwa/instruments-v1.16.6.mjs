// A tool reads and writes the same field as the fine controls. No random
// targets, pass marks or second copy of the tune.
let serial=0;
export function instrument(kind,label,{min,max,step,read,write,format,disabled=()=>false}){
 const el=document.createElement('div'),id='metal'+(++serial);
 el.className='bench-tool';el.dataset.tool=kind;
 const [hint,lo,hi]=({
  timing:['Turn the timing dial','Retard','Advance'],
  mixture:['Turn the mixture screw','Lean','Rich'],
  secondaryJet:['Slide in secondary jets','Smaller','Larger'],
  secondaryOpen:['Set the linkage','Earlier','Later'],
  mainJet:['Slide in a main jet','Smaller','Larger'],
  gap:['Slide the feeler gauge','Close','Open'],
  heatRange:['Slide the plug to a heat range','Cold','Hot'],
  stall:['Turn the stall dial','Lower','Higher'],
  delay:['Set the delay after launch','Earlier','Later'],
  ratio:['Turn the gear pair','Taller','Shorter']
 })[kind];
 const rotary=['timing','mixture','secondaryOpen','stall','ratio','delay'].includes(kind);
 const steel='url(#'+id+')',brass='url(#b'+id+')';
 const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
 const ring=(r,fill,stroke='#08121b')=>`<circle r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`;
 const turn=(angle,body)=>`<g transform="rotate(${angle})">${body}</g>`;
 const gear=(n,r)=>repeat(n,i=>turn(i*360/n,`<rect x="-4" y="${-r-6}" width="8" height="12" rx="1" fill="${steel}"/>`))+ring(r,steel)+ring(r-7,'#1b2d3a')+repeat(5,i=>turn(i*72,`<path stroke="${steel}" stroke-width="8" d="M0 0V-${r-6}"/>`))+ring(12,brass)+ring(6,'#07121b');
 const pointer='<path d="M-4 -32L0 -50L4 -32V-12H-4Z" fill="#ffbe50"/>';
 const dial=ring(62,steel)+ring(58,'#111e2c')+repeat(41,i=>turn(-130+i*6.5,`<path stroke="${i%5?'#aebfc9':'#ffcd7f'}" stroke-width="${i%5?1:3}" d="M0 -55v${i%5?4:9}"/>`));
 const plug=`<path fill="${steel}" d="M-6 -46h12v12H-6zM-15 -5h30v18h-30zM-10 13h20v24h-20z"/><rect x="-10" y="-36" width="20" height="31" rx="4" fill="#dbe6e7"/>${repeat(5,i=>`<rect x="-12" y="${-33+i*5}" width="24" height="3" rx="1" fill="${steel}"/>`)}<path stroke="#314150" stroke-width="2" d="${repeat(6,i=>'M-10 '+(16+i*3.5)+'l20 -2')}"/><path stroke="#ffcd7f" stroke-width="4" fill="none" d="M0 37v6M-9 36v13h12"/>`;
 let art;
 if(kind==='ratio')art=`<g transform="translate(-33 0)"><g class="tool-move">${gear(20,43)}</g></g><g transform="translate(42 0)"><g class="tool-mate">${gear(12,26)}</g></g>`;
 else if(rotary)art=dial+`<g class="tool-move">${kind==='mixture'?ring(39,brass)+ring(31,brass)+
  '<rect x="-6" y="-31" width="12" height="62" rx="2" fill="#412911"/>':ring(35,steel)+ring(30,'#253b4a')+repeat(12,i=>turn(i*30,'<circle cy="-26" r="2" fill="#08131f"/>'))}${pointer}</g>`+(kind==='mixture'?'':ring(10,steel));
 else if(kind==='gap')art=`<g transform="translate(0 -51)">${plug}</g><path d="M-21 0v42h28" stroke="${steel}" stroke-width="12" fill="none" class="tool-mate"/><path d="M0 -13V9" stroke="#efc785" stroke-width="11"/><g class="tool-move"><path d="M-14 13H202V44L-14 19Z" fill="${steel}"/>${repeat(12,i=>`<path d="M${i*14} 13v${i%2?6:10}" stroke="#233343" stroke-width="2"/>`)}</g>`;
 else art=`<rect x="-120" y="-6" width="240" height="12" rx="5" fill="#030c13"/>${repeat(kind==='heatRange'?9:21,i=>`<path d="M${-110+i*(kind==='heatRange'?27.5:11)} 22v9" stroke="#afc1cb" stroke-width="2"/>`)}<g class="tool-move">${kind==='heatRange'?plug:`<rect x="-18" y="-27" width="36" height="54" rx="5" fill="${brass}"/>${ring(32,brass)}${ring(23,brass)}<circle class="tool-mate" fill="#050d18"/>`}</g>`;
 el.innerHTML=`<div class="tool-heading"><span></span><b></b></div>
 <svg viewBox="0 0 320 136" role="slider" tabindex="0" aria-valuemin="${min}" aria-valuemax="${max}">
 <defs>${[id,'b'+id].map((name,i)=>`<linearGradient id="${name}" x2=".85" y2=".5">${(i?['#794823','#ffe0a1','#a46428','#ffce74']:['#455565','#ecf6ff','#728799','#c8d2d8']).map((c,j)=>`<stop offset="${j/3}" stop-color="${c}"/>`).join('')}</linearGradient>`).join('')}</defs>
 <g transform="translate(160 68)">${art}</g></svg>
 <div class="tool-hint"><span>− ${lo}</span><strong>${hint}</strong><span>${hi} +</span></div>`;
 el.querySelector('span').textContent=label;
 const svg=el.querySelector('svg'),move=svg.querySelector('.tool-move'),mate=svg.querySelector('.tool-mate');
 svg.setAttribute('aria-label',label+' tool');
 const pos=(target,x)=>target.setAttribute('transform',x);
 function sync(){
  const n=read(),ok=Number.isFinite(n)&&!disabled(),x=ok?Math.min(1,Math.max(0,(n-min)/(max-min))):.5;
  const value=ok?format(n):'—';
  el.querySelector('b').textContent=value;
  svg.setAttribute('aria-valuenow',ok?n:min);svg.setAttribute('aria-valuetext',value);
  if(rotary){
   pos(move,'rotate('+(260*x-130)+')');
   if(mate)pos(mate,'rotate('+(15-(260*x-130)*5/3)+')');
  }else if(kind==='gap'){
   pos(move,'translate('+(-x*172)+' 0)');pos(mate,'translate(0 '+(-14+20*x)+')');
  }else{
   pos(move,'translate('+(x*220-110)+' 0)');
   if(mate)mate.setAttribute('r',4+x*12);
  }
 }
 const put=n=>{
  if(disabled()||!Number.isFinite(n))return;
  const value=Math.max(min,Math.min(max,min+Math.round((n-min)/step)*step));
  if(read()!==value)write(value);
  sync();
 };
 const angle=e=>{
  const r=svg.getBoundingClientRect();
  const offset=kind==='ratio'?33*Math.min(r.width/320,r.height/136):0;
  return Math.atan2(e.clientX-r.left-r.width/2+offset,r.top+r.height/2-e.clientY)*180/Math.PI;
 };
 let grip;
 svg.onpointerdown=e=>{
  if(disabled()||!e.isPrimary||e.button!==0)return;
  e.preventDefault();svg.setPointerCapture(e.pointerId);
  grip={x:e.clientX,value:Number.isFinite(read())?read():min,a:angle(e),rotation:0};
 };
 svg.onpointermove=e=>{
  if(!grip||!svg.hasPointerCapture(e.pointerId))return;
  const a=angle(e);grip.rotation+=((a-grip.a+540)%360)-180;grip.a=a;
  const shift=(e.clientX-grip.x)/Math.min(svg.clientWidth,svg.clientHeight*320/136);
  put(grip.value+(max-min)*(rotary?grip.rotation/260:kind==='gap'?-shift*320/172:shift*320/220));
 };
 svg.onlostpointercapture=()=>{grip=null};
 svg.onkeydown=e=>{
  const d={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];
  if(d){e.preventDefault();put(read()+d*step)}
 };
 el.sync=sync;sync();return el;
}

// Plug or unplug a trigger. Dragging onto the opposite terminal and tapping
// that terminal use the same existing, confirmed Raceworks order.
export function wireTask(item){
 const dialog=document.createElement('dialog'),on=!!item.level;
 dialog.className='wire-task';
 dialog.innerHTML=`<h2></h2><p>Drag the lead to the lit socket or tap it.</p>
 <div class="lead-panel"><svg viewBox="0 0 300 112">
 <circle cx="150" cy="102" r="9" fill="#8298ac"/>
 <path stroke="#050709" stroke-width="14" fill="none"/><path stroke="#e34433" stroke-width="8" fill="none"/>
 <circle class="jack" r="14" fill="#eab656" stroke="#fff0bd" stroke-width="3"/></svg>
 <button>Off</button><button>On</button></div>
 <p>All enabled triggers must agree.</p><button>Cancel</button>`;
 dialog.querySelector('h2').textContent=item.name.split(' · ')[0];
 const [off,enable,cancel]=dialog.querySelectorAll('button'),target=on?enable:off;
 const panel=dialog.querySelector('.lead-panel'),svg=panel.querySelector('svg');
 function line(x,y){
  for(const p of svg.querySelectorAll('path'))p.setAttribute('d','M150 102 Q150 60 '+x+' '+y);
  const jack=svg.querySelector('.jack');jack.setAttribute('cx',x);jack.setAttribute('cy',y);
 }
 const reset=()=>line(on?50:250,50);
 reset();
 return new Promise(resolve=>{
  let accept=false;
  const connect=()=>{accept=true;dialog.close()};
  target.className='live';target.onclick=connect;cancel.onclick=()=>dialog.close();
  const source=on?off:enable;
  source.onpointerdown=e=>source.setPointerCapture(e.pointerId);
  source.onpointermove=e=>{
   if(!source.hasPointerCapture(e.pointerId))return;
   const r=panel.getBoundingClientRect();
   line((e.clientX-r.x)*300/r.width,(e.clientY-r.y)*112/r.height);
  };
  source.onpointerup=e=>{
   const r=target.getBoundingClientRect();
   if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)connect();
  };
  source.onlostpointercapture=reset;
  dialog.onclose=()=>{dialog.remove();resolve(accept)};
  document.body.append(dialog);dialog.showModal();
 });
}
