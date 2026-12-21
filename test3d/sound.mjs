import {opening} from '../graphics-overhaul/physics/secondaries-v1.16.6.mjs';
import {MOTORS} from '../graphics-overhaul/physics/engine-projects-v1.16.3.mjs';
// Loaded contact patches contribute to rolling noise. Longitudinal slip is
// signed, lateral scrub follows tyre slip angle and fades at walking speed.
export function contactSound(car){
 const speed=Math.abs(car.speedMps??0);
 let weight=0,pattern=0,spin=0,brake=0,scrub=0,sliding=0;
 for(const [corner,w] of Object.entries(car.wheelContacts??{})){
  if(!(w.loadN>10)||w.liftM>0)continue;
  const tread=car.appearance?.[corner.startsWith('front')?'front':'rear']?.treadPattern??w.treadPattern;
  const texture=tread==='slick'?.24:tread==='drag-radial'?.59:tread==='runner'?.8:1;
  const load=Math.min(1.3,w.loadN/Math.max(100,w.staticN??3500));
  weight+=load;pattern+=texture*load;
  const relative=(w.slipSpeedMps??0)*(car.speedMps<0?-1:1);
  const loss=w.slipping?Math.min(1,Math.max(0,Math.abs(relative)-.35)/10)*Math.sqrt(load):0;
  const side=Math.min(1,Math.max(0,Math.abs(w.slipAngleRad??0)-.032)*9)*Math.min(1,speed/9)*Math.sqrt(load);
  spin=Math.max(spin,relative>0?loss:0);brake=Math.max(brake,relative<0?loss:0);
  scrub=Math.max(scrub,side);sliding=Math.max(sliding,Math.abs(relative)*loss);
 }
 const tread=weight?pattern/weight:0;
 return {speed,tread,roll:Math.min(1,speed/46)*Math.min(1,weight/3)*(.48+.52*tread),
  skid:Math.min(1,Math.hypot(spin,brake,scrub)),pitch:520+210*tread+180*brake+105*scrub+Math.min(350,sliding*8)};
}
export function voice(car,own=true,delta=0){
 const key=car.engineId&&car.engineId!=='stock'?car.engineId:car.modelId==='18'?'jz':'oem'+car.modelId;
 const motor=MOTORS[key]??MOTORS.oem01;
 const type=({V8:'v8',V6:'v6','Boxer four':'boxer','Straight six':'i6','Twin rotor':'rotary'})[motor.layout]??'i4';
 const blower=!!car.supercharger;
 const turbo=!blower&&(car.turbo||['oem04','oem15','oem17','rb','rew','evo','jz'].includes(key));
 const exit=car.appearance?.exit??car.exhaustExit??'standard';
 return {exit,identity:key+':'+Number(turbo)+':'+Number(blower)+':'+exit,blower,centrifugal:!!car.centrifugal,
  spraying:!!(car.engineRunning&&car.nitrousActive),type,litres:motor.displacementCc/1000,turbo,
  secondary:car.fuel==='Carby'&&car.engineRunning?opening(car.throttle??0,car.secondaryOpen):0,
  grindCount:car.grindCount,rpm:car.engineRunning?car.rpm:0,throttle:car.throttle??0,gear:car.gear,boostPsi:car.boostPsi,
  volume:own?.51:.258/(1+Math.abs(delta)*.035),pan:(own?.055:.37)*(car.laneId==='left'?-1:1),
  faults:car.gauges,road:contactSound(car)};
}
if(typeof window!=='undefined'&&typeof document!=='undefined'&&document.querySelector?.('#music-level'))install();
function install(){
 const Context=window.AudioContext||window.webkitAudioContext;
 let inLot=false,ambience,radio,lotLoading=false;
 let context,music,engine,node,track,preparing=false,racing=false,muted=false,dyno=0,until=0;
 const byId=id=>document.getElementById(id);
 const levels=['music','engine','ambience'].map(name=>{
  const slider=byId(name+'-level'),value=byId(name+'-percent');
  try{slider.value=localStorage.getItem('mmc-'+name+'-level')??slider.value}catch{}
  value.textContent=slider.value+'%';
  slider.oninput=()=>{
   value.textContent=slider.value+'%';
   try{localStorage.setItem('mmc-'+name+'-level',slider.value)}catch{}
   mix(.08);
  };
  return slider;
 });
 function fade(gain,target,duration){
  const t=context.currentTime,p=gain.gain;
  const from=p.value;
  p.cancelScheduledValues(t);p.setValueAtTime(from,t);p.linearRampToValueAtTime(target,t+duration);
 }
 function mix(seconds=.78){
  if(!context)return;
  const master=muted||document.hidden?0:Number(byId('volume-slider').value)/100;
  const silent=preparing||racing;
  const score=silent?0:master*levels[0].value/100;
  const transition=silent?Math.min(seconds,.39):seconds;
  fade(music,inLot?0:score*(dyno?.21:.49),transition);
  fade(radio,inLot?score*.35:0,transition);
  fade(ambience,inLot&&!silent?master*levels[2].value/100*.83:0,transition);
  fade(engine,master*levels[1].value/100,.038);
 }
 // The chatter and passing cars are one seamless environmental bed.
 // Fetch it only after visiting the lot. Late decodes respect race mute.
 function loadLot(){
  if(!context||!inLot||lotLoading)return;
  lotLoading=true;
  fetch(new URL('../graphics-overhaul/assets/audio/maccas-v1.16.2.mp3',import.meta.url))
   .then(r=>r.arrayBuffer()).then(bytes=>context.decodeAudioData(bytes)).then(buffer=>{
    const source=context.createBufferSource();
    source.buffer=buffer;source.loop=true;source.connect(ambience);
    source.start(0,Math.random()*buffer.duration);mix(.86);
   }).catch(()=>{lotLoading=false;byId('ambience-percent').textContent='Unavailable'});
 }
 function unlock(){
  if(!Context)return;
  try{
   if(!context){
    context=new Context({latencyHint:'interactive'});
    music=context.createGain();engine=context.createGain();
    ambience=context.createGain();radio=context.createGain();
    for(const g of [music,engine,ambience,radio]){g.gain.value=0;g.connect(context.destination)}
    context.audioWorklet?.addModule(new URL('../graphics-overhaul/physics/exhaust-v1.16.23.mjs',import.meta.url)).then(()=>{
     node=new AudioWorkletNode(context,'mmc-exhaust',{outputChannelCount:[2]});
     node.connect(engine);
    }).catch(error=>{console.warn('Engine audio unavailable',error.message);byId('engine-percent').textContent='Unavailable'});
    fetch(new URL('../graphics-overhaul/assets/audio/last-servo-v1.16.2.mp3',import.meta.url))
     .then(r=>r.arrayBuffer()).then(bytes=>context.decodeAudioData(bytes)).then(buffer=>{
      track=context.createBufferSource();track.buffer=buffer;track.loop=true;track.connect(music);
      // Roll off the top end and set the music back in the parked cars.
      // Both speakers use the running menu track so the beat stays in sync.
      for(const [pan,hz,delay,level] of [[-.62,1470,.017,.76],[.74,740,.043,.39]]){
       const lpf=context.createBiquadFilter(),woofer=context.createBiquadFilter();
       lpf.type='lowpass';lpf.frequency.value=hz;lpf.Q.value=.35;
       woofer.type='lowshelf';woofer.frequency.value=156;woofer.gain.value=3;
       const wait=context.createDelay(.1),panner=context.createStereoPanner(),amp=context.createGain();
       wait.delayTime.value=delay;panner.pan.value=pan;amp.gain.value=level;
       track.connect(lpf).connect(woofer).connect(wait).connect(panner).connect(amp).connect(radio);
      }
      track.start();mix(1.2);
     }).catch(()=>{byId('music-percent').textContent='Unavailable'});
    loadLot();mix();
   }
   if(context.state==='suspended')context.resume().catch(()=>{});
  }catch{}
 }
 function send(data){node?.port.postMessage(data)}
 function stopDyno(){if(dyno){dyno=0;send([]);mix()}}
 const api={
  prepare(){
   stopDyno();preparing=true;
   const fadeOut=context?.state==='running'&&[music,radio,ambience].some(g=>g.gain.value>.001);
   mix(.39);until=performance.now()+(fadeOut?430:0);
  },
  async silent(){
   const left=until-performance.now();
   if(left>0)await new Promise(done=>setTimeout(done,left));
   if(preparing&&music)for(const g of [music,radio,ambience]){g.gain.cancelScheduledValues(context.currentTime);g.gain.setValueAtTime(0,context.currentTime)}
  },
  phase(active,parking=false){
   preparing=false;racing=active;inLot=parking;loadLot();
   if(!active)send([]);
   mix(active?.04:1.16);
  },
  drive(frame){
   if(!node||!racing)return;
   if(!frame||frame.paused||frame.phase!=='racing'||document.hidden){send([]);return}
   const own=frame.lanes.find(l=>l.laneId===frame.myLane);
   if(own)send(frame.lanes.map(l=>voice(l,l===own,l.distanceM-own.distanceM)));
  },
  dynoStart(){if(!racing&&!preparing){dyno=1;mix(.3)}},
  dynoSample(sheet,rpm,throttle){
   if(!racing&&!preparing&&!document.hidden){
    if(!dyno){dyno=1;mix(.3)}
    const comp=sheet.compressor,blower=sheet.induction==='supercharger';
    const rise=comp?Math.min(1,rpm/comp.spoolRpm):0;
    const load=Math.max(0,(throttle-.18)/.82);
    const boostPsi=comp?comp.psi*load*(blower&&!comp.centrifugal?rise:rise*rise):0;
    send([voice({...sheet,engineId:sheet.engine,rpm,engineRunning:true,throttle,boostPsi,
     turbo:sheet.induction==='turbo',supercharger:blower,centrifugal:comp?.centrifugal})]);
   }
  },
  dynoStop:stopDyno
 };
 window.MMCDriveAudio=api;
 for(const event of ['pointerdown','keydown','click','touchend'])document.addEventListener(event,unlock,{capture:true,passive:true});
 byId('volume-slider').addEventListener('input',()=>mix(.065));
 document.addEventListener('visibilitychange',()=>{if(document.hidden){stopDyno();send([])}mix(.12)});
 window.addEventListener('pagehide',()=>{muted=true;send([]);mix(.06)});
 window.addEventListener('pageshow',()=>{muted=false;mix()});
}
