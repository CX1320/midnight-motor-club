import {hoodPlane} from './bonnet-planes-v1.16.24.mjs';
import {bonnet} from './bonnet-v1.16.24.mjs';
// Work in each shell's own coordinate space. Cache silhouette measurements
// on the unlit shell so a moving street light never causes a GPU readback.
const edges=new WeakMap();
function edge(shell,x,top=false){
 let values=edges.get(shell);
 if(!values)edges.set(shell,values=new Map());
 x=Math.min(shell.width-1,Math.max(0,Math.round(x)));
 const key=top?~x:x;
 if(!values.has(key)){
  const h=shell.height,d=shell.getContext('2d').getImageData(x,0,1,h).data;
  let y=top?0:h-1;
  while(y>=0&&y<h&&d[4*y+3]<160)y+=top?1:-1;
  values.set(key,y);
 }
 return values.get(key);
}
// A mirror may sit above the bonnet with daylight underneath. Only use
// a substantial continuous body span as support for race hardware.
const ridges=new WeakMap();
function ridge(shell,x,right){
 let cached=ridges.get(shell);
 const width=224,start=right?0:shell.width-width;
 if(!cached){
  const h=shell.height,d=shell.getContext('2d').getImageData(start,0,width,h).data;
  cached=new Uint16Array(width).fill(h);
  for(let u=0;u<width;u++){
   let run=0;
   for(let y=0;y<h;y++){
    run=d[(y*width+u)*4+3]>=180?run+1:0;
    if(run===44){cached[u]=y-43;break}
   }
  }
  ridges.set(shell,cached);
 }
 return 512+(cached[Math.round(x)-start]??shell.height);
}
// Close the original scoop on a modified bonnet using adjacent painted
// metal. The perspective shear follows the Falcon's two factory stripes.
function blankScoop(c,shell,id){
 if(id!=='10'&&id!=='17')return;
 const xy=id==='10',left=xy?600:617,right=xy?742:786;
 c.save();c.beginPath();
 if(xy){c.moveTo(598,203);c.lineTo(614,188);c.lineTo(721,186);c.lineTo(748,223);c.lineTo(667,224)}
 else{c.moveTo(618,221);c.lineTo(646,188);c.lineTo(765,188);c.lineTo(792,221)}
 c.closePath();c.clip();
 for(let y=186;y<225;y++){
  const step=Math.round((225-y)*(xy?1.23:.66));
  c.drawImage(shell,left+step,225+(225-y)*.15,right-left,2,left,y,right-left+6,1);
 }
 c.restore();
}
// Existing factory mouths in the two independent rear atlases.
const tails={
 '01':[[78,395],[386,399]],'04':[[141,365],[429,373]],
 '05':[[77,405,403,400],[698,400,415,400]],'13':[[300,414],[667,405]],
 '15':[[349,383],[695,389]],'17':[[334,399],[679,398]]
};
// Fill baked factory outlets with the adjacent bumper/valance material
// once per paint cache. Replacement tips are rendered separately.
export function blankTips(ctx,id,right){
 const fixed=tails[id]?.[right?1:0];
 if(!fixed)return;
 for(let i=0;i<fixed.length;i+=2){
  const x=fixed[i],y=fixed[i+1],wide=['05','15','17'].includes(id);
  const r=wide?36:23,d=x<380?1:-1;
  ctx.save();ctx.beginPath();ctx.ellipse(x,y,r,wide?18:17,0,0,Math.PI*2);ctx.clip();
  ctx.clearRect(x-r,y-18,r*2,36);
  ctx.drawImage(ctx.canvas,x-r+d*(2*r+1),y-18,r*2,36,x-r,y-18,r*2,36);ctx.restore();
 }
}
function plume(c,s,r,dx,dy){
 const f=s.fx,residual=f?.any&&(f.head||f.valve||f.has('rings','blowby','apex','stem'));
 if((!s.engineRunning&&!residual)||!Number.isFinite(s.time))return;
 const g=s.gauges??{},cold=Math.abs(s.speedMps)<2?Math.max((56-(s.coolantC??95))/32,(16-(g.charge??25))/14):0;
 const fade=s.engineRunning?1:Math.max(0,1-(s.age??0)/3);
 const blue=Math.max(g.blowBy??0,f?.has('rings','blowby','stem','apex')?fade:0);
 const black=Math.max(g.rich??0,f?.valve?.82*fade:0),fire=f?.valve&&s.age<.45?.55:g.flame??0;
 const strength=Math.min(1,Math.max(cold,blue,black,fire,f?.head?fade:0));
 if(strength<.03)return;
 const tint=f?.head?'241,248,255':black>blue&&black>cold?'43,38,36':blue>cold?'122,162,207':'218,228,241';
 for(let i=0;i<6;i++){
  const age=(s.time*1.7+i/6)%1,d=r*age*(residual?12:7);
  const x=dx*d,y=dy*d-age*d*.67,w=r*(.9+age*3);
  const grad=c.createRadialGradient(x,y,0,x,y,w);
  grad.addColorStop(0,'rgba('+(fire>.2&&age<.48?'255,133,32':tint)+','+strength*(1-age)*(fire>.2?.96:.35)+')');
  grad.addColorStop(1,'transparent');c.fillStyle=grad;c.fillRect(x-w,y-w,w*2,w*2);
 }
}
// A physical shaft or overspeed failure can separate a turbine wheel.
// Turbo plumbing remains fitted even when the engine has shut down.
export function turbineState(s,index=0){
 if(!s.appearance?.turbos)return 'none';
 const loose=index===0&&['fault_shaft','fault_overspeed'].includes(s.stressFailure);
 if(s.appearance.exit==='hood')return loose?'ejected':'open';
 return loose?'caught':'guarded';
}
function guard(c,s,r,oval,angle,index){
 const mode=turbineState(s,index);
 if(mode==='none'||mode==='open')return;
 c.save();
 if(mode==='ejected'||mode==='caught'){
  const age=s.turbineAge??0;
  if(mode==='ejected'){
   if(age>1.2){c.restore();return}
   // Ballistic flight, with rearward drift in the moving car frame.
   const drift=Math.min(9,Math.abs(s.speedMps??0)*.16);
   c.translate(-r*age*(s.laneId==='right'?-1:1)*(7+drift),r*age*(36*age-43));
  }
  c.save();c.scale(1,mode==='caught'?oval:.82);c.rotate(Math.min(age,1.2)*19);
  c.fillStyle='#343945';c.beginPath();c.arc(0,0,r*.76,0,Math.PI*2);c.fill();
  c.strokeStyle='#e4b487';c.lineWidth=r*.095;
  for(let i=0;i<9;i++){
   c.rotate(2*Math.PI/9);c.beginPath();c.moveTo(r*.14,0);c.quadraticCurveTo(r*.39,r*.17,r*.63,r*.32);c.stroke();
  }
  c.restore();
 }
 if(mode!=='ejected'){
  c.scale(1,oval);c.rotate(-angle);c.lineCap='round';
  for(const side of [-1,1]){
   const d=.61*r;c.beginPath();c.moveTo(-d,side*d);c.lineTo(d,-side*d);
   c.lineWidth=r*.25;c.strokeStyle='#424855';c.stroke();
   c.lineWidth=r*.14;c.strokeStyle='#e3e7ed';c.stroke();
  }
 }
 c.restore();
}
function pipe(c,s,x,y,r,angle,len,oval,flow,index=0){
 c.save();c.translate(x,y);c.rotate(angle);
 {
  const metal=c.createLinearGradient(-r,0,r,0);
  ['#141923','#667382','#fdfbf4','#98a5b1','#444857','#161921','#b8c5cf'].forEach((v,i)=>metal.addColorStop(i/6,v));
  c.fillStyle=metal;c.fillRect(-r,0,2*r,len);
  const ellipse=(scale,colour)=>{
   c.fillStyle=colour;c.beginPath();c.ellipse(0,0,r*scale,oval*r*scale,0,0,Math.PI*2);c.fill();
  };
  ellipse(1.12,'#11151c');ellipse(1.02,metal);ellipse(.82,'#07080c');
  if(s.engineRunning&&(s.gauges?.flame>.2||s.pulse>.15))ellipse(.66,'#ffc864');
  guard(c,s,r,oval,angle,index);
 }
 plume(c,s,r,flow,-.7);exhaustFire(c,s,r,angle,index);c.restore();
}
export function outlets(c,shell,s,rear,front,tag,ox,hidden=false){
 const {exit='standard',banks=1,ports=4}=s.appearance??{};
 const race=ox!==undefined,lot=!race&&!!tag,sign=ox?-1:1;
 const [a,b,u,v]=rear,[x,y,w,h]=front;
 const bottom=t=>edge(shell,t-(ox??0))+(race?512:0);
 const induction=s.appearance?.induction||s.supercharger||s.turbo;
 const view=race?'race':lot?'lot':'side';
 const plane=(induction||exit==='hood')&&(!race||hidden)?hoodPlane(s.modelId??s.id,view,!!ox,t=>race?ridge(shell,t-ox,!!ox):edge(shell,t,true)):null;
 const showKit=induction&&!s.appearance?.hideInduction;
 if(showKit&&lot)blankScoop(c,shell,s.modelId??s.id);
 if(showKit&&plane)bonnet(c,s,plane,view);
 if(race&&hidden!==(exit==='hood'||exit==='bumper'))return;
 if(exit==='standard'){
  if(lot)return;
  if(!race){
   let t=a-2.9*u;
   while(t<a-1.15*u&&bottom(t)<b-.55*v)t+=2;
   const z=bottom(t);
   pipe(c,s,t-4,z-1,v*.105,-1.75,.65*v,.44,0);
   return;
  }
  const fixed=tails[s.modelId]?.[ox?1:0];
  for(let i=0;i<banks;i++){
   const centre=tag[0],offset=tag[2]*1.04;
   const t=fixed&&i===0?ox+fixed[0]:fixed&&fixed.length===4?ox+fixed[2]:
    centre+(fixed?Math.sign(centre-ox-fixed[0]):i?1:-1)*offset;
   const level=bottom(t);
   pipe(c,s,t,level+2,v*.154,Math.PI,v*.15,.80,-sign*.4,i);
  }
  return;
 }
 if(exit==='hood'){
  for(let i=0;i<banks;i++){
   const lateral=banks===1?-.19:i===0?-.308:.308;
   // Perspective overlap in profile. The second pipe is on the far bank.
   const [t,level]=plane.at((induction?.775:.625)-(view==='side'?i*.053:0),lateral);
   const radius=plane.unit*.145;
   c.save();
   if(!race){
    c.fillStyle='#171920';c.beginPath();c.ellipse(t,level,radius*1.28,radius*.44,0,0,Math.PI*2);c.fill();
   }
   pipe(c,s,t,level-radius*2.03,radius,0,radius*2.04,.36,0,i);
   c.restore();
  }
 }else if(exit==='bumper'){
  if(race&&ox&&banks===1)return;
  if(lot&&banks===2)pipe(c,s,Math.min(962,tag[0]+tag[2]*.93),tag[1]-6,h*.16,1.4,0,.82,0,1);
  const t=race?x+sign*w*1.32:lot?tag[0]-tag[2]*1.42:x+w*1.48;
  pipe(c,s,t,lot?tag[1]:Math.min(y-h*.26,bottom(t)-.21*h),h*.207,sign*1.4,race?w:0,.84,0);
 }else{
  if(race&&ox&&banks===1)return; // Single side systems exit on the vehicle right.
  const lo=a+sign*1.34*u,hi=x-sign*1.38*w;
  const n=exit==='zoomies'&&!s.appearance?.turbos?ports/banks:1;
  const horn=exit==='horns',radius=horn?v*.19:exit==='front'?h*.18:Math.min(h*.108,Math.abs(hi-lo)/(n*2.8));
  for(let i=0;i<n;i++){
   const t=horn?lo+sign*radius*1.85:hi-sign*radius*(1.65+i*2.58);
   const floor=bottom(t),rise=horn?2.65:exit==='front'?.42:1.95;
   pipe(c,s,t,floor-radius*rise,radius,sign*(horn?.42:exit==='front'?-.24:-.38),radius*(rise+.36),horn?.55:.78,sign*.56,race&&ox?1:0);
  }
 }
}

