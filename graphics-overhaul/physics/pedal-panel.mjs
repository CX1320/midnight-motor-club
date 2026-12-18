// Development-only original MMC pedal panel. The simulation reads getState()
// on its fixed step; rendering and pointer event rates never determine torque.
import { resolveRacePedals } from './brakes-and-controls.mjs';
const clamp=x=>Number.isFinite(Number(x))?Math.min(1,Math.max(0,Number(x))):0;
export function pedalLayout({transmission,clutchSlipperFitted=false,inputMode='local'}){
 if(!['manual','automatic'].includes(transmission))throw new TypeError('Invalid transmission');
 if(!['local','controller'].includes(inputMode))throw new TypeError('Invalid input mode');
 const manual=transmission==='manual';
 return {
  manual,
  slider:manual&&clutchSlipperFitted===true&&inputMode==='local',
  actions:manual?['clutchPedal','footBrake','throttle','handbrake']:['footBrake','throttle','handbrake']
 };
}
export function panelPedals({transmission,clutchSlipperFitted=false,inputMode='local',active=false,race={},held=[],slip=0}){
 const layout=pedalLayout({transmission,clutchSlipperFitted,inputMode});
 const physical=Object.fromEntries(['throttle','clutch','manualFootBrake','handbrake'].map(k=>[k,clamp(race[k])]));
 const pedals=resolveRacePedals({transmission,active,race:physical});
 if(!active||inputMode==='controller')return pedals;
 for(const key of ['throttle','footBrake','handbrake'])if(held.includes(key))pedals[key]=1;
 if(layout.manual){
  // A stock local clutch (including keyboard) is digital even if a pointer
  // sends fractional pressure. The upgrade gives local players latched travel.
  pedals.clutchPedal=layout.slider?clamp(slip):Number(held.includes('clutchPedal')||physical.clutch>.5);
 }
 return pedals;
}
export function createPedalPanel(host,initial){
 const doc=host.ownerDocument,win=doc.defaultView;
 let context={active:false,inputMode:'local',clutchSlipperFitted:false,...initial},slip=0,disposed=false;
 let state=panelPedals(context);
 // Pointer IDs are independent: release of a throttle finger must not release
 // the handbrake or a second finger on another control.
 const pointers=new Map(),keyboard=new Set(),buttons=new Map();
 const root=doc.createElement('section');
 root.className='mmc-pedal-panel';root.setAttribute('aria-label','Race controls');
 host.append(root);
 const labels={clutchPedal:'Clutch',footBrake:'Brake',throttle:'Throttle',handbrake:'Handbrake'};
 let slider=null,layoutKey='';
 function held(){return [...new Set([...pointers.values(),...keyboard])];}
 function refresh(){
  if(disposed)return;
  state=panelPedals({...context,held:held(),slip});
  for(const [key,button] of buttons){
   const value=state[key]??0;
   button.style.setProperty('--travel',String(value));
   button.dataset.applied=value>.01?'true':'false';
   const pressed=value>.5?'true':'false';
   if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
   button.disabled=!context.active||context.inputMode==='controller';
  }
  if(slider){slider.disabled=!context.active;slider.value=String(Math.round(slip*100));}
  root.hidden=!context.active;
 }
 function clearHeld(){pointers.clear();keyboard.clear();}
 function release(e){if(pointers.delete(e.pointerId))refresh();}
 function rebuild(){
  const layout=pedalLayout(context),key=JSON.stringify(layout);
  if(key===layoutKey)return;
  layoutKey=key;clearHeld();buttons.clear();slider=null;root.replaceChildren();
  for(const action of layout.actions){
   const wrapper=doc.createElement('div');wrapper.className='mmc-pedal-control';
   const label=doc.createElement('span');label.textContent=labels[action];
   const button=doc.createElement('button');button.type='button';
   button.className='mmc-race-pedal mmc-race-'+action;button.setAttribute('aria-label',labels[action]);
   button.setAttribute('aria-pressed','false');
   const surface=doc.createElement('span');surface.className='mmc-pedal-motion';surface.setAttribute('aria-hidden','true');
   button.append(surface);buttons.set(action,button);
   if(action==='clutchPedal'&&layout.slider){
    // The upgraded clutch is a persistent travel setting, not a second
    // binary pedal. It is reset only at a race/context boundary.
    button.setAttribute('aria-hidden','true');button.tabIndex=-1;
    button.classList.add('mmc-travel-display');
    slider=doc.createElement('input');slider.type='range';slider.min='0';slider.max='100';slider.step='1';
    slider.className='mmc-clutch-slip';slider.setAttribute('aria-label','Clutch travel');
    slider.setAttribute('aria-orientation','vertical');
    slider.addEventListener('input',()=>{slip=clamp(Number(slider.value)/100);refresh();});
    wrapper.append(button,slider,label);
   }else{
    button.addEventListener('pointerdown',e=>{
     if(e.button!==0||!context.active||context.inputMode!=='local')return;
     e.preventDefault();pointers.set(e.pointerId,action);
     try{button.setPointerCapture(e.pointerId);}catch{}
     refresh();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,release);
    button.addEventListener('keydown',e=>{
     if((e.key===' '||e.key==='Enter')&&context.active&&context.inputMode==='local'){
      e.preventDefault();keyboard.add(action);refresh();
     }
    });
    button.addEventListener('keyup',e=>{
     if(e.key===' '||e.key==='Enter'){e.preventDefault();keyboard.delete(action);refresh();}
    });
    button.addEventListener('blur',()=>{keyboard.delete(action);refresh();});
    wrapper.append(button,label);
   }
   root.append(wrapper);
  }
 }
 function blur(){clearHeld();context={...context,race:{}};slip=0;refresh();}
 function visibility(){if(doc.hidden)blur();}
 win?.addEventListener('pointerup',release);win?.addEventListener('pointercancel',release);
 win?.addEventListener('blur',blur);doc.addEventListener('visibilitychange',visibility);
 function update(next){
  const old=context,updated={...context,...next};
  // A replaced vehicle, changed transmission/upgrade, controller handoff,
  // or leaving the race must never carry over a latched clutch/held brake.
  if(!updated.active||old.inputMode!==updated.inputMode||old.transmission!==updated.transmission||
     old.vehicleId!==updated.vehicleId||old.clutchSlipperFitted!==updated.clutchSlipperFitted){
   clearHeld();slip=0;
  }
  context=updated;
  rebuild();refresh();return {...state};
 }
 update({});
 return {update,getState:()=>({...state}),destroy(){
  if(disposed)return;disposed=true;clearHeld();slip=0;
  context={...context,active:false,race:{}};state=panelPedals(context);
  win?.removeEventListener('pointerup',release);win?.removeEventListener('pointercancel',release);
  win?.removeEventListener('blur',blur);doc.removeEventListener('visibilitychange',visibility);root.remove();
 }};
}
