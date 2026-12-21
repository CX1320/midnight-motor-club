import {STARTER_SPECS} from '../graphics-overhaul/physics/starter-specs-v1.16.3.mjs';
const limit=(v,a,b)=>Math.max(a,Math.min(b,v)),tau=Math.PI*2;
const curve=d=>.009*Math.sin(d/81)+.012*Math.sin(d/39)+.012*Math.sin(d/22)*Math.pow(Math.sin(d/93),4);
const grade=d=>-.085+.046*Math.cos(d/65);
export function driver(type,model){
 const spec=STARTER_SPECS[model];
 return {type,pad:type==='Burnout',time:-3,gear:1,rpm:950,v:0,x:0,z:0,d:0,yaw:0,slide:0,turn:0,steer:0,score:0,spin:0,heat:0,smoke:0,marks:[],hits:0,collision:0,drive:spec.drive,power:limit(spec.engine.powerKW/125,.5,2.6)};
}
export function drive(s,dt,gas,brake,steer,hand=0,clutch=0,shift=0){
 if(s.done)return;
 s.time+=dt;
 s.steer+=(steer-s.steer)*Math.min(1,dt*10);
 s.collision=Math.max(0,s.collision-dt);
 if(s.time<0)return;
 if(!s.pad){
  // Heading and lateral velocity are separate so lifting catches a slide.
  const speed=s.v,k=curve(s.d),load=speed*speed*k;
  const drift=limit(Math.abs(s.steer)*gas*speed/65+hand,0,1);
  const response=(s.steer*(.62+drift*.44)-speed*k);
  s.turn+=(response-s.turn)*dt*7;
  s.yaw=limit(s.yaw+(s.turn-s.yaw*(2.5-drift))*dt,-.62,.62);
  s.slide+=dt*((s.steer*speed*.37-load*.46)-(3.7-2.4*drift)*s.slide);
  s.x+=dt*(s.slide+Math.sin(s.yaw)*speed*.42);
  s.v=limit(speed+dt*(gas*Math.min(10,205*s.power/Math.max(13,speed))-brake*13-hand*4-.8-.0012*speed*speed-9.81*grade(s.d)-Math.abs(s.slide)*.3),0,71);
  if(Math.abs(s.x)>5.2){
   s.x=Math.sign(s.x)*5.19;s.slide=-Math.sign(s.x)*2;s.yaw*=.2;
   if(!s.collision){s.v*=.68;s.hits++;s.collision=.55}
  }
  s.d+=dt*s.v*Math.cos(s.yaw);
  s.gear=limit(1+Math.floor(s.v/12),1,6);
  s.rpm=limit(1000+5200*s.v/(s.gear*12),950,7600);
  s.done=s.d>=1600||s.time>=180;s.won=s.d>=1600;
  return;
 }
 if(shift)s.gear=limit(s.gear+Math.sign(shift),-1,5);
 const ratio=[3.1,0,3.5,2.15,1.46,1,.78][s.gear+1];
 const lock=ratio?1-clutch:0;
 const speed=Math.abs(s.v),target=900+gas*6500,road=speed*ratio*103;
 const torque=gas*s.power*ratio*lock;
 const slip=limit(torque*.52+brake*.49+Math.abs(s.steer)*.28-speed*.038-.28,0,1)*gas*lock;
 s.spin+=(slip-s.spin)*Math.min(1,dt*6);
 s.rpm+=dt*8*(limit(target*(1-lock+lock*s.spin)+Math.max(950,road)*lock*(1-s.spin),900,7800)-s.rpm);
 const force=Math.sign(s.gear)*Math.min(9,torque*3)*(1-.65*s.spin)*(s.rpm>7500?.1:1);
 const v=s.v+dt*force;
 s.v=Math.sign(v)*Math.max(0,Math.abs(v)-dt*(brake*12+hand*9+.45+speed*.08+Math.max(0,road-7200)*.04));
 const turn=s.steer*(s.v*.12+s.spin*(s.drive==='FWD'?.52:2.35)*Math.sign(s.gear))*(1+hand*.35);
 s.turn+=dt*5*(limit(turn,-3.6,3.6)-s.turn);
 s.yaw+=dt*s.turn;
 s.slide+=dt*(-s.turn*s.v*.6-(4-s.spin*2.8)*s.slide);
 s.x+=dt*(s.v*Math.sin(s.yaw)+s.slide*Math.cos(s.yaw));
 s.z+=dt*(s.v*Math.cos(s.yaw)-s.slide*Math.sin(s.yaw));
 const r=Math.hypot(s.x,s.z);
 if(r>31){
  s.x*=30.8/r;s.z*=30.8/r;s.v*=-.24;s.slide=0;
  if(!s.collision){s.hits++;s.collision=.75;s.score=Math.max(0,s.score-250)}
 }
 s.heat=limit(s.heat+dt*(s.spin*.096-.037),0,1);
 s.smoke+=(s.spin-s.smoke)*dt*1.8;
 s.score+=dt*s.spin*(s.drive==="FWD"?1.55:1)*(38+Math.abs(s.turn)*46+Math.min(35,speed*4));
 if(s.spin>.18&&(!s.marks.length||Math.hypot(s.x-s.marks.at(-1)[0],s.z-s.marks.at(-1)[1])>.35)){
  s.marks.push([s.x,s.z]);if(s.marks.length>320)s.marks.shift();
 }
 s.done=(!s.practice&&s.time>=45)||s.heat>=1;s.won=s.done&&s.heat<1&&s.score>=2000;
}
function scenery(g,s){
 const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
 const poly=(c,...p)=>{g.fillStyle=c;g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(p[i],p[i+1]);g.fill()};
 const circle=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,tau);g.fill()};
 const label=(x,y,t,n=22,c='#f1f5fa')=>{g.fillStyle=c;g.font='bold '+n+'px system-ui';g.textAlign='center';g.fillText(t,x,y)};
 const grad=(a,b,c,d)=>{const l=g.createLinearGradient(0,a,0,b);l.addColorStop(0,c);l.addColorStop(1,d);return l};
 const horizon=s.pad?213:168;
 box(0,0,1000,540,grad(0,240,'#041025','#d97760'));
 for(let i=0;i<2;i++){
  const offset=s.pad?s.yaw*130:s.d*.23+s.yaw*420;
  for(let x=-10;x<1010;x+=8){
   const a=(x+offset)/87;
   const y=horizon-22+23*i+Math.sin(a*1.8+i)*16+Math.cos(a*3.1)*8+Math.sin(a*7)*4;
   box(x,y,9,200,i?'#14212b':'#374050');
   if(!i&&x%3===0)box(x,y+3,3,2,'#f5bd67');
  }
 }
 box(0,horizon+23,1000,330,grad(200,460,'#232731','#60616a'));
 if(s.pad){
  const sn=Math.sin(s.yaw),cs=Math.cos(s.yaw);
  function point(x,z){
   x-=s.x;z-=s.z;
   const depth=x*sn+z*cs;
   if(depth<1.5)return;
   const k=570/depth;
   return [500+(x*cs-z*sn)*k,213+1.18*k,k];
  }
  for(const m of s.marks){
   const p=point(...m);if(p)box(p[0],p[1],p[2]*.34,Math.max(1,p[2]*.083),'#151823aa');
  }
  for(let i=0;i<120;i++){
   const a=i*tau/120,p=point(33*Math.sin(a),33*Math.cos(a));
   if(!p)continue;
   const [x,y,k]=p;
   if(x< -2*k||x>1000+2*k)continue;
   if(s.practice){
    if(i%12<8){
     box(x-k,y-k*2.8,2*k,2.8*k,'#6d3b31');box(x-k,y-k*3,2*k,.46*k,'#dc392b');
     box(x-k*.6,y-k*1.9,k*1.3,k*1.4,'#ffdc89');
    }
    box(x-k,y-k*.18,2*k,k*.18,'#e1b448');
   }else box(x-k,y-k,2*k,k,i%4<2?'#b82724':'#d4d7dc');
   box(x-k,y-k*.21,2*k,k*.21,'#0005');
   if(i%8===0){
    box(x,y-6*k,.09*k,5*k,'#17222c');box(x-k*.45,y-6*k,k,.36*k,'#fff9df');
    circle(x,y-6*k,k,'#fffbd822');
   }
  }
  for(let i=0;i<32;i++)circle(500+Math.sin(i*9+s.time*.4)*525,300+Math.cos(i*6.7+s.time)*82,68,'rgba(222,232,242,'+s.smoke*.085+')');
 }else{
  // Project the road from its centre line, integrating grade and curvature.
  const strip=[];let x=-s.x,y=-1.15,heading=-s.yaw;
  for(let z=1;z<=160;z++){
   heading+=curve(s.d+z);x+=Math.sin(heading);y+=grade(s.d+z);
   const k=545/z;
   strip.push([500+x*k,168-y*k,k,Math.floor(s.d+z)]);
  }
  for(let i=159;i>0;i--){
   const [x,y,k,d]=strip[i],[u,v,w]=strip[i-1];
   const band=(a,b,c)=>poly(c,x+a*k,y,x+b*k,y,u+b*w,v+1,u+a*w,v+1);
   band(-50,50,'#192928');band(-6.3,6.3,d%10<5?'#42464b':'#404449');
   band(-.07,.07,d%10<6?'#ffd26c':'#45484b');
   for(const j of [-1,1]){
    band(j*5.73,j*5.9,'#e3e1d8');
    const edge=x+j*6.4*k;
    if(d%5===0)poly('#0a1a1b',edge-2*k,y,edge+j*2*k,y-7*k,edge+3*k,y);
    poly('#85919e',edge,y-k*.85,u+j*6.4*w,v-w*.85,u+j*6.4*w,v-w*.45,edge,y-k*.45);
    if(d%8===0){box(edge,y-k,.13*k,k,'#a3a7a9');box(edge,y-k,.14*k,.18*k,'#ff653b')}
    if(d%28===0&&Math.abs(curve(d))>.01&&curve(d)*j<0){
     box(edge-k,y-2.5*k,k*2,k*1.25,'#ffbb30');label(edge,y-1.62*k,j>0?'❮':'❯',k,'#121820');
    }
   }
  }
 }
 if(s.collision>.4)box(0,0,1000,540,'#ff291433');
 // Windscreen frame, textured dash and driver instruments.
 poly('#090f16',0,0,61,0,170,361,0,440);
 poly('#090f16',1000,0,939,0,830,361,1000,440);
 poly(grad(317,480,'#414b54','#0a0d12'),0,370,200,336,800,336,1000,370,1000,540,0,540);
 poly('#10141c',0,399,1000,399,1000,540,0,540);
 box(385,19,230,54,'#080b11');box(391,25,218,42,grad(25,67,'#586170','#181d26'));
 if(s.pad)box(391,25,218,42,'rgba(235,239,244,'+s.smoke*.85+')');
 for(const x of [420,580]){
  circle(x,432,80,'#69747c');circle(x,432,77,'#0c1017');
  const a=x===420?s.rpm/8000:Math.abs(s.v)*3.6/270;
  for(let i=0;i<=20;i++){
   const t=2.5+i*.22;
   circle(x+65*Math.cos(t),432+65*Math.sin(t),i%5?1.6:3,i>16?'#ff4536':'#fff');
  }
  const theta=2.5+4.4*a;
  poly('#ff4836',x-4,436,x+61*Math.cos(theta),432+61*Math.sin(theta),x+4,428);
  label(x,452,x===420?Math.round(s.rpm):Math.round(Math.abs(s.v)*3.6),24);
  label(x,472,x===420?'RPM':'KM/H',13,'#b3c4d3');
 }
 label(500,429,['R','N',1,2,3,4,5,6][s.gear+1],31,'#ffca6c');
 g.save();g.translate(500,601);g.rotate(s.steer*1.8);
 g.strokeStyle='#07090c';g.lineWidth=30;g.beginPath();g.arc(0,0,252,0,tau);g.stroke();
 box(-9,-267,18,30,'#df3926');g.restore();
 box(0,0,300,54,'#06111cdb');box(700,0,300,54,'#06111cdb');
 label(150,35,(s.pad?'PAD':'PASS')+'   /   '+Math.max(0,s.time).toFixed(2)+' s',23);
 label(850,35,s.pad?Math.floor(s.score)+' pts   '+Math.floor(s.heat*100)+'% heat':Math.max(0,Math.ceil(1600-s.d))+' m   ↓ '+Math.round(-100*grade(s.d))+'%',22,'#ffd177');
 if(s.time<0)label(500,176,Math.ceil(-s.time),62);
}
export function cockpit(type,ctx){
 const {page,dialog,cleanup,row,model,entry,uid,plate}=ctx;
 const pad=type==='Burnout',key='mmc-cockpit:'+uid+':'+plate+':'+type;
 const hint=row(ctx.practice?'Open practice • No score saved. Cool the tyres before they overheat.':pad?'45 seconds • 2,000 pts • control wheelspin and keep tyre heat below 100%. Shift through N to reverse.':'1.6 km downhill • Carry speed into the bend, tap the handbrake to slide and lift to settle.');
 row('Steer ← → / left stick • Gas ↑ / RT • Brake ↓ / LT • Handbrake Space / B'+(pad?' • Clutch C / X • Shift Q E / LB RB':''));
 const best=row(ctx.practice?'Macca’s • Practice only':entry?(entry.ghost?'Rival #'+entry.ghost.driver:'Set the first monthly time'):'Best • '+(localStorage.getItem(key)||'—'));
 const stage=document.createElement('div');page.append(stage);stage.className='drive-stage';
 const cv=document.createElement('canvas');cv.width=1000;cv.height=540;stage.append(cv);
 const g=cv.getContext('2d'),controls=document.createElement('section');stage.append(controls);
 const held=new Set(),touch=new Map();
 let s=driver(type,model),frame,prev,acc,prior,inputs,ghost,active=false,paused=false,audio,osc,gain;
 function button(label,fn){
  const b=document.createElement('button');b.textContent=label;controls.append(b);b.onclick=fn;return b;
 }
 const actions=[['◀','ArrowLeft'],['▶','ArrowRight'],['Hand','Space'],...(pad?[['−','KeyQ'],['+','KeyE'],['Clutch','KeyC']]:[]),['Brake','ArrowDown'],['Gas','ArrowUp']];
 for(const [label,code] of actions){
  const b=button(label,null);b.style.touchAction='none';
  b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);touch.set(e.pointerId,code)};
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=e=>touch.delete(e.pointerId);
 }
 function reset(){held.clear();touch.clear();prev=null;prior=0}
 function silence(){if(gain)gain.gain.value=0}
 function leave(){
  cancelAnimationFrame(frame);reset();silence();
  if(active){active=false;stage.classList.remove('driving');dialog.classList.remove('driving-view');window.MMCMenu.setScene(ctx.origin||'map')}
 }
 function pause(){
  if(!active||paused)return;
  reset();silence();paused=true;start.textContent='Resume';start.hidden=false;start.focus();
 }
 function keys(e){
  if(!active)return;
  if(e.code==='Escape'&&e.type==='keydown'){e.preventDefault();e.stopImmediatePropagation();leave();dialog.close();return}
  if(e.code==='KeyP'&&e.type==='keydown'&&!e.repeat){if(paused)start.click();else pause();return}
  if(actions.some(a=>a[1]===e.code)){e.preventDefault();e.stopImmediatePropagation();held[e.type==='keyup'?'delete':'add'](e.code)}
 }
 function tick(now){
  if(!active||!page.isConnected)return;
  frame=requestAnimationFrame(tick);
  const p=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.mapping==='standard');
  const value=(k,i)=>held.has(k)||Array.from(touch.values()).includes(k)?1:p?.buttons[i]?.value||0;
  const menu=value('',9);
  if(menu&&!priorMenu){if(paused)start.click();else pause()}
  priorMenu=menu;
  if(paused)return;
  const gas=value('ArrowUp',7),brake=value('ArrowDown',6),hand=value('Space',1),clutch=value('KeyC',2);
  const steer=limit(value('ArrowRight',15)-value('ArrowLeft',14)+(Math.abs(p?.axes[0])>.1?p.axes[0]:0),-1,1);
  const shift=Math.sign(value('KeyE',5)-value('KeyQ',4));
  acc+=prev?Math.min(.1,(now-prev)/1000):0;prev=now;
  const delta=entry?1/30:1/90;
  while(acc>=delta&&!s.done){
   if(entry){
    const code=(gas>.4?1:0)+(brake>.4?2:0)+4*(10+Math.round(steer*10))+(hand>.4?128:0);
    if(entry.ghost&&!ghost.done)replay(ghost,entry.ghost.inputs[inputs.length]);
    replay(s,code);inputs.push(code);
   }else drive(s,delta,gas,brake,steer,hand,clutch,prior===0?shift:0);
   prior=shift;acc-=delta;
  }
  scenery(g,s);
  if(entry?.ghost){
   g.fillStyle='#fff';g.font='bold 21px system-ui';g.fillText('Rival '+Math.round(ghost.d-s.d)+' m',500,54);
  }
  if(audio){
   osc.frequency.setTargetAtTime(s.rpm/30,audio.currentTime,.04);
   gain.gain.setTargetAtTime((.012+.025*gas)*(window.MMCAudioSettings?.getVolume?.()??.5),audio.currentTime,.05);
  }
  if(!s.done)return;
  leave();start.hidden=false;start.textContent='Retry';
  if(ctx.practice){best.textContent='Tyres overheated • Practice complete';return}
  if(entry){start.hidden=true;if(s.won)ctx.submit(inputs);else best.textContent='Time limit reached. Enter again from Online.';return}
  const result=pad?Math.floor(s.score):+s.time.toFixed(3),old=parseFloat(localStorage.getItem(key));
  if(s.won&&(!old||(pad?result>old:result<old)))localStorage.setItem(key,result+(pad?' pts':' s'));
  best.textContent=(s.won?'Finished':s.heat>=1?'Tyres overheated':'Missed target')+' • '+result+(pad?' pts':' s')+' • '+s.hits+' contacts • Best '+(localStorage.getItem(key)||'—');
  if(pad&&s.heat<1){
   const place=1+[3020,2770,2460,2220,1990,1720,1430].filter(points=>points>result).length;
   best.textContent='Competition • '+place+' of 8 • '+result+' pts • '+s.hits+' contacts';
  }
  best.scrollIntoView({block:'center'});
 }
 let priorMenu=0;
 const start=button('Start',()=>{
  if(!page.isConnected)return;
  start.hidden=true;
  if(active){paused=false;reset();return}
  try{
   if(!audio){audio=new AudioContext();osc=audio.createOscillator();gain=audio.createGain();osc.type='triangle';gain.gain.value=0;osc.connect(gain).connect(audio.destination);osc.start()}
   audio.resume();
  }catch{audio=null}
  active=true;paused=false;reset();acc=0;inputs=[];s=driver(type,model);s.practice=ctx.practice;ghost=driver(type,model);
  stage.classList.add('driving');dialog.classList.add('driving-view');window.MMCMenu.setScene('race');
  dialog.scrollTop=0;frame=requestAnimationFrame(tick);
 });
 const quit=button('Exit',()=>{leave();dialog.close()});
 quit.className='drive-quit';
 for(const e of ['keydown','keyup'])window.addEventListener(e,keys,true);
 window.addEventListener('blur',pause);document.addEventListener('visibilitychange',pause);
 cleanup(()=>{leave();audio?.close();window.removeEventListener('blur',pause);document.removeEventListener('visibilitychange',pause);for(const e of ['keydown','keyup'])window.removeEventListener(e,keys,true)});
 scenery(g,s);
}
export function replay(s,v){drive(s,1/30,v&1,(v>>1)&1,(((v&127)>>2)-10)/10,v>>7)}