// One throttle history per car pose, using simulation time so pauses,
// repeated repaints and replaying a new run cannot retrigger a lift.
const pulses=new WeakMap();
export function exhaustPulse(pose,s,time){
 let last=pulses.get(pose);
 if(!s.engineRunning||!Number.isFinite(time)){pulses.delete(pose);return 0}
 if(!last||last.plate!==s.plate||time<last.time||time-last.time>.45)
  last={plate:s.plate,armed:-Infinity,lift:-Infinity,cut:-Infinity};
 last.time=time;pulses.set(pose,last);
 const t=s.throttle??0,rpm=s.rpm??0;
 const threshold=Math.min(3200,Math.max(2000,(s.cutRpm??6200)*.44));
 if(t>.6&&rpm>threshold)last.armed=time;
 if(t<.16&&time-last.armed<.28&&rpm>threshold*.73){
  last.lift=time;last.armed=-Infinity;
 }
 // The launch controller releases the cut 90 rpm below its set point.
 if(t>.28&&s.launchLimit&&rpm>=s.launchLimit-90)last.cut=time;
 const onCut=s.launchLimit&&t>.28&&time-last.cut<.071;
 const burst=onCut?Math.max(0,Math.sin(time*46+.8))**.5:0;
 const a=time-last.lift;
 const lift=t<.28&&a<.23?Math.max(0,1-a/.23)*(.74+.26*Math.cos(a*49)):0;
 return Math.max(burst,lift)*(s.appearance?.exit==='standard'?.63:1);
}
function exhaustFire(c,s,r,angle,index){
 const amount=s.engineRunning?s.pulse:0;
 if(!(amount>.035))return;
 const phase=s.time*94+index*2.3,exit=s.appearance?.exit;
 const side=s.laneId==='right'?-1:1;
 const dir=exit==='hood'?.09:exit==='standard'?side*.76:exit==='bumper'?side*1.28:side*.98;
 const len=r*(3.6+5*amount+.91*Math.sin(phase)),width=r*(.53+.56*amount);
 c.save();c.rotate(dir-angle);c.globalCompositeOperation='lighter';
 const halo=c.createRadialGradient(0,-r,0,0,-r,r*4.6);
 halo.addColorStop(0,'rgba(255,119,18,'+amount*.75+')');halo.addColorStop(1,'rgba(240,53,9,0)');
 c.fillStyle=halo;c.fillRect(-r*5,-r*6,r*10,r*10);
 for(let i=0;i<3;i++){
  const h=len*[1,.76,.45][i],w=width*(1-i*.23),tip=Math.sin(phase+1.2*i)*w*.85;
  const g=c.createLinearGradient(0,0,0,-h);
  g.addColorStop(0,['#3664ff','#99caff','#fffdf2'][i]);g.addColorStop(.31,['#ff5b09','#ffbe31','#fff5b4'][i]);g.addColorStop(1,'rgba(255,72,8,0)');
  c.fillStyle=g;c.beginPath();c.moveTo(-w*.58,0);
  c.bezierCurveTo(-w,-h*.38,-w*1.5,-h*.49,tip,-h);
  c.bezierCurveTo(tip+w*.48,-h*.6,w*1.9,-h*.4,w*.58,0);c.closePath();c.fill();
 }
 c.restore();
}
