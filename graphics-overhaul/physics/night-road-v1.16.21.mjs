import {projectGround} from './race-geometry-v1.10.7.mjs';
const clamp=n=>Math.min(1,Math.max(0,n));
const smooth=n=>{const t=clamp(n);return t*t*(3-2*t);};
const mod=(n,d)=>((n%d)+d)%d;
const parts={
 shop:[10,90,770,314],workshop:[797,90,730,321],
 gums:[9,435,711,524],scrub:[668,641,863,289]
};
function glow(ctx,x,y,w,h,colour){
 if(w<.01||h<.01)return;
 ctx.save();ctx.translate(x,y);ctx.scale(w,h);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,colour);g.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
// A sky plane fixed to the camera's field of view. Past its outer edges,
// fold the cloud margins back so the central image and moon never rescale.
export function skyPlane(ctx,sky,cam,night){
 const {w,horizon,x,fx}=cam;
 const span=Math.max(horizon*1.5,fx*2.14),left=x-span/2;
 function draw(sx,sw,dx,dw){
  if(!night){
   const height=span/1.5;
   ctx.drawImage(sky,sx,0,sw,1024,dx,horizon+1-height,dw,height);
   return;
  }
  const middle=span*128/1536;
  const top=Math.round((horizon-middle)*.34),bottom=Math.round(top+middle);
  ctx.drawImage(sky,sx,0,sw,325,dx,0,dw,top);
  ctx.drawImage(sky,sx,325,sw,128,dx,top,dw,bottom-top);
  ctx.drawImage(sky,sx,453,sw,571,dx,bottom,dw,horizon+1-bottom);
 }
 draw(0,1536,left,span);
 if(left<=0)return;
 // Only mirror outer cloud banks, never the moon. A constant angular
 // repeat width keeps those margins aligned as the window is resized.
 const margin=span*.22;
 for(let i=0;i*margin<left;i++){
  for(const side of [-1,1]){
   const edge=x+side*(span/2+i*margin);
   ctx.save();ctx.translate(edge,0);ctx.scale(side,1);
   if((side===1)===(i%2===0)){ctx.translate(margin,0);ctx.scale(-1,1);}
   draw(side<0?0:1376,160,-.5,margin+1);
   ctx.restore();
  }
 }
}
export function nightSky(ctx,art,cam,track){
 const {horizon,w}=cam;
 skyPlane(ctx,art.sky,cam,true);
 const dusk=ctx.createLinearGradient(0,0,0,horizon);
 dusk.addColorStop(0,'#02091b9a');dusk.addColorStop(.75,'#06142c87');dusk.addColorStop(1,'#04182cc9');
 ctx.fillStyle=dusk;ctx.fillRect(0,0,w,horizon+1);
 if(track.id==='maccas')glow(ctx,cam.x,horizon,cam.fx*1.2,horizon*.54,'#ff92495e');
}
const lampSpacing=36,firstLamp=27;
export function streetLamp(distance){
 const z=firstLamp+Math.round((distance-firstLamp)/lampSpacing)*lampSpacing;
 return {strength:z<firstLamp?0:smooth(1-Math.abs(z-distance)/17),side:lampSide(z),offset:(distance-z)/17};
}
function lampSide(z){return mod(Math.round((z-firstLamp)/lampSpacing),2)===0?-1:1;}
export function lightRoad(ctx,cam,track,near,far,strip){
 const {horizon,h,w}=cam,town=track.id==='maccas';
 const sheen=ctx.createLinearGradient(0,horizon,0,h);
 sheen.addColorStop(0,'#73869b55');sheen.addColorStop(.2,'#282c3870');sheen.addColorStop(1,'#060e1b93');
 strip(ctx,cam,-4,4,near,far,sheen);
 for(const side of [-1,1]){
  strip(ctx,cam,side*3.75,side*3.83,near,far,'#c7d5da');
  strip(ctx,cam,side*3.87,side*4,near,far,'#090f1688');
  if(town){
   strip(ctx,cam,side*4,side*6.3,near,far,'#52505b');
   strip(ctx,cam,side*4,side*4.12,near,far,'#9899a2');
   strip(ctx,cam,side*4.14,side*4.17,near,far,'#292a33');
  }else strip(ctx,cam,side*4,side*4.3,near,far,'#73685166');
 }
 const limit=Math.min(far,near+225);
 for(let z=Math.floor(near/12)*12;z<limit;z+=12){
  const a=Math.max(near,z),b=Math.min(far,z+3);
  if(b>a)strip(ctx,cam,-.05,.05,a,b,'#e8e5d8');
  if(z+6>near&&z+6.12<far)strip(ctx,cam,-.055,.055,z+6,z+6.12,'#ffcb6a');
 }
 // Reflected pools stay anchored under the lamps as the camera moves.
 if(town)for(let z=firstLamp;z<limit;z+=lampSpacing){
  if(z<near-4)continue;
  const p=projectGround(cam,lampSide(z)*3.5,Math.max(z,near)),k=cam.fx/p.depth;
  glow(ctx,p.x,p.y,6*k,Math.min(.52*k,cam.fy/p.depth*1.5),'#ffaf5360');
 }
}
function sprite(ctx,cam,sheet,o,p,k){
 const {type,x,width,height}=o,w=width*k,h=height*k;
 const left=p.x-w/2,y=p.y-h;
 if(left>cam.w||left+w<0||w<1)return;
 ctx.save();
 // The tree and scrub share one atlas row. Clip the space reserved for
 // the adjacent canopy, without cutting the trunks or the grass line.
 if(type==='gums'||type==='scrub'){
  if(x<0){ctx.translate(2*p.x,0);ctx.scale(-1,1);}
  ctx.beginPath();
  if(type==='gums'){
   ctx.rect(left,y,w,h*.74);ctx.rect(left,y+.73*h,w*.91,h*.28);
  }else{
   ctx.rect(left+w*.07,y,w*.93,h);ctx.rect(left,y+.66*h,w*.08,h*.34);
  }
  ctx.clip();
 }
 if(type==='shop'||type==='workshop'){
  glow(ctx,p.x,p.y,w*.66,h*.12,'#050812d4');
  glow(ctx,p.x,p.y,w*.39,h*.15,type==='shop'?'#ff9a4260':'#fab66833');
 }
 ctx.drawImage(sheet,...parts[type],left,y,w,h);ctx.restore();
}
function post(ctx,p,k,side){
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(k,k);
 ctx.fillStyle='#b3c3cd';ctx.fillRect(-.055,-.93,.11,.93);
 ctx.fillStyle='#48525f';ctx.fillRect(.025,-.93,.03,.93);
 ctx.fillStyle='#1c2334';ctx.fillRect(-.055,-.83,.11,.25);
 ctx.fillStyle=side<0?'#ff4036':'#ffe9b6';ctx.fillRect(-.04,-.78,.08,.15);
 glow(ctx,0,-.71,.2,.19,side<0?'#ff303499':'#ffffca77');ctx.restore();
}
function lamp(ctx,p,k,side){
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(-side*k,k);
 ctx.strokeStyle='#1b2634';ctx.lineWidth=.14;ctx.beginPath();
 ctx.moveTo(0,0);ctx.lineTo(0,-6.3);ctx.quadraticCurveTo(0,-7.16,.83,-7.16);ctx.lineTo(1.65,-7.16);ctx.stroke();
 ctx.strokeStyle='#9095a2';ctx.lineWidth=.038;ctx.stroke();
 ctx.fillStyle='#25303a';ctx.fillRect(1.32,-7.23,1.06,.21);
 ctx.fillStyle='#e0b47c';ctx.fillRect(1.32,-7.09,1.06,.055);
 ctx.fillStyle='#fff5cc';ctx.fillRect(1.37,-7.04,.94,.095);
 ctx.globalCompositeOperation='lighter';
 glow(ctx,1.84,-6.97,2.55,2.55,'#ff92354d');
 glow(ctx,1.84,-7,1,.51,'#fff1c2d9');
 ctx.restore();
}
function cone(ctx,p,k){
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(k,k);
 ctx.fillStyle='#171e27';ctx.fillRect(-.26,-.055,.52,.065);
 ctx.fillStyle='#ff6533';ctx.beginPath();ctx.moveTo(-.2,-.055);ctx.lineTo(-.045,-.76);
 ctx.lineTo(.045,-.76);ctx.lineTo(.2,-.055);ctx.closePath();ctx.fill();
 ctx.fillStyle='#fff4de';ctx.fillRect(-.109,-.47,.218,.095);
 glow(ctx,0,-.46,.36,.26,'#ffa2446b');ctx.restore();
}
// World positions are deterministic. Separate setback bands leave room for
// the buildings, lamp arms, reflector posts and finish cones on each side.
export function streetObjects(town,finish){
 const out=[];
 const add=(type,x,z,width,height)=>out.push({type,x,z,width,height});
 for(const side of [-1,1]){
  for(let i=0;i<59;i++){
   const n=mod(i*47+side*39,103)/103,z=12+i*19+side*3;
   const v=mod(i*i*41+side*23+i*5,89)/89;
   add('scrub',side*(33+6*n),z,31,5+n*4);
   if(town&&z<46)continue;
   if(!town&&i%5===2)continue;
   const width=9+4*n;
   const nearTown=town&&z>65&&Math.abs(mod(z-66+33.5,67)-33.5)>17;
   add('gums',side*((town&&!nearTown?23:7.3)+width/2+6*v),z+7*n,width,5.5+7*v);
   if(!town&&v>.56)add('scrub',side*13.8,z+7*n-1,13,2.1+v);
  }
  for(let z=16;z<875;z+=24){
   if(!town&&Math.abs(z-finish)>7)add('post',side*4.65,z,.11,.93);
  }
  for(const dz of [-3,0,3])add('cone',side*3.87,finish+dz,.52,.76);
 }
 if(town){
  add('shop',-15.4,30,18,7.3);
  add('workshop',15.1,26,17,7.3);
  for(let z=firstLamp;z<875;z+=lampSpacing)add('lamp',lampSide(z)*5.95,z,.14,7.23);
  for(let i=0;i<12;i++){
   if(i%4===2)continue;
   const z=66+i*67+Math.sin(i*9)*6,side=i%2===0?-1:1;
   const type=i%5===3?'shop':'workshop',width=11+(i*7%6);
   const edge=7+(i*5%4)*.9;
   add(type,side*(edge+width/2),z,width,width*(type==='shop' ? .408 : .437));
   if(i%3!==0)add('gums',side*(edge+5.5),z-9,10,7+(i%4));
  }
 }
 return out.sort((a,b)=>b.z-a.z);
}
const layouts=new Map();
export function nightRoadside(ctx,art,cam,track){
 const town=track.id==='maccas',key=track.id+track.timedLengthM;
 if(!layouts.has(key))layouts.set(key,streetObjects(town,track.timedLengthM));
 for(const o of layouts.get(key)){
  const depth=o.z-cam.cameraM;
  if(depth<=.36||depth>280)continue;
  const p=projectGround(cam,o.x,o.z),k=cam.fx/depth;
  if(o.type!=='lamp'&&(p.x+k*o.width/2<0||p.x-k*o.width/2>cam.w))continue;
  ctx.save();ctx.globalAlpha=smooth((280-depth)/130);
  if(o.type==='lamp')lamp(ctx,p,k,Math.sign(o.x));
  else if(o.type==='post')post(ctx,p,k,Math.sign(o.x));
  else if(o.type==='cone')cone(ctx,p,k);
  else sprite(ctx,cam,art.sheet,o,p,k);
  ctx.restore();
 }
}
export function streetStarter(ctx,atlas,cam,lanes){
 const p=projectGround(cam,0,3.5);if(!p||p.depth<=3.25)return;
 const ht=cam.focalY*1.8/p.depth,wd=ht*atlas.starter.width/atlas.starter.height;
 const x=p.x-wd/2,y=p.y-ht;
 ctx.save();ctx.globalAlpha=smooth((p.depth-3.25)/2.25);
 glow(ctx,p.x,p.y,wd*.59,ht*.06,'#01030aed');
 ctx.drawImage(atlas.starter,x,y,wd,ht);
 if(lanes.some(l=>l.tree?.green)){
  ctx.globalCompositeOperation='lighter';
  const tx=x+wd*.43,ty=y+ht*.235;
  glow(ctx,tx,ty,wd*.95,wd*.95,'#ffcb5877');
  glow(ctx,tx,ty,wd*.36,wd*.36,'#fff8bdee');
  glow(ctx,tx,ty,wd*.16,wd*.16,'#fffef7');
  ctx.fillStyle='#fffced';ctx.beginPath();ctx.arc(tx,ty,wd*.049,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();
}
export function nightLight(ctx,cam,id){
 const {w,h,horizon}=cam;
 const light=ctx.createLinearGradient(0,horizon*.42,0,h);
 light.addColorStop(0,'#0a1c3700');light.addColorStop(.55,'#07173833');light.addColorStop(1,'#030b235c');
 ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
 if(id==='maccas'){
  const z=firstLamp+Math.round((cam.cameraM+4-firstLamp)/lampSpacing)*lampSpacing;
  const a=smooth(1-Math.abs(cam.cameraM+4-z)/16);
  if(z>=firstLamp&&a>0){
   ctx.save();ctx.globalAlpha=a;
   glow(ctx,cam.x+lampSide(z)*cam.fx*.75,h*.44,cam.fx*1.03,h*.85,'#ffac503d');ctx.restore();
  }
 }
}
