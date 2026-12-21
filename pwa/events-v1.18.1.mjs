import {readDriver,drivingKey} from './driving-v1.18.1.mjs';
import {cockpit,driver,drive} from './cockpit-v1.18.1.mjs';
import {STARTER_SPECS} from '../graphics-overhaul/physics/starter-specs-v1.16.3.mjs';
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
export function create(type,model){
 if(type==='Touge'||type==='Burnout')return driver(type,model);
 const power=STARTER_SPECS[model].engine.powerKW;
 return {type,time:-3,v:type==='Roll race'?16.667:0,x:0,d:0,rival:0,heat:0,score:0,spin:0,
  power:clamp(power/125,.45,3),length:({Touge:1600,Circuit:3600,'Roll race':402.336})[type]};
}
function bend(s,d){
 if(s.type==='Circuit')return Math.sin(d*Math.PI/300)*.64+.32*Math.sin(d*Math.PI/100);

 return 0;
}
export function step(s,dt,gas,brake,steer){
 if(s.type==='Touge'||s.type==='Burnout')return drive(s,dt,gas,brake,steer);
 if(s.done)return;
 s.time+=dt;
 if(s.time<0)return;
 const a=Math.min(7.8,125*s.power/Math.max(14,s.v));
 s.x=clamp(s.x+dt*(steer*1.4-bend(s,s.d)*s.v*s.v/1100)*Math.min(1,s.v/10),-1.12,1.12);
 s.v=clamp(s.v+dt*(a*gas-brake*10-.18-.00095*s.v*s.v-(Math.abs(s.x)>.92?Math.min(10,s.v*.65):0)),0,95);
 s.d+=s.v*dt;
 s.rival+=dt*Math.min(48,16.667+s.time*3.3);
 if(s.d>=s.length||s.time>=180||s.type==='Roll race'&&s.rival>=s.length){
  s.done=true;s.won=s.d>=s.length&&(s.type!=='Roll race'||s.d>s.rival);
 }
}
function render(g,s,left,right,ctx){
 if(ctx.rollArt)ctx.road(g,ctx.rollArt,s.d);
 else{
 const sky=g.createLinearGradient(0,0,0,160);sky.addColorStop(0,'#081226');sky.addColorStop(1,'#b36358');
 g.fillStyle=sky;g.fillRect(0,0,960,165);
 g.fillStyle='#13202a';g.beginPath();g.moveTo(0,170);
 for(let x=0;x<=960;x+=8)g.lineTo(x,100+32*Math.sin(x/105)+8*Math.sin(x/15)+5*Math.cos(x/6));
 g.lineTo(960,170);g.fill();
 for(let y=0;y<270;y+=2){
  const t=(y+6)/276,z=20/t-20,mid=480+bend(s,s.d+z*.4)*270*(1-t)**2,w=t*640;
  const stripe=(Math.floor((s.d+z)/6)&1);
  g.fillStyle=stripe?'#18292a':'#1b2d2b';g.fillRect(0,160+y,960,2);
  g.fillStyle=stripe?'#ec5436':'#ddd';g.fillRect(mid-w,160+y,w*2,2);
  g.fillStyle=stripe?'#343941':'#373c44';g.fillRect(mid-w*.95,160+y,w*1.9,2);
  if(stripe&&s.type!=='Burnout'){g.fillStyle='#fcda87';g.fillRect(mid-3*t,160+y,t*6,2)}
 }
 }
 function car(pose,x,y,size,speed,plate){
  const geo=pose.geometry,k=size/geo.width;
  g.save();g.translate(x,y);g.scale(k,k);g.translate(-geo.anchorX,-geo.anchorY);
  const wheelRotation={},wheelAngularSpeed={};
  for(const key of ['frontLeft','frontRight','rearLeft','rearRight']){
   wheelRotation[key]=s.d/.32+s.spin*s.time*50;wheelAngularSpeed[key]=speed/.32+s.spin*50;
  }
  pose.render(g,{street:true,plate,paint:plate===ctx.plate?ctx.paint:'',speedMps:speed,wheelRotation,wheelAngularSpeed});
  g.restore();
 }
 const roll=s.type==='Roll race',x=roll?260+s.x*125:455+300*s.x;
 if(roll){const k=35/(35+Math.max(-14,s.rival-s.d));car(right,480+220*k,160+222*k,350*k,35,'')}
 car(left,x,395,375,s.v,ctx.plate);
 if(s.spin>0)for(let i=0;i<36;i++){
  const t=(s.time+i*.113)%1;
  g.fillStyle='rgba(220,231,238,'+s.spin*.28*(1-t)+')';g.beginPath();
  g.arc(x+Math.sin(i*12)*185,386-t*152,18+t*72,0,7);g.fill();
 }
 g.fillStyle='#05101be6';g.fillRect(0,0,960,60);
 g.font='bold 29px system-ui';g.fillStyle='#fff';
 g.fillText(s.type+'   /   '+(s.time<0?'Ready '+Math.ceil(-s.time):s.time.toFixed(2)+' s'),18,40);
 g.fillStyle='#ffcc86';g.textAlign='right';
 g.fillText(s.type==='Burnout'?Math.floor(s.score)+' pts    Heat '+Math.round(s.heat*100)+'%':
 Math.round(s.v*3.6)+' km/h    '+(s.type==='Circuit'?'Lap '+Math.min(3,1+Math.floor(s.d/1200))+'/3   ':'')+Math.max(0,Math.ceil(s.length-s.d))+' m',940,40);g.textAlign='left';
}
export async function enter(type,ctx){
 const {uid,plate,model,page,row,cleanup,draw}=ctx;
 const key='mmc-club:'+uid+':'+type;
 function button(parent,label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;parent.append(b);return b}
 if(type==='Crew'){
  const line=row('Local crew • '+(localStorage.getItem(key)||'Independent'));
  const input=document.createElement('input');input.placeholder='Crew name';input.maxLength=24;page.append(input);
  button(page,'Create',()=>{if(input.value.trim()){localStorage.setItem(key,input.value.trim());line.textContent='Local crew • '+input.value.trim()}});
  button(page,'Leave',()=>{localStorage.removeItem(key);line.textContent='Independent'});return;
 }
 const info=await ctx.inspect();
 if(info.plate!==plate)throw Error('Reopen the club for your current car.');
 if(type==='Show'){
  const cv=document.createElement('canvas');cv.width=800;cv.height=390;page.append(cv);draw(cv);
  const clean=info.rows.filter(r=>r.health>=90000000).length;
  const pts=Math.round(80*clean/Math.max(1,info.rows.length))+Math.min(20,(info.fitted?.length||0)*2);
  row((localStorage.getItem('mmc-club:'+uid+':Crew')||'Independent')+' • '+plate+' • '+pts+'/100 • '+(pts>=90?'Gold':pts>=75?'Silver':'Participant'));
  row('Club judging rewards condition and fitted upgrades.');return;
 }
 if(info.project.emptyBay||info.rows.some(r=>!r.health))throw Error('Repair the vehicle before entering.');
 if(type==='Touge'||type==='Burnout')return cockpit(type,ctx);
 if(type==='Roll race'){
  const renderer=await import('../graphics-overhaul/physics/offline-race-renderer-v1.18.0.mjs');
  ctx.rollArt=await renderer.loadOfflineRaceArt('strip');ctx.road=renderer.rollRoad;
  if(!page.isConnected)return;
 }
 const bestKey=key+':'+plate;
 const hint=row('Stock class • no wear or payouts. WASD / left stick and triggers • Esc / Menu pauses. '+({Touge:'Stay between the kerbs down the 1.6 km pass.',Circuit:'Three laps of 1.2 km. Brake for the bends.','Roll race':'Start at 60 km/h. Beat the pace car to the quarter.',Burnout:'Score 2,000 in 30 s. Keep heat between 25 and 90%. Lift or brake to cool.'})[type]);
 const best=row('Personal best • '+(localStorage.getItem(bestKey)||'—'));
 const cv=document.createElement('canvas');cv.width=960;cv.height=430;page.append(cv);
 const g=cv.getContext('2d'),left=ctx.pose('left'),right=ctx.pose('right');
 const controls=document.createElement('section');page.append(controls);
 const held=new Set(),touch=new Map();
 let s=create(type,model),frame,prev;
 function reset(){held.clear();touch.clear();prev=null}
 for(const [label,code] of [['◀','ArrowLeft'],['▶','ArrowRight'],['Brake','ArrowDown'],['Gas','ArrowUp']]){
  const b=button(controls,label,()=>{});b.style.touchAction='none';
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);touch.set(e.pointerId,code)};
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>touch.delete(e.pointerId);
 }
 let active=false,paused=false,lastMenu=false;
 const origin=ctx.origin||'map';
 function leave(){
  cancelAnimationFrame(frame);reset();
  if(active)window.MMCMenu.setScene(origin);
  active=paused=false;
 }
 function toggle(){
  reset();paused=!paused;start.textContent=paused?'Resume':'Pause';
 }
 function keyEvent(e){
  if(!active)return;
  if(e.code==='Escape'){
   e.preventDefault();e.stopImmediatePropagation();
   if(e.type==='keydown'&&!e.repeat)toggle();
   return;
  }
  if(drivingKey(e.code).startsWith('Arrow')){
   e.stopImmediatePropagation();e.preventDefault();
   if(!paused)held[e.type==='keyup'?'delete':'add'](e.code);
  }
 }
 function tick(now){
  if(!active||!page.isConnected)return;
  frame=requestAnimationFrame(tick);
  const sample=window.MMCInput?.getState();
  const {gas,brake,steer,menu}=readDriver(held,touch,sample);
  if(menu&&!lastMenu)toggle();
  lastMenu=menu;
  if(paused){
   if(sample?.controller?.buttons?.[1]>.5)ctx.dialog.close();
   return;
  }
  const dt=prev?Math.min(.06,(now-prev)/1000):0;prev=now;
  step(s,dt,gas,brake,steer);
  render(g,s,left,right,ctx);
  if(!s.done)return;
  leave();
  const score=+s.time.toFixed(3),old=parseFloat(localStorage.getItem(bestKey));
  start.textContent='Retry';
  if(s.won&&(!old||score<old))localStorage.setItem(bestKey,score+' s');
  best.textContent=(s.won?'Finished':'Missed target')+' • Best '+(localStorage.getItem(bestKey)||'—');
 }
 function suspend(){if(active&&!paused)toggle()}
 const start=button(controls,'Start',()=>{
  if(active){toggle();return}
  active=true;paused=lastMenu=false;reset();s=create(type,model);
  window.MMCMenu.setScene('race');
  start.textContent='Pause';cv.scrollIntoView({block:'center'});frame=requestAnimationFrame(tick);
 });
 for(const event of ['keydown','keyup'])window.addEventListener(event,keyEvent,true);
 window.addEventListener('blur',suspend);document.addEventListener('visibilitychange',suspend);
 cleanup(()=>{leave();window.removeEventListener('blur',suspend);document.removeEventListener('visibilitychange',suspend);for(const event of ['keydown','keyup'])window.removeEventListener(event,keyEvent,true)});
 render(g,s,left,right,ctx);
}
