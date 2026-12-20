// One event clock per race pose. Left/right poses are distinct per car.
// All motion uses race time, including after the engine cuts out.
const clocks=new WeakMap();
export function faults(state){
 const damage=state.damage??state.appearance?.damage??{};
 const broken=new Set(damage.events??[]);
 if(state.stressFailure)broken.add(state.stressFailure.replace(/^fault_/,''));
 if(damage.flat?.length)broken.add('burst');
 if(state.canopies?.some(c=>c.phase==='failed'))broken.add('tear');
 const has=(...keys)=>keys.some(k=>broken.has(k));
 return {...damage,any:broken.size>0,has,guards:damage.guards??{},corner:damage.corner??'rearRight',
  rod:has('rods','rodExit'),head:has('headGasket','lift','bridge','gasLeak','waterSeal'),
  block:has('block','fracture'),valve:has('contact','valves','retainers','valve-springs','float'),
  blowerLost:(damage.blower||state.supercharger)&&has('induction','rotors','pulley','boostBearing'),
  intake:has('backfire','plenum'),fire:has('fireEngine','fireFuel','fireOil'),
  shaft:damage.shaft!==false&&has('uni','centre','tailshaft'),
  box:has('gearbox','planetary','teeth','manualInput','manualOutput'),
  converter:has('balloon','stator','lockup')||damage.auto&&has('coupler'),
  clutch:has('plate','flywheel','release')||!damage.auto&&has('coupler'),
  diff:has('diff','pinion','spool','lsd'),mount:has('engineMount','boxMount'),
  twist:has('chassis','rails','welds','distort','towers'),bars:has('wheelie','bars'),
  tear:has('tear','anchor','chute0','chute1'),detach:has('anchor'),
  drop:has('breakSpring','joint','links','front-springs','rear-springs','springSet','bush'),
  tyre:has('tyres','burst','bead','sidewall','puncture'),lost:has('stud'),
  axle:has('axle','splines','cv'),wobble:has('nut','bearing','rim','wheelBalance'),
  brake:has('front-brake','rear-brake','brake-pads','rotor','split','caliper','drag','warp','vapour','brakeFluid','brakeLine','master'),
  coolant:has('hose','boil','core','radiator','engine-cooling','coolLeak','cap')};
}
export function damageState(raw,pose){
 const f=faults(raw),time=raw.time??0;
 let clock=clocks.get(pose);
 if(!clock||clock.plate!==raw.plate||time<clock.last||!f.any)clock={plate:raw.plate,start:time};
 clock.last=time;clocks.set(pose,clock);
 const age=time-clock.start;
 const shake=(f.valve||f.mount||f.rod)?Math.sin(time*75)*(f.mount?6:3)*Math.max(0,1-age/1.6):0;
 return {...raw,fx:f,age,shake:(raw.shake??0)+shake};
}
export function cornerEffect(f,key){
 if(!f?.any)return false;
 if(f.flat?.length&&f.flat.includes(key))return true;
 if(f.has('front-springs','front-brake'))return key==='frontRight';
 if(f.has('rear-springs','rear-brake'))return key==='rearRight';
 return key===f.corner;
}
export function sag(f,axle){
 if(!f?.any)return 0;
 if(f.twist)return axle==='front'?-.115:.15;
 if(!cornerEffect(f,axle+'Right')&&!cornerEffect(f,axle+'Left'))return 0;
 return f.lost?.65:f.drop?.42:f.tyre?.29:f.axle?.14:0;
}
function line(c,x,y,u,v,w,colour){
 c.strokeStyle=colour;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
}
function oval(c,x,y,w,h,colour){
 c.fillStyle=colour;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
}
function haze(c,x,y,r,col,a){
 if(a<=0||r<=0)return;
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,'rgba('+col+','+Math.min(1,a)+')');g.addColorStop(1,'rgba('+col+',0)');
 c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
