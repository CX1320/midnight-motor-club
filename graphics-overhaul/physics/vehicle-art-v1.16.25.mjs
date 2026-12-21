import {cleanPanels} from './clean-panels-v1.16.26.mjs';
import {faults,cornerEffect,sag,hub,wheelHeat,raceDamage,parkedMarks,damageState} from './failure-art-v1.16.23.mjs';
import {outlets,blankTips} from './exhaust-art-v1.16.25.mjs';
import {finishLight,tailLights} from './scene-light-v1.16.21.mjs';
import {dress,roadReflection} from './glass-v1.16.7.mjs';
import {hiddenKit} from './factory-paint-v1.16.25.mjs';
export {finishes,saveFinish,savedFinish,savedTint} from './factory-paint-v1.16.25.mjs';
// The source art contains body shells only. All mounts are measured in
// 1536 × 1024 atlas space. The two rear poses use independent
// perspectives, so asymmetric details and lettering never have to flip.
import {visibleBuild as baseAppearance} from './visible-build-v1.16.23.mjs';
import {CATALOG_BY_ID} from './workshop-catalog-v1.16.23.mjs';
export function visibleBuild(model,build={}){
 const out=baseAppearance(model,build);
 const kit=(build.upgrades??build.fitted??[]).map(p=>CATALOG_BY_ID.get(p.catalogId??p.id)??p).find(p=>p.slot==='induction'||p.fittedSlot==='induction');
 if(kit?.adderKind==='turbo'||kit?.adderKind==='supercharger'){
  out.induction=kit.adderKind;
  out.kitId=kit.catalogId??kit.id;
  out.hideInduction=!!out.kitId&&hiddenKit(model,build.plate)===out.kitId;
 }
 return out;
}
import {stockFit,trimAt} from './factory-stance-v1.16.21.mjs';
import {stance,tyreMotion} from './visible-build-v1.16.23.mjs';
import {dragWheel,roadLettering} from './drag-wheel-v1.16.3.mjs';
import {drawRubber} from './rubber-v1.16.10.mjs';
import {drawInterceptor,interceptorView} from './interceptor-v1.16.1.mjs';
import {mounts,parking,rearScale as R} from './vehicle-mounts-v1.16.21.mjs';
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
    im=cleanPanels(im,id);
    if(id==='01'||id==='03'){
     // Remove the translucent studio backdrop around the silver panels.
     const cut=canvas(1536,1024),ctx=cut.getContext('2d');ctx.drawImage(im,0,0);
     const data=ctx.getImageData(0,0,1536,1024);
     // VX body pixels start at alpha 250. The studio halo reaches 247.
    const edge=id==='01'?247:235;
    for(let i=3;i<data.data.length;i+=4)data.data[i]=(data.data[i]-edge)*(id==='01'?85:14);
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
// Cut the wheel wells once in the unpainted atlas. The original shells
// have black backing in each arch. Separate that liner from the body so
// wheels always draw between them, including during suspension movement.
// The alpha for paint, lettering and chrome never depends on the finish.
function openArches(ctx,wheels,ox=0,oy=0){
 const {width,height}=ctx.canvas,liner=canvas(width,height),back=liner.getContext('2d');
 const raw=ctx.getImageData(0,0,width,height),d=raw.data;
 const shade=back.createImageData(width,height);
 for(const [cx,cy,rx,ry] of wheels){
  const x=cx-ox,y=cy-oy,l=Math.max(0,Math.floor(x-rx-ry*.77)),r=Math.min(width,Math.ceil(x+rx+ry*.77));
  for(let v=Math.max(0,Math.floor(y-ry*1.45));v<Math.min(height,y+ry*.86);v++){
   for(let u=l,i=(v*width+l)*4;u<r;u++,i+=4){
    if(!d[i+3])continue;
    const k=Math.max(d[i],d[i+1],d[i+2]);
    if(k>=16)continue;
    const f=Math.min(1,(16-k)/10);
    shade.data[i+3]=d[i+3]*Math.min(1,f*2);
    d[i+3]*=1-f;
   }
  }
 }
 ctx.putImageData(raw,0,0);back.putImageData(shade,0,0);
 return liner;
}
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
// Fit both sidewalls to one receding axle line. A wheel farther down
// that line subtends a smaller angle as well as a smaller diameter.
// Keep measured arch clearance on hand-painted bodies and the original
// hub and floor positions. The profile view has no perspective correction.
function sideProjection(near,far,other){
 const slope=(near[1]-far[1])/(near[0]-far[0]);
 const q=far[3]/near[3],ratio=near[2]/near[3];
 const project=(mount,width)=>{
  const [x,y,rx,ry]=mount;
  return [x,y,Math.max(.76*rx,Math.min(1.06*rx,width)),ry,slope];
 };
 return [project(near,near[2]),project(far,far[3]*ratio*q),project(other,other[2])];
}
function wheel(ctx,[x,y,rx,ry,slope=0],depth,key,state={},sign=1,face=true){
 const axle=key.startsWith('front')?'front':'rear';
 const f=state.fx,affected=cornerEffect(f,key),parked=!state.modelId;
 const gear=state.appearance?.[axle],fit=stockFit(state.modelId??state.id);
 const motion=tyreMotion(state,key),ground=y+ry;
 // Keep the preview sidewall seated under the lip. Wider tyres
 // grow towards the tub while the face stays on the original hub.
 const outward=face&&depth>0&&!state.modelId?Math.max(0,(gear?.scale??1)-1)*rx:0;
 x-=sign*outward;
 depth*=gear?motion.depth:fit.width/205;
 // All tyres in one view recede the same way. The hidden hub is on the
 // outer wall, so draw from its inner wall without moving the contact patch.
 if(!face)x+=sign*depth;
 ry*=gear?.scale??1;rx*=gear?.scale??1;
 y=ground-ry*(1+motion.growth-motion.compression);
 const angle=(state.wheelRotation?.[key]??0)*sign;
 const pattern=gear?.treadPattern??state.wheelContacts?.[key]?.treadPattern??'street';
 const omega=state.wheelAngularSpeed?.[key]??0;
 const belt=(state.wheelRotation?.[key]??0)-(state.wheelContacts?.[key]?.twist??0);
 const rim=gear?.rim??fit.rim;
 if(affected&&f.lost&&!state.freeWheel){
  hub(ctx,x,y+ry*.46,rx,ry);return;
 }
 if(affected&&f.axle)x+=sign*rx*.75;
 if(affected&&f.tyre){y=ground-ry*(rim+.04)}
 ctx.save();ctx.translate(x,y);
 if(affected&&f.wobble){
  ctx.rotate(.16*Math.sin(parked?1:angle+.2));ctx.scale(1+.16*Math.cos(angle),1);
 }
 if(affected&&f.drop)ctx.rotate(-sign*.2);
 if(affected&&f.tyre){
  ctx.fillStyle='#15161a';ctx.beginPath();ctx.ellipse(0,ry*rim,rx*.94,ry*.09,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(0,0,rx*(rim+.05),ry*(rim+.05),0,0,Math.PI*2);ctx.fill();
 }else drawRubber(ctx,rx,ry,depth,sign,rim,pattern,motion,belt,omega,face,slope);
 if(face){
  ctx.transform(1,slope,0,1,0,0);
  // Runners keep the matching rim and compound but have plain sidewalls.
  if(gear?.mark&&!gear.skinny&&!(affected&&f.tyre)){
   ctx.save();ctx.beginPath();ctx.rect(-rx*1.4,-ry*1.1,rx*2.8,ground-y+ry*1.1);ctx.clip();
   ctx.globalAlpha*=.16+.84/(1+(omega/40)**2);
   roadLettering(ctx,0,0,rx,ry*(1+motion.growth),gear,belt*sign);
   ctx.restore();
  }
  if(gear?.drag)dragWheel(ctx,0,0,rx,ry,gear,angle);
  else if((state.modelId??state.id)==='17')goldAlloy(ctx,0,0,rx*rim,ry*rim,angle);
  else drawInterceptor(ctx,interceptorView(rx/ry),0,0,rx*rim,ry*rim,angle,omega,sign);
  if(!parked)wheelHeat(ctx,state,key,rx,ry);
  else if(affected&&f.brake)hub(ctx,0,0,rx*.77,ry*.77);
 }
 // Occlusion at the upper shoulder follows the individual rolling wheel.
 if(face){
  const lip=ctx.createLinearGradient(0,-ry,0,0);
  lip.addColorStop(0,'#03060abe');lip.addColorStop(1,'#090d1400');
  ctx.beginPath();ctx.ellipse(0,0,rx*.99,ry*.99,0,Math.PI,2*Math.PI);ctx.fillStyle=lip;ctx.fill();
 }
 ctx.restore();
}
function ride(state){
 return state.modelId==='11'?Math.max(0,10-50*((state.appearance?.rear?.scale??1)-1)):0;
}
function shiftShell(ctx,state,rear,front,view){
 const id=state.modelId??state.id,race=view===1||view===2;
 const dy=(sag(state.fx,'rear')+stance(state,'rear')+trimAt(id,view,'rear'))*rear[3]+(race?ride(state):0);
 const fy=(sag(state.fx,'front')+stance(state,'front')+trimAt(id,view,'front'))*front[3]+(race?ride(state):0);
 const slope=Math.atan2(fy-dy,Math.abs(front[0]-rear[0]))*Math.sign(front[0]-rear[0]);
 const shake=state.shake??0;
 ctx.translate(rear[0]+shake*.38,rear[1]+dy+shake);
 ctx.rotate(state.fx?.twist&&race?Math.max(-.046,Math.min(.046,slope)):race?Math.max(-.022,Math.min(.022,slope*.23)):slope);
 ctx.translate(-rear[0],-rear[1]);
}
export function shiftEquipment(ctx,state){
 const [rear]=mounts[state.modelId][state.laneId];
 const shake=state.shake??0;
 ctx.translate(R*shake*.38,R*((stance(state,'rear')+trimAt(state.modelId,state.laneId==='left'?1:2,'rear'))*rear[3]+ride(state)+shake));
}
export function packPosition(c,appearance,anchor){
 return {...anchor,y:anchor.y+c.diameter/2*(stance({appearance},'rear')+trimAt(c.id,0,'rear'))};
}
export function sideBars(ctx,x,ground,diameter,extraRoom=0,anchorY=ground-diameter*.8){
 const length=Math.min(diameter,Math.max(x+extraRoom-12,0));
 if(length<9)return;
 ctx.save();ctx.translate(x,ground);ctx.lineCap='round';
 for(const offset of [-2,0]){
  const tx=-length+offset,ty=-13+offset;
  for(const h of [anchorY-ground+6,anchorY-ground+19]){
   for(const [width,col] of [[4,'#090b11'],[1.4,'#909da9']]){
    ctx.strokeStyle=col;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(19,h);ctx.lineTo(tx,ty);ctx.stroke();
   }
  }
  for(const [r,col] of [[8,'#0c1015'],[4,'#bfc7cf'],[2,'#343943']]){
   ctx.fillStyle=col;ctx.beginPath();ctx.arc(tx,ty,r,0,Math.PI*2);ctx.fill();
  }
 }
 ctx.restore();
}

export function profile(cv,c,appearance,angle=0,omega=0,finish='',tint=0){
 if(finish||tint)c=paintedProfile(c,finish,tint);
 const ctx=cv.getContext('2d'),r=c.diameter/2;
 const fx=faults({appearance});
 const [rear,front]=c.axles.map(([x,y])=>[x,y,r,r]);
 ctx.clearRect(0,0,635,310);ctx.save();shiftShell(ctx,{appearance,id:c.id,fx},rear,front,0);
 if(c.liner)ctx.drawImage(c.liner,0,0);ctx.restore();
 for(const [i,axle] of [rear,front].entries()){
  const key=i?'frontRight':'rearRight';
  wheel(ctx,axle,0,key,{id:c.id,appearance,fx,wheelRotation:{[key]:angle},wheelAngularSpeed:{[key]:omega}});
 }

 ctx.save();shiftShell(ctx,{appearance,id:c.id,fx},rear,front,0);ctx.drawImage(c.body,0,0);outlets(ctx,c.body,{id:c.id,appearance,fx},rear,front);ctx.restore();parkedMarks(ctx,fx,rear,front);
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
 const liner=canvas(635,310),baseCtx=liner.getContext('2d');
 baseCtx.setTransform(ctx.getTransform());
 baseCtx.drawImage(openArches(face,[[x1,y,r,r],[x2,y,r,r]],768),768,0);
 dress(face,c.id,0,finish,garageLight,tint);finishLight(face,"garage");ctx.drawImage(frame,768,0);
 const axles=[x1,x2].map(x=>[(x-768)*s+7.5,base-r*s]);
 return {...c,finish,tint,body,liner,axles,diameter:2*r*s,scale:c.chassis.dimensionsM.length/4.96};
}
// Preserve the atlas silhouette. Extend only the portion of each wheel
// opening that would hide the bead at the sill, then recess the new edge.
// Build the mask once per body finish, never per wheel rotation.
// Atlas coordinates at the crown of each original guard, in pairs
// (near and distant) for the left and right racing cameras respectively.
const crowns={
 '01':[[608,770],[736,803],[936,779],[804,806]],
 '02':[[574,798],[728,842],[964,809],[800,830]],
 '03':[[552,803],[708,846],[969,814],[818,845]],
 '04':[[622,777],[734,789],[943,778],[797,784]],
 '05':[[630,776],[741,794],[938,771],[790,783]],
 '06':[[601,772],[725,835],[983,777],[789,814]],
 '07':[[630,788],[738,816],[948,791],[796,817]],
 '08':[[597,801],[739,864],[947,804],[798,859]],
 '09':[[573,772],[734,800],[993,773],[811,783]],
 '10':[[619,797],[747,833],[928,805],[788,820]],
 '11':[[625,800],[723,834],[990,796],[810,828]],
 '12':[[626,782],[730,807],[952,800],[809,802]],
 '13':[[592,762],[721,735],[963,801],[799,842]],
 '14':[[531,800],[718,839],[1024,803],[804,812]],
 '15':[[592,766],[724,813],[1009,776],[795,818]],
 '16':[[572,808],[727,837],[963,808],[811,837]],
 '17':[[540,783],[704,822],[1008,786],[815,826]]
};
function finishGuards(ctx,liner,axles,ox,id){
 const well=liner.getContext('2d');
 const cut=canvas(768,512),c=cut.getContext('2d');
 c.drawImage(ctx.canvas,0,0);c.globalCompositeOperation='source-in';
 const path=new Path2D();
 for(const [i,[x,y,rx,ry]] of axles.entries()){
  const [cx,cy]=crowns[id]?.[i+(ox?2:0)]??[x,y-ry];
  const u=x-ox,v=y-512,a=rx*1.10+1,peak=u+(cx-x)*.64;
  const top=Math.min(cy-3,y-ry*.97)-512,h=v-top;
  path.moveTo(u-a,v+ry);path.lineTo(u-a,v);
  path.bezierCurveTo(u-a,v-.66*h,peak-.62*a,top,peak,top);
  path.bezierCurveTo(peak+.62*a,top,u+a,v-.66*h,u+a,v);
  path.lineTo(u+a,v+ry);path.closePath();
 }
 c.fillStyle='#0c0d12';c.fill(path);
 well.drawImage(cut,0,0);
 ctx.save();ctx.globalCompositeOperation='source-atop';
 for(const [width,col] of [[5,'#26181040'],[3,'#fff6df60'],[1.8,'#191821b0']]){
  ctx.strokeStyle=col;ctx.lineWidth=width;ctx.stroke(path);
 }
 ctx.globalCompositeOperation='destination-out';ctx.fillStyle='#000';ctx.fill(path);
 ctx.restore();
}
export function racePose(c,view,lane){
 const right=lane==='right',sign=right?-1:1,ox=right?768:0;
 const [back,nose,hidden,tag]=mounts[c.id][lane];
 // TD hubs sit behind the crown of the original sloping quarter panel.
 // Keep both original contact heights and the independent left/right views.
 const [near,far]=c.id!=='11'?[back,nose]:right
  ?[[1001,884,31,84],[818,864,15,45]]
  :[[610,886,27,84],[715,877,14,45]];
 const [rear,front,other]=sideProjection(near,far,hidden);
 const side=right?'Left':'Right',opposite=right?'Right':'Left';
 const depths=[other[3]*.52,rear[3]*.47,front[3]*.41];
 const ids=['rear'+opposite,'rear'+side,'front'+side];
 const t=[other,rear,front].map(([x,y,rx,ry],i)=>[
  (x-ox-(i?sign:-sign)*depths[i]/2)*R,(y+ry-512)*R,(rx*.58+depths[i]*.57)*R,ids[i]]);
 const geometry={width:R*738,height:t[1][1]-80,anchorX:(t[0][0]+t[1][0])/2,anchorY:(t[0][1]+t[1][1])/2,t};
 // Preserve camera anchors, but place contact shadows and tyre marks
 // at the actual tread centres for runners, factory tyres and slicks.
 function contacts(lane){
  const points=[other,rear,front].map(([x,y,rx,ry],i)=>{
   const gear=lane.appearance?.[i===2?'front':'rear'],scale=gear?.scale??1;
   const side=i?sign:-sign,depth=depths[i]*(gear?.depth??stockFit(c.id).width/205);

   return [(x-ox-side*depth/2)*R,(y+ry-512)*R,(rx*scale+depth*.5)*R,ids[i]];
  });
  return {...geometry,tread:points};
 }
 let body,liner,paint,tint,street,lit;
 function render(ctx,state){
  if(!state.fx)state=damageState(state,geometry);
  if(!state.modelId)state={...state,modelId:c.id};
  if(!body||street!==state.street||paint!==state.paint||tint!==state.tint){
   paint=state.paint;tint=state.tint;street=state.street;
   body=canvas(768,512);
   const b=body.getContext('2d');b.translate(-ox,-512);
   shell(b,c.id,right?3:2);
   b.save();b.resetTransform();
   liner=openArches(b,[back,nose],ox,512);
   dress(b,c.id,right?3:2,paint,null,tint);
   finishGuards(b,liner,[rear,front],ox,c.id);
   blankTips(b,c.id,right);
   if(street)finishLight(b,"road");
   b.restore();
   b.globalCompositeOperation='source-atop';
   const light=b.createLinearGradient(0,570,0,970);
   light.addColorStop(0,'#12243b14');light.addColorStop(1,'#020c1e47');
   b.fillStyle=light;b.fillRect(ox,512,768,512);

  }
  ctx.save();ctx.scale(R,R);ctx.translate(-ox,-512);
  wheel(ctx,other,depths[0],ids[0],state,sign,false);
  // The axle and chassis obscure the gap between the inside tyre walls.
  const low=Math.min(rear[1]+rear[3]*.39,other[1]+other[3]*.39);
  const axleX=(other[0]+rear[0])/2;
  const underside=ctx.createLinearGradient(0,low-50,0,low+16);
  underside.addColorStop(0,'#08090e');underside.addColorStop(.59,'#10121a');
  underside.addColorStop(.8,street?'#252632':'#34343a');underside.addColorStop(1,'#080910');
  ctx.fillStyle=underside;ctx.beginPath();
  ctx.ellipse(axleX,low-32,Math.abs(rear[0]-other[0])*.53,38,0,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.ellipse(axleX,low-9,42,25,0,0,Math.PI*2);ctx.fill();
  ctx.save();shiftShell(ctx,state,rear,front,right?2:1);ctx.drawImage(liner,ox,512);ctx.restore();
  wheel(ctx,front,depths[2],ids[2],state,sign);wheel(ctx,rear,depths[1],ids[1],state,sign);
  ctx.save();shiftShell(ctx,state,rear,front,right?2:1);let finish=body;
  if(state.lamp?.strength>.005){
   lit??=canvas(768,512);
   const b=lit.getContext('2d'),lamp=state.lamp;
   b.clearRect(0,0,768,512);b.drawImage(body,0,0);
   b.save();b.globalCompositeOperation='source-atop';
   const x=384+lamp.side*220+sign*lamp.offset*530;
   const glow=b.createRadialGradient(x,115,0,x,115,375);
   glow.addColorStop(0,'#ffdfa6b8');glow.addColorStop(.45,'#ffb05167');glow.addColorStop(1,'#ffb45400');
   b.globalAlpha=lamp.strength;b.fillStyle=glow;b.fillRect(0,0,768,512);b.restore();finish=lit;
  }
  outlets(ctx,body,state,rear,front,tag,ox,true);
  ctx.drawImage(finish,ox,512);roadReflection(ctx,c.id,right,ox);
  tailLights(ctx,state,right,ox);plate(ctx,state.plate,tag);outlets(ctx,body,state,rear,front,tag,ox);ctx.restore();
  const f=state.fx;
  if(f.lost&&state.age<2.1){
   const frontLost=f.corner.startsWith('front'),near=f.corner.endsWith(side);
   const mount=frontLost?front:near?rear:other;
   const [x,y,rx,ry]=mount,a=state.age,dir=near?sign:-sign;
   const drift=ry*a*(.85+Math.min(1.6,Math.abs(state.speedMps??0)/27));
   const bounce=ry*Math.abs(Math.sin(a*9))*Math.exp(-a*1.4);
   const free={...state,freeWheel:true,fx:null,wheelRotation:{[f.corner]:a*22}};
   wheel(ctx,[x+dir*drift,y-bounce,rx,ry],.42*ry,f.corner,free,dir);
  }
  raceDamage(ctx,state,rear,front,other,sign);ctx.restore();
 }
 return {geometry,contacts,render};
}

const night=new Map(),parkBodies=new Map();
export async function loadPreviews(load){
 await Promise.all([...new Set(Object.values(parking).map(row=>row[0]))].map(async file=>{
  if(night.has(file))return;
  if(file==='17'){
   const cv=canvas(1024,512);
   const im=sheets.get(file)??cleanPanels(await load(new URL('../assets/cars-v1.16.2/17.webp',import.meta.url).href),file);
   cv.getContext('2d').drawImage(im,0,57,768,384,0,0,1024,512);night.set(file,cv);return;
  }
  const im=await load(new URL('../assets/cars-v1.15.1/park'+file+'.webp',import.meta.url).href);
  if(im.width!==1024||im.height!==1536)throw Error('Invalid parking atlas '+file);
  night.set(file,cleanPanels(im,'park'+file));
 }));
}
// Shared right-facing preview. The car park uses the native frame and scales
// the whole canvas in bayPosition. Menu previews letterbox the same frame.
export function preview(cv,{id,plate:registration,appearance,finish="",tint=0,reflection=lotLight,atNight=false}){
 const state={appearance,id,fx:faults({appearance})};
 const [file,row,nose,back,hidden,p]=parking[id],atlas=night.get(file);
 const [a,b,outer]=sideProjection(nose,back,hidden);
 if(parkBodies.get(id)?.atNight!==atNight||parkBodies.get(id)?.finish!==finish||parkBodies.get(id)?.tint!==tint||parkBodies.get(id)?.reflection!==reflection){
  const shell=canvas(1024,512),face=shell.getContext('2d');
  face.drawImage(atlas,0,-row*512);
  if(id==='05')face.clearRect(0,0,1024,12); // Tail of the previous atlas row.
  const liner=openArches(face,[nose,back]);
  dress(face,id,1,finish,reflection,tint);if(atNight)finishLight(face,"lot");
  parkBodies.set(id,{atNight,shell,finish,tint,reflection,liner});
 }
 const {shell:source,liner}=parkBodies.get(id);
 const ctx=cv.getContext('2d');ctx.clearRect(0,0,cv.width,cv.height);
 const scale=Math.min(cv.width/1024,cv.height/608);
 ctx.save();ctx.translate((cv.width-scale*1024)/2,(cv.height-scale*608)/2);
 ctx.scale(scale,scale);
 const rear=b[1]+b[3],front=a[1]+a[3];
 ctx.save();ctx.translate(485,(front+rear)/2-36);ctx.rotate(.14);
 shade(ctx,0,0,567,134,.96);shade(ctx,0,12,500,75,.94);shade(ctx,2,22,490,52,.78);ctx.restore();
 // The visible rim is at the outside edge. Ground the tread centre.
 for(const [mount,axle,projection] of [[a,'front',.43],[b,'rear',.4],[outer,'front',-.56]]){
  const [x,y,rx,ry]=mount,gear=appearance?.[axle];
  const depth=projection*ry*(gear?.depth??stockFit(id).width/205);
  const centre=x+depth/2+(projection>0?Math.max(0,(gear?.scale??1)-1)*rx:0),span=rx*(gear?.scale??1)+Math.abs(depth)*.5;
  shade(ctx,centre,y+ry,span*1.55,ry*.17,.9);
  shade(ctx,centre,y+ry,span*.97,ry*.064,1);
 }
 wheel(ctx,outer,outer[3]*.56,'frontLeft',state,-1,false);
 ctx.fillStyle='#08090d';ctx.beginPath();ctx.moveTo(b[0],rear-b[3]);
 ctx.lineTo(outer[0],outer[1]);ctx.lineTo(outer[0],outer[1]+outer[3]*.55);
 ctx.lineTo(a[0],front-a[3]*.4);ctx.lineTo(b[0],rear-b[3]*.6);ctx.fill();
 ctx.save();shiftShell(ctx,state,b,a,3);if(appearance?.bars)sideBars(ctx,b[0]-b[2]*1.42,rear,b[3]*1.2);ctx.drawImage(liner,0,0);ctx.restore();
 wheel(ctx,b,b[3]*.4,'rearRight',state,-1);
 wheel(ctx,a,a[3]*.43,'frontRight',state,-1);
 shiftShell(ctx,state,b,a,3);ctx.drawImage(source,0,0);plate(ctx,registration,p);outlets(ctx,source,state,b,a,p);ctx.restore();parkedMarks(ctx,state.fx,b,a,true);
}
