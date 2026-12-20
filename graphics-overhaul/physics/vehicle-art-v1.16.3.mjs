import {dress,roadReflection} from './glass-v1.16.3.mjs';
export {finishes,saveFinish,savedFinish,savedTint} from './factory-paint-v1.16.3.mjs';
// The source art contains body shells only. All mounts are measured in
// 1536 × 1024 atlas space. The two rear poses use independent
// perspectives, so asymmetric details and lettering never have to flip.
export {visibleBuild} from './visible-build-v1.16.3.mjs';
import {stockFit,trimAt} from './factory-stance-v1.16.3.mjs';
import {stance,tyreMotion} from './visible-build-v1.16.3.mjs';
import {dragWheel,roadLettering} from './drag-wheel-v1.16.2.mjs';
import {drawStockWheel} from './interceptor-v1.16.1.mjs';
import {mounts,parking,rearScale as R} from './vehicle-mounts-v1.16.2.mjs';
const sheets=new Map(),loading=new Map();
let garageLight,lotLight;
export async function loadReflections(load){
 [garageLight,lotLight]=await Promise.all([
  load(new URL('../assets/locations/mum-and-dads-garage/panorama-v1.10.7.webp',import.meta.url).href),
  load(new URL('../assets/locations/maccas/parking-v1.15.1.webp',import.meta.url).href)
 ]);
}
const canvas=(w,h)=>{const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv};
export async function loadBodies(roster,load){
 await Promise.all(roster.map(async ({id})=>{
  if(!loading.has(id)){
   const url=new URL('../assets/'+(id==='17'?'cars-v1.16.2/':'cars-v1.15.1/')+id+'.webp',import.meta.url).href;
   loading.set(id,load(url).then(im=>{
    if(im.width!==1536||im.height!==1024||!mounts[id])throw Error('Invalid body atlas '+id);
    if(id==='01'||id==='03'){
     // Remove the translucent studio backdrop around the silver panels.
     const cut=canvas(1536,1024),ctx=cut.getContext('2d');ctx.drawImage(im,0,0);
     const data=ctx.getImageData(0,0,1536,1024);
     for(let i=3;i<data.data.length;i+=4)data.data[i]=(data.data[i]-235)*14;
     ctx.putImageData(data,0,0);im=cut;
    }
    sheets.set(id,im);
   }).catch(e=>{loading.delete(id);throw e}));
  }
  await loading.get(id);
 }));
}
function shell(ctx,id,index){
 const x=index%2*768,y=index>=2?512:0;
 ctx.drawImage(sheets.get(id),x,y,768,512,x,y,768,512);
}
// Protect the fender lip, sill and bumper when the tyre is wider than
// the opening. The shell's black arch interiors are the only areas
// where a tyre may overlap opaque body pixels. Cache just the two lips.
function fenders(source,wheels,ox=0,oy=0){
 return wheels.map(([x,y,rx,ry])=>{
  const left=Math.floor(x-rx-ry*1.45),top=Math.floor(y-ry*1.35-2);
  const lip=canvas(Math.ceil(2*(rx+ry*1.45)),Math.ceil(2.35*ry+6));
  const ctx=lip.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(source,ox-left,oy-top);
  const frame=ctx.getImageData(0,0,lip.width,lip.height),d=frame.data;
  for(let i=0;i<d.length;i+=4){
   const value=Math.max(d[i],d[i+1],d[i+2]);
   // Feather the overlap at the mask boundary. Semi-transparent paint
   // must not leave the rectangular edge of the cached patch on the car.
   const px=(i/4)%lip.width,py=Math.floor(i/4/lip.width);
   const fade=Math.min(px,py,lip.width-1-px,lip.height-1-py)/Math.max(4,ry*.23);
   d[i+3]*=Math.max(0,Math.min(1,fade,(value-12)/24));
  }
  ctx.putImageData(frame,0,0);
  return {lip,left,top};
 });
}
function cover(ctx,lips){for(const {lip,left,top} of lips)ctx.drawImage(lip,left,top)}
function shade(ctx,x,y,w,h,alpha){
 ctx.save();ctx.translate(x,y);ctx.scale(w,h);
 const grad=ctx.createRadialGradient(0,0,0,0,0,1);
 grad.addColorStop(0,'rgba(0,3,9,'+alpha+')');grad.addColorStop(1,'rgba(0,3,9,0)');
 ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function plate(ctx,text,p){
 if(!text||!p)return;
 const [x,y,w,h,tilt=0]=p;
 ctx.save();ctx.translate(x,y);ctx.rotate(tilt);
 ctx.fillStyle='#10151b';ctx.fillRect(-w/2,-h/2,w,h);
 ctx.fillStyle='#f7f6eb';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='bold '+h*.75+'px Arial';ctx.fillText(text,0,h*.05,w*.94);
 ctx.restore();
}
function goldAlloy(ctx,x,y,w,h,angle){
 ctx.save();ctx.translate(x,y);ctx.scale(w/100,h/100);
 const disk=(r,fill)=>{ctx.fillStyle=fill;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill()};
 const metal=ctx.createLinearGradient(-30,-98,30,95);
 for(const [t,c] of [[0,'#91601d'],[.14,'#ffe5a0'],[.37,'#b18741'],[.59,'#e9c580'],[.89,'#815217'],[1,'#ddb463']])metal.addColorStop(t,c);
 disk(102,'#18171b');disk(99,metal);disk(92,'#624019');disk(87,'#141316');disk(74,'#505055');disk(58,'#26252a');
 ctx.fillStyle='#c78328';ctx.fillRect(-71,-28,19,56);
 ctx.rotate(angle);
 for(let i=0;i<10;i++){
  ctx.rotate(Math.PI/5);ctx.beginPath();ctx.moveTo(-11,16);ctx.lineTo(-7,94);ctx.lineTo(8,94);ctx.lineTo(11,16);
  ctx.fillStyle=metal;ctx.strokeStyle='#603a14';ctx.lineWidth=3;ctx.stroke();ctx.fill();
  ctx.strokeStyle='#ffe6a288';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-6,21);ctx.lineTo(-4,91);ctx.stroke();
 }
 disk(27,metal);disk(11,'#1d2530');
 for(let i=0;i<5;i++){ctx.rotate(Math.PI*.4);ctx.save();ctx.translate(0,18);disk(5,'#372a1e');disk(3,'#c7bdab');ctx.restore()}
 ctx.restore();
}
// Each wheel has its own projected tread depth and face ellipse. Draw the
// barrel behind the face so alternate rims can replace the stock renderer.
function wheel(ctx,[x,y,rx,ry],depth,key,state={},sign=1,face=true){
 const axle=key.startsWith('front')?'front':'rear';
 const gear=state.appearance?.[axle],fit=stockFit(state.modelId??state.id);
 const motion=tyreMotion(state,key),ground=y+ry;
 depth*=gear?motion.depth:fit.width/205;
 ry*=gear?.scale??1;rx*=gear?.scale??1;
 y=ground-ry*(1+motion.growth-motion.compression);
 const angle=(state.wheelRotation?.[key]??0)*sign;
 const pattern=gear?.treadPattern??state.wheelContacts?.[key]?.treadPattern??'street';
 const inset=depth*sign;
 ctx.save();ctx.beginPath();ctx.rect(x-rx*2-depth,y-ry*1.2,rx*4+depth*2,ground-y+ry*1.2);ctx.clip();
 ctx.save();ctx.translate(x,y);ctx.scale(1,1+motion.growth);
 ctx.beginPath();ctx.moveTo(-inset,-ry);
 ctx.ellipse(0,0,rx,ry,0,-Math.PI/2,Math.PI/2,sign<0);
 ctx.lineTo(-inset,ry);ctx.ellipse(-inset,0,rx,ry,0,Math.PI/2,Math.PI*1.5,sign<0);
 ctx.closePath();ctx.clip();
 const g=ctx.createLinearGradient(0,-ry,0,ry);
 for(const [p,col] of [[0,'#07080a'],[.43,'#101115'],[.8,'#292a30'],[1,'#06070a']])g.addColorStop(p,col);
 ctx.fillStyle=g;ctx.fillRect(-rx-depth,-ry,2*(rx+depth),2*ry);
 // Rounded shoulder and a narrow highlight on the inboard edge.
 if(gear?.drag){
  const shoulder=ctx.createLinearGradient(0,0,-inset||1,0);
  shoulder.addColorStop(0,'#0007');shoulder.addColorStop(.23,'#62657524');shoulder.addColorStop(.85,'#13141b20');shoulder.addColorStop(1,'#0009');
  ctx.fillStyle=shoulder;ctx.fillRect(-rx-depth,-ry,2*(rx+depth),2*ry);
 }
 if(pattern!=='slick'){
  const step=ry*(pattern==='street'?.088:.18);
  ctx.strokeStyle='#03040a65';ctx.lineWidth=Math.max(.9,ry*.014);
  for(let n=-1;n<=2;n+=.25){
   ctx.beginPath();ctx.moveTo(-inset*n,-ry);ctx.lineTo(-inset*n,ry);ctx.stroke();
  }
  for(let v=-ry+(angle*ry)%step;v<ry+step;v+=step){
   ctx.beginPath();ctx.moveTo(-inset-sign*rx,v-step*.21);ctx.lineTo(-inset*.5,v+step*.35);ctx.lineTo(0,v-step*.21);ctx.stroke();
  }
 }
 ctx.restore();
 if(face&&gear?.drag)dragWheel(ctx,x,y,rx,ry,gear,angle,motion,(state.wheelContacts?.[key]?.twist??0)*sign);
 else if(face){
  drawStockWheel(ctx,x,y,rx,ry,angle,state.wheelAngularSpeed?.[key]??0,sign,fit.rim);
  if((state.modelId??state.id)==='17')goldAlloy(ctx,x,y,rx*fit.rim,ry*fit.rim,angle);
  if(gear?.mark)roadLettering(ctx,x,y,rx,ry,gear,angle);
 }
 ctx.restore();
}
function shiftShell(ctx,state,rear,front,view){
 const id=state.modelId??state.id,race=view===1||view===2;
 const dy=(stance(state,'rear')+trimAt(id,view,'rear'))*rear[3];
 const fy=(stance(state,'front')+trimAt(id,view,'front'))*front[3];
 const slope=Math.atan2(fy-dy,Math.abs(front[0]-rear[0]))*Math.sign(front[0]-rear[0]);
 const shake=state.shake??0;
 ctx.translate(rear[0]+shake*.38,rear[1]+dy+shake);
 ctx.rotate(race?Math.max(-.022,Math.min(.022,slope*.23)):slope);
 ctx.translate(-rear[0],-rear[1]);
}
export function shiftEquipment(ctx,state){
 const [rear]=mounts[state.modelId][state.laneId];
 const shake=state.shake??0;
 ctx.translate(R*shake*.38,R*((stance(state,'rear')+trimAt(state.modelId,state.laneId==='left'?1:2,'rear'))*rear[3]+shake));
}
export function packPosition(c,appearance,anchor){
 return {...anchor,y:anchor.y+c.diameter/2*(stance({appearance},'rear')+trimAt(c.id,0,'rear'))};
}
export function sideBars(ctx,x,ground,diameter,extraRoom=0){
 const length=Math.min(diameter,Math.max(x+extraRoom-12,0));
 if(length<9)return;
 ctx.save();ctx.translate(x,ground);ctx.lineCap='round';
 for(const offset of [-2,0]){
  const tx=-length+offset,ty=-13+offset;
  for(const h of [-.57,-.33]){
   for(const [width,col] of [[4,'#090b11'],[1.4,'#909da9']]){
    ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(12,diameter*h);ctx.lineTo(tx,ty);ctx.stroke();
   }
  }
  for(const [r,col] of [[8,'#0c1015'],[4,'#bfc7cf'],[2,'#343943']]){
   ctx.fillStyle=col;ctx.beginPath();ctx.arc(tx,ty,r,0,Math.PI*2);ctx.fill();
  }
 }
 ctx.restore();
}
const profileLips=new WeakMap();
export function profile(cv,c,appearance,angle=0,omega=0,finish='',tint=0){
 if(finish||tint)c=paintedProfile(c,finish,tint);
 const ctx=cv.getContext('2d'),r=c.diameter/2;
 const [rear,front]=c.axles.map(([x,y])=>[x,y,r,r]);
 ctx.clearRect(0,0,635,310);ctx.save();shiftShell(ctx,{appearance,id:c.id},rear,front,0);
 ctx.drawImage(c.body,0,0);ctx.restore();
 for(const [i,axle] of [rear,front].entries()){
  const key=i?'frontRight':'rearRight';
  wheel(ctx,axle,0,key,{id:c.id,appearance,wheelRotation:{[key]:angle},wheelAngularSpeed:{[key]:omega}});
 }
 if(!profileLips.has(c))profileLips.set(c,fenders(c.body,[rear,front]));
 ctx.save();shiftShell(ctx,{appearance,id:c.id},rear,front,0);cover(ctx,profileLips.get(c));ctx.restore();
}
const profiles=new WeakMap();
function paintedProfile(c,finish,tint){
 if(profiles.get(c)?.finish!==finish||profiles.get(c)?.tint!==tint)profiles.set(c,garageCar(c,finish,tint));
 return profiles.get(c);
}
export function garageCar(c,finish='',tint=0){
 const body=canvas(635,310),ctx=body.getContext('2d');
 const [x1,x2,y,r]=mounts[c.id].profile;
 const s=620/768,base=286;
 ctx.scale(s,s);ctx.translate(7.5/s-768,base/s-y-r);
 const frame=canvas(768,512),face=frame.getContext('2d');
 face.drawImage(sheets.get(c.id),768,0,768,512,0,0,768,512);
 dress(face,c.id,0,finish,garageLight,tint);ctx.drawImage(frame,768,0);
 const axles=[x1,x2].map(x=>[(x-768)*s+7.5,base-r*s]);
 return {...c,finish,tint,body,axles,diameter:2*r*s,scale:c.chassis.dimensionsM.length/4.96};
}
export function racePose(c,view,lane){
 const right=lane==='right',sign=right?-1:1,ox=right?768:0;
 const [rear,front,other,tag]=mounts[c.id][lane];
 const side=right?'Left':'Right',opposite=right?'Right':'Left';
 const depths=[other[3]*.6,rear[3]*.5,front[3]*.48];
 const ids=['rear'+opposite,'rear'+side,'front'+side];
 const t=[other,rear,front].map(([x,y,rx,ry],i)=>[
  (x-ox-(i?sign:-sign)*depths[i]/2)*R,(y+ry-512)*R,(rx*.58+depths[i]*.57)*R,ids[i]]);
 const geometry={width:R*738,height:t[1][1]-80,anchorX:(t[0][0]+t[1][0])/2,anchorY:(t[0][1]+t[1][1])/2,t};
 let body,lips,paint,tint;
 function render(ctx,state){
  if(!state.modelId)state={...state,modelId:c.id};
  if(!body||paint!==state.paint||tint!==state.tint){
   paint=state.paint;tint=state.tint;
   body=canvas(768,512);
   const b=body.getContext('2d');b.translate(-ox,-512);
   shell(b,c.id,right?3:2);
   b.save();b.resetTransform();dress(b,c.id,right?3:2,paint,null,tint);b.restore();
   b.globalCompositeOperation='source-atop';
   const light=b.createLinearGradient(0,570,0,970);
   light.addColorStop(0,'#12243b14');light.addColorStop(1,'#020c1e47');
   b.fillStyle=light;b.fillRect(ox,512,768,512);
   lips=fenders(body,[rear,front],ox,512);
  }
  ctx.save();ctx.scale(R,R);ctx.translate(-ox,-512);
  wheel(ctx,other,depths[0],ids[0],state,-sign,false);
  // The axle and chassis obscure the gap between the inside tyre walls.
  const low=Math.min(rear[1]+rear[3]*.39,other[1]+other[3]*.39);
  const axleX=(other[0]+rear[0])/2;
  ctx.fillStyle='#09090b';ctx.beginPath();
  ctx.ellipse(axleX,low-32,Math.abs(rear[0]-other[0])*.53,38,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(axleX,low-9,42,25,0,0,Math.PI*2);ctx.fill();
  ctx.save();shiftShell(ctx,state,rear,front,right?2:1);ctx.drawImage(body,ox,512);roadReflection(ctx,c.id,right,ox);ctx.restore();
  wheel(ctx,front,depths[2],ids[2],state,sign);wheel(ctx,rear,depths[1],ids[1],state,sign);
  shiftShell(ctx,state,rear,front,right?2:1);cover(ctx,lips);plate(ctx,state.plate,tag);ctx.restore();
 }
 return {geometry,render};
}

const night=new Map(),parkLips=new Map();
export async function loadPreviews(load){
 await Promise.all([...new Set(Object.values(parking).map(row=>row[0]))].map(async file=>{
  if(night.has(file))return;
  if(file==='17'){
   const cv=canvas(1024,512);
   const im=sheets.get(file)??await load(new URL('../assets/cars-v1.16.2/17.webp',import.meta.url).href);
   cv.getContext('2d').drawImage(im,0,57,768,384,0,0,1024,512);night.set(file,cv);return;
  }
  const im=await load(new URL('../assets/cars-v1.15.1/park'+file+'.webp',import.meta.url).href);
  if(im.width!==1024||im.height!==1536)throw Error('Invalid parking atlas '+file);
  night.set(file,im);
 }));
}
// Shared right-facing preview. The car park uses the native frame and scales
// the whole canvas in bayPosition. Menu previews letterbox the same frame.
export function preview(cv,{id,plate:registration,appearance,finish="",tint=0,reflection=lotLight}){
 const state={appearance,id};
 const [file,row,a,b,outer,p]=parking[id],atlas=night.get(file);
 if(parkLips.get(id)?.finish!==finish||parkLips.get(id)?.tint!==tint||parkLips.get(id)?.reflection!==reflection){
  const shell=canvas(1024,512),face=shell.getContext('2d');
  face.drawImage(atlas,0,-row*512);dress(face,id,1,finish,reflection,tint);
  parkLips.set(id,{shell,finish,tint,reflection,lips:fenders(shell,[a,b])});
 }
 const {shell:source,lips}=parkLips.get(id);
 const ctx=cv.getContext('2d');ctx.clearRect(0,0,cv.width,cv.height);
 const scale=Math.min(cv.width/1024,cv.height/608);
 ctx.save();ctx.translate((cv.width-scale*1024)/2,(cv.height-scale*608)/2);
 ctx.scale(scale,scale);
 const rear=b[1]+b[3],front=a[1]+a[3];
 ctx.save();ctx.translate(485,(front+rear)/2-36);ctx.rotate(.14);
 shade(ctx,0,0,567,134,.96);shade(ctx,0,12,500,75,.94);ctx.restore();
 for(const [x,y,rx,ry] of [a,b,outer])shade(ctx,x,y+ry,rx+ry*.63,ry*.15,.98);
 wheel(ctx,outer,outer[3]*.56,'frontLeft',state,1,false);
 ctx.fillStyle='#08090d';ctx.beginPath();ctx.moveTo(b[0],rear-b[3]);
 ctx.lineTo(outer[0],outer[1]);ctx.lineTo(outer[0],outer[1]+outer[3]*.55);
 ctx.lineTo(a[0],front-a[3]*.4);ctx.lineTo(b[0],rear-b[3]*.6);ctx.fill();
 ctx.save();shiftShell(ctx,state,b,a,3);if(appearance?.bars)sideBars(ctx,b[0]-b[2]*1.42,rear,b[3]*1.2);ctx.drawImage(source,0,0);ctx.restore();
 wheel(ctx,b,b[3]*.4,'rearRight',state,-1);
 wheel(ctx,a,a[3]*.43,'frontRight',state,-1);
 shiftShell(ctx,state,b,a,3);cover(ctx,lips);plate(ctx,registration,p);ctx.restore();
}