const seed=i=>Math.sin(217*i+16)*.5+.5;
function cloud(c,x,y,r,t,col,power=1,wind=0){
 for(let i=0;i<16;i++){
  const q=(i/16+t*.88)%1;
  haze(c,x+r*q*((seed(i)-.5)*1.55+wind),y-r*q*1.84,r*(.17+.54*q),col,power*.47*(1-q));
 }
}
function debris(c,x,y,r,age,kind,dir){
 if(age>1.2)return;
 for(let i=1;i<=22;i++){
  const t=age-.012*i;
  if(t<0)continue;
  const spark=kind==='spark',size=(.015+.049*seed(i))*r;
  const dx=dir*r*(seed(i+3)*3-.5),dy=-r*(.45+seed(i+7)*(spark?1.6:3));
  const px=x+t*dx,py=y+dy*t+3.6*r*t*t;
  if(py>y+.1*r)continue;
  if(spark)line(c,px,py,px-dx*.07,py-(dy+7.2*r*t)*.07,1.7,i%2?'#ffac38':'#fff6ae');
  else{
   c.save();c.translate(px,py);c.rotate(i+8*t*(i%4+1));
   c.fillStyle=kind==='rubber'?'#111317':i%2?'#51545a':'#c6c8c2';
   c.fillRect(-size*1.6,-size*.5,size*3.2,size);c.restore();
  }
 }
}
function flame(c,x,y,r,t){
 c.save();c.globalCompositeOperation='lighter';
 haze(c,x,y,r*1.23,'253,62,5',.57);
 for(let i=0;i<14;i++){
  const q=(t*2.6+i/14)%1,px=x+r*(seed(i)-.5)*.83;
  haze(c,px+r*q*.33*Math.sin(i+t*7),y-r*q*1.45,r*(.46-.3*q),'255,83,7',.92*(1-q));
  haze(c,px,y-r*q*.74,r*.21,'255,201,77',.87*(1-q));
 }
 c.restore();
}
export function hub(c,x,y,rx,ry,hot=false){
 oval(c,x,y,rx*.5,ry*.5,hot?'#ff6016':'#333845');
 oval(c,x,y,rx*.36,ry*.36,hot?'#ffab36':'#777e88');
 oval(c,x,y,rx*.18,ry*.18,'#191c22');
 for(let i=0;i<5;i++)oval(c,x+rx*.26*Math.cos(i*1.257),y+ry*.26*Math.sin(i*1.257),rx*.04,ry*.04,'#161920');
}
export function wheelHeat(c,s,key,rx,ry){
 const f=s.fx;
 if(!f)return;
 const temperature=f.discs?.[key]??0;
 const failed=f.brake&&cornerEffect(f,key);
 if(temperature<475&&!failed)return;
 const hot=Math.min(1,Math.max(failed?.79:0,(temperature-475)/240));
 c.save();c.globalAlpha=hot*.66;c.globalCompositeOperation='lighter';
 oval(c,0,0,rx*.47,ry*.47,'#d83306');c.lineWidth=3;c.strokeStyle='#ff9a3a';c.stroke();
 c.restore();
 if(failed)cloud(c,0,-ry*.4,ry*.93,s.time,'186,190,196',.78);
}
function streak(c,x,y,r,time,colour,dir){
 for(let i=0;i<26;i++){
  const a=(i/26+time*.74)%1;
  const px=x+r*(dir*a*.96+(seed(i)-.5)*.52),py=y+r*(a*1.6+seed(i+1)*.13);
  oval(c,px,py,r*(.06+a*.14),r*(.02+.023*a),colour);
 }
}
function blower(c,x,y,r,t,held,dir){
 const a=held?Math.min(.36,t):t;
 if(!held&&t>1.22)return;
 const px=x+dir*r*a*(held?.36:1.95),py=y-r*a*(held?2:5.3)+4.6*r*a*a;
 if(held)for(const k of [-1,1])line(c,x+k*r*.4,y+r*.24,px+k*r*.27,py,r*.045,'#191e27');
 c.save();c.translate(px,py);c.rotate(dir*a*(held?.42:7));
 const grad=c.createLinearGradient(0,-r*.22,0,r*.22);
 ['#26303a','#dae4ea','#9098a2','#141a20'].forEach((v,i)=>grad.addColorStop(i/3,v));
 c.fillStyle=grad;c.fillRect(-r*.42,-r*.19,r*.84,r*.38);
 for(let i=-3;i<=3;i++)line(c,i*r*.105,-r*.17,i*r*.105,r*.17,2,'#495764');
 oval(c,r*.42,0,r*.1,r*.17,'#17191f');c.restore();
 if(t<.85){
  c.beginPath();c.ellipse(x+dir*r*t,y-r*t*(3-3.6*t),r*.32,r*.11,t*9,0,Math.PI*2);
  c.strokeStyle='#15171c';c.lineWidth=r*.048;c.stroke();
 }
}
export function raceDamage(c,s,rear,front,other,sign){
 const f=s.fx;if(!f?.any)return;
 const [x,y,,r]=rear,[u,v,,h]=front,t=s.time??0,a=s.age??0,g=f.guards;
 const bx=u-sign*h*.44,by=v-h*2.05,mid=x-sign*r*1.66,ground=y+r;
 const speed=Math.abs(s.speedMps??0),wind=-sign*Math.min(1.4,speed/28);
 const active=speed>1||a<1.1;
 c.save();
 if(f.shaft){
  const end=ground-(g.loop?.43:.02)*r;
  line(c,mid+r*.56*sign,y,mid,end,r*.115,'#191d26');
  line(c,mid+r*.56*sign,y,mid,end,r*.055,'#88909a');
  if(g.loop)line(c,mid-.13*r,end,mid+.13*r,end,5,'#51585e');
  else if(active)debris(c,mid,ground,r,t%.53,'spark',-sign);
 }
 if(f.bars){
  line(c,mid,y+r*.34,mid-sign*r*1.35,ground,7,'#666e78');
  if(active)debris(c,mid-sign*r*1.35,ground,r,t%.6,'spark',-sign);
 }
 if(f.diff||f.box||f.converter||f.clutch){
  const dx=f.diff?mid:mid+sign*r*.56;
  if(f.box||f.converter||f.diff)streak(c,dx,ground-r*.25,r,t,f.converter||f.auto?'#7b1d18af':'#151216bf',-sign);
  if(!g.scatter||f.diff)debris(c,dx,ground,r,a,'metal',-sign);
  cloud(c,dx,y+r*.4,r,t,'141,142,151',a<2?.95:.3,wind);
 }
 if(f.rod||f.block||f.has('pan')){
  if(!g.diaper){streak(c,u, v+h*.45,h,t,'#201917cc',-sign);debris(c,u,v+h,h,a,'metal',-sign)}
  cloud(c,bx,by,h*1.47,t,'88,86,87',.91,wind);
 }
 if(f.coolant||f.block){
  for(let i=0;i<8;i++){
   const q=(t*2+i/8)%1;
   line(c,bx+q*h*sign,by-h*q*1.7,bx+(q+.15)*h*sign,by-h*(q+.15)*1.7,2,'#b6e3c997');
  }
  cloud(c,bx,by,h*1.95,t,'222,235,244',1.16,wind);
 }
 if(f.valve)cloud(c,bx,by,h,t,'104,104,115',.6+.36*Math.sin(t*29),wind);
 if(f.intake||f.mount||f.blowerLost){
  const rise=f.intake?Math.min(1,a*7)*Math.max(.35,1-a*.75):.09*Math.sin(t*56);
  line(c,bx-h*.45*sign,by,bx+sign*h*.95,by-h*rise,6,'#18191c');
  line(c,bx-h*.45*sign,by-3,bx+sign*h*.95,by-h*rise-3,3,'#a8adb4');
  if(f.intake&&a<.69)flame(c,bx,by,h*1.9*Math.sin(.1+a*4.25),t);
  if(f.blowerLost)blower(c,bx,by,h,a,g.straps,sign);
 }
 if(f.fire){
  const power=g.suppression?Math.max(0,1-a*1.25):1;
  cloud(c,bx,by-h*.65,h*2,t,'47,44,42',power,wind);
  if(power)flame(c,bx,by,h*power,t);
  if(g.suppression&&a<3)cloud(c,bx,by,h*1.75,t,'238,244,248',Math.min(1,3-a),wind);
 }
 if(f.tyre||f.lost||f.axle){
  const near=f.corner.endsWith(sign===1?'Right':'Left');
  const [xx,yy,,rr]=f.corner.startsWith('front')?front:near?rear:other;
  if(f.tyre)debris(c,xx,yy+rr,rr,a,'rubber',near?sign:-sign);
  if(active)debris(c,xx,yy+rr,rr,t%.56,'spark',-sign);
 }
 c.restore();
}
// Permanent service cues are drawn from saved zero health, never timers.
export function parkedMarks(c,f,back,nose,lot=false){
 if(!f?.any)return;
 const [x,y,,r]=nose,[u,v,,h]=back;
 c.save();
 const hood=x+(lot?1.15:.25)*r,top=y-(lot?1.62:1.88)*r;
 if(f.intake||f.mount||f.fire||f.blowerLost||f.valve||f.head||f.rod||f.block||f.coolant||f.has('rings','hose')){
  const burn=f.fire||f.intake||f.blowerLost;
  haze(c,hood,top+r*.37,r*.79,burn?'27,20,17':'38,39,43',burn?.94:.46);
  if(f.intake||f.blowerLost||f.mount){
   line(c,hood-r*.63,top,hood+r*.92,top-r*.15,r*.08,'#171d26');
   line(c,hood-r*.63,top-2,hood+r*.92,top-r*.15-2,2,'#a7a9ac');
  }
 }
 if(f.twist){
  line(c,u+h*1.45,v-h*.4,u+h*2.05,v-h*.56,2,'#342d27');
  line(c,u+h*2.05,v-h*.56,u+h*2.46,v-h*.15,2,'#4c4138');
 }
 if(f.bars||f.tear)line(c,u-h*1.24,v,u-h*2.31,v+h*.87,4,'#575c62');
 if(f.shaft&&!f.guards.loop)line(c,(x+u)*.5,(y+v)*.5,(x+u)*.5-r*.59,y+r*.92,6,'#4f5358');
 if(f.box||f.converter||f.diff||f.clutch||f.coolant||f.block||(f.rod&&!f.guards.diaper)){
  const px=f.diff?u+h:f.box||f.converter||f.clutch?(x+u)/2:x-r;
  oval(c,px,y+r,r*.8,r*.095,f.coolant?'#48866ad4':f.converter?'#772a23cb':'#17151bc9');
 }
 c.restore();
}
