import {roster,byId} from './showroom-v1.15.0.mjs';
import {racePose} from './vehicle-art-v1.15.0.mjs';
import {interceptorView,drawInterceptor} from './interceptor-v1.10.6.mjs';
// Original MMC racing poses, calibrated in each half of the approved
// 2172×724 transparent generated atlas. No mirrored vehicle bodies.
const models={
 '01':{width:1.84,length:4.89,close:[
  {b:[4,64,964,707],t:[[211,678,100,'rearLeft'],[715,707,130,'rearRight'],[929,565,30,'frontRight']],r:[[787,521,33,118,'rearRight'],[952,489,8.7,54,'frontRight']]},
  {b:[121,64,1084,707],t:[[877,678,100,'rearRight'],[370,707,130,'rearLeft'],[160,565,30,'frontLeft']],r:[[300,521,33,118,'rearLeft'],[134,489,8.7,54,'frontLeft']]}],
 far:[
  {b:[73,106,944,663],t:[[151,663,54,'rearLeft'],[803,663,57,'rearRight'],[893,646,31,'frontRight']],r:[[852,536,12.5,87,'rearRight'],[931,543,7.5,70,'frontRight']]},
  {b:[143,106,1014,663],t:[[933,663,54,'rearRight'],[280,663,57,'rearLeft'],[180,646,31,'frontLeft']],r:[[234,536,12.5,87,'rearLeft'],[155,543,7.5,70,'frontLeft']]}]},
 '02':{width:1.61,length:4.23,close:[
  {b:[2,59,973,694],t:[[210,679,100,'rearLeft'],[714,694,105,'rearRight'],[928,581,30,'frontRight']],r:[[769,533,28,105,'rearRight'],[951,500,10,54,'frontRight']]},
  {b:[113,60,1085,694],t:[[875,679,100,'rearRight'],[372,694,105,'rearLeft'],[151,581,30,'frontLeft']],r:[[319,533,28,105,'rearLeft'],[136,500,10,54,'frontLeft']]}],
 far:[
  {b:[149,108,923,673],t:[[249,673,55,'rearLeft'],[797,673,54,'rearRight'],[888,657,28,'frontRight']],r:[[844,553,9.5,83,'rearRight'],[909,548,7,75,'frontRight']]},
  {b:[164,108,938,673],t:[[837,673,55,'rearRight'],[282,673,54,'rearLeft'],[197,657,28,'frontLeft']],r:[[242,553,9.5,83,'rearLeft'],[176,548,7,75,'frontLeft']]}]},
 '03':{width:1.62,length:4.10,close:[
  {b:[9,47,978,692],t:[[180,682,100,'rearLeft'],[715,692,125,'rearRight'],[936,587,31,'frontRight']],r:[[788,544,26,101,'rearRight'],[961,504,10,56,'frontRight']]},
  {b:[104,48,1078,693],t:[[906,682,100,'rearRight'],[370,693,125,'rearLeft'],[141,587,31,'frontLeft']],r:[[298,544,26,101,'rearLeft'],[122,504,10,56,'frontLeft']]}],
 far:[
  {b:[195,66,952,666],t:[[265,666,55,'rearLeft'],[816,666,57,'rearRight'],[914,644,28,'frontRight']],r:[[864,536,10.5,91,'rearRight'],[939,529,6.5,81,'frontRight']]},
  {b:[135,66,891,666],t:[[818,666,55,'rearRight'],[276,666,57,'rearLeft'],[169,644,28,'frontLeft']],r:[[222,536,10.5,91,'rearLeft'],[148,529,6.5,81,'frontLeft']]}]}
};
export const raceModelDimensions=Object.freeze(Object.fromEntries([...Object.entries(models),...roster.map(c=>[c.id,c.chassis.dimensionsM])].map(([id,v])=>[id,{width:v.width,length:v.length}])));
function makeCanvas(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv;}
function ellipseInside(x,y,cx,cy,rx,ry){return ((x-cx)/rx)**2+((y-cy)/ry)**2<=1;}
// Calibrated individual contact points; tyre patches share exactly the
// original silhouette's ground contact instead of anchoring its image box.
export function racePoseGeometry(modelId,pose,lane){
 if(byId[modelId])return racePose(byId[modelId],pose,lane).geometry;
 const g=models[modelId]?.[pose]?.[lane==='left'?0:1];if(!g)throw Error('Unknown race art pose');
 const [left,top,right,bottom]=g.b;
 return {...g,width:right-left,height:bottom-top,anchorX:(g.t[0][0]+g.t[1][0])/2,anchorY:(g.t[0][1]+g.t[1][1])/2};
}
function tintNight(ctx,w,h){
 ctx.globalCompositeOperation='source-atop';
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'rgba(14,31,58,.10)');g.addColorStop(.65,'rgba(11,26,48,.13)');g.addColorStop(1,'rgba(0,9,22,.25)');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);ctx.globalCompositeOperation='source-over';
}
function paintWeight(id,pose,lane,x,y,r,g,b){
 // Conservative body-panel mask: reject dark tyres/trim, blue glass,
 // saturated lights, and rear fascia badge/plate/lamp band.
 const lo=Math.min(r,g,b),hi=Math.max(r,g,b),mirror=lane==='left'?x:1086-x;
 if(lo<69||hi-lo>38||b>r+13||g>r+18||y<150)return 0;
 if(pose==='close'&&mirror<735&&y<340)return 0;
 if(pose==='far'&&mirror<880&&y<445)return 0;
 if(id==='02'&&y>375&&y<485&&mirror<720)return 0;
 return Math.min(1,(lo-69)/35);
}
// One stock section width / rolling diameter per car, as in the offline build.
// The KE70 uses the game's estimate. Do not use the oversized art extraction
// windows (wr) as actual tyre widths.
const stockRatio={
 '01':205/(15*25.4+2*205*.65),
 '02':155/(13*25.4+2*155*.80),
 '03':175/(13*25.4+2*175*.70)
};
// Per-pose underside cut lines (outer rear, visible rear, front) and outer
// rear face centre for the wheel hidden by the bumper, in source pixels.
const underside={
 close:{'01':[619,623,551,161,155],'02':[600,605,546,154,154],'03':[615,624,566,119,120]},
 far:{'01':[600,600,646,105,105],'02':[605,605,657,202,201],'03':[609,609,644,222,221]}
};
function fitStockTyres(id,pose,lane,g,wheels){
 const sign=lane==='left'?1:-1,limits=underside[pose][id],rear=wheels[1].face;
 const clip=new Path2D();clip.rect(0,0,1086,724);
 const t=wheels.map((v,i)=>{
  const {wx,wy,wheelId,face:f}=v;
  const dir=i===0?sign:-sign;
  const x=f?.x??(sign===1?limits[3]:1086-limits[4]);
  const ry=f?.ry??(rear.ry+wy-wheels[1].wy);
  const rx=f?.rx??ry*rear.rx/rear.ry;
  // Scale both axles by the local wheel diameter and project across the
  // axle. The curved sidewall adds silhouette width above the contact.
  const section=2*ry*stockRatio[id]*Math.sqrt(1-(rx/ry)**2);
  // The inboard shoulder crosses both the tread mask and a few baked
  // underbody pixels. Clip the assembled pose so no sliver is left behind.
  // Distant front treads are already occluded by the rear wheels.
  const y0=limits[i];
  if(y0<wy){
   const end=i===2?x+dir*75:wx+dir*(v.wr*1.35);
   // Follow the sill's slope where it meets the front tread.
   const sill={'01':896,'02':886,'03':892}[id];
   const top=i===2?(sign===1?sill:1086-sill):end;
   // A dark return along the inside shoulder keeps the trimmed edge
   // rounded in strong daylight. The wheel face and arch stay untouched.
   v.shoulder={start:x+dir*section*.76-v.left,end:x+dir*(section+rx)-v.left,y:y0-v.top};
   clip.moveTo(top,y0);
   for(let y=i===2?y0-4:y0;y<=wy;y++){
    const side=rx*Math.sqrt(Math.max(0,1-((y-wy+ry)/ry)**2));
    clip.lineTo(x+dir*(section+side),y);
   }
   clip.lineTo(x+dir*section,wy+3);clip.lineTo(end,wy+3);
   if(i===2)clip.lineTo(end,y0+8);
   clip.closePath();
  }
  // Keep the front timing reference and the car transform fixed.
  return [i===2?wx:x+dir*section/2,wy,section*.6,wheelId];
 });
 return {...g,t,clip};
}
export function tyreGeometry(sprite,lane){
 const stock=sprite.stock;
 return stock?.t.every(([,,,key])=>(lane.wheelContacts?.[key]?.treadPattern??'street')==='street')
  ?stock:sprite.geometry;
}
function preparePose(sheet,modelId,pose,lane){
 const g=racePoseGeometry(modelId,pose,lane);
 const width=1086,height=724,base=makeCanvas(width,height),ctx=base.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(sheet,lane==='left'?0:1086,0,width,height,0,0,width,height);
 tintNight(ctx,width,height);
 const data=ctx.getImageData(0,0,width,height),pixels=data.data;
 // One assembly per visible tyre, including the outer rear tread-only
 // view. Pixel ownership is exclusive and fixed to the factory wheel arch.
 const wheels=g.t.map(([wx,wy,wr,wheelId])=>{
  const rim=g.r.find(r=>r[4]===wheelId);
  const face=rim?{x:rim[0],y:rim[1],rx:rim[2]*(wy-rim[1])/rim[3],ry:wy-rim[1],rimRx:rim[2],rimRy:rim[3]}:null;
  const left=Math.max(0,Math.floor(Math.min(wx-wr*1.18,face?face.x-face.rx:wx))),top=Math.max(0,Math.floor(Math.min(wy-wr*2.7,face?face.y-face.ry:wy)));
  const right=Math.min(width,Math.ceil(Math.max(wx+wr*1.18,face?face.x+face.rx:wx))),bottom=Math.min(height,Math.ceil(wy+2));
  const w=right-left,h=bottom-top,barrel=makeCanvas(w,h),faceMask=makeCanvas(w,h),barrelMask=makeCanvas(w,h);
  const empty=cv=>cv.getContext('2d').getImageData(0,0,w,h);
  return {wx,wy,wr,wheelId,face,left,top,w,h,barrel,faceMask,barrelMask,bd:empty(barrel),fd:empty(faceMask),md:empty(barrelMask),buffer:makeCanvas(w,h),faceBuffer:makeCanvas(w,h)};
 });
 // Measured underside boundaries for each model/pose. Keep the tread
 // behind the bumper, not on its dark painted surfaces and exhaust.
 const treadTop={close:{'01':[597,602,536],'02':[552,537,549],'03':[597,593,553]},far:{'01':[579,579,596],'02':[553,555,605],'03':[581,588,593]}}[pose][modelId];
 const mask=new Uint8Array(width*height);
 for(let y=g.b[1];y<=Math.min(height-1,g.b[3]);y++)for(let x=g.b[0];x<=Math.min(width-1,g.b[2]);x++){
  const i=(y*width+x)*4;if(pixels[i+3]===0)continue;
  const r=pixels[i],gg=pixels[i+1],b=pixels[i+2],neutral=Math.max(r,gg,b)<108&&Math.max(r,gg,b)-Math.min(r,gg,b)<31;
  let owner=null,inFace=false,best=Infinity;
  for(const v of wheels){
   if(x<v.left||x>=v.left+v.w||y<v.top||y>=v.top+v.h)continue;
   const f=v.face,face=f&&ellipseInside(x+.5,y+.5,f.x,f.y,f.rx,f.ry);
   const hub=f&&ellipseInside(x+.5,y+.5,f.x,f.y,f.rimRx*1.05,f.rimRy*1.05);
   const idx=wheels.indexOf(v),bottomBand=y>=treadTop[idx]&&Math.abs(x-v.wx)<v.wr*1.07&&y<=v.wy+1;
   const shoulder=f&&ellipseInside(x+.5,y+.5,f.x+(lane==='left'?-1:1)*f.rx*.14,f.y,f.rx*1.12,f.ry*.98);
   const tread=bottomBand||shoulder;
   if(!hub&&!(neutral&&(face||tread)))continue;
   const score=hub?-1:face?0:Math.abs(x-v.wx)/v.wr+Math.abs(y-v.wy)/(v.wr*3);
   if(score<best){owner=v;inFace=!!face;best=score;}
  }
  if(owner){
   const j=((y-owner.top)*owner.w+x-owner.left)*4,alpha=pixels[i+3];
   (inFace?owner.fd:owner.md).data[j+3]=alpha;
   // Discard the old baked face before assembling the fixed rubber and new steel wheel.
   if(best===-1)owner.bd.data.set([19,20,23,alpha],j);
   else owner.bd.data.set(pixels.subarray(i,i+4),j);
   pixels[i+3]=0;continue;
  }
  mask[y*width+x]=Math.round(255*paintWeight(modelId,pose,lane,x,y,r,gg,b));
 }
 for(const v of wheels){
  v.barrel.getContext('2d').putImageData(v.bd,0,0);v.faceMask.getContext('2d').putImageData(v.fd,0,0);v.barrelMask.getContext('2d').putImageData(v.md,0,0);
  if(v.face)v.view=interceptorView(v.face.rimRx/v.face.rimRy);
  delete v.bd;delete v.fd;delete v.md;
 }
 ctx.putImageData(data,0,0);
 return {geometry:g,stock:fitStockTyres(modelId,pose,lane,g,wheels),body:base,wheels,mask,painted:new Map()};
}
export async function loadRaceCars(load,root){
 const ids=Object.keys(models);
 const sheets=await Promise.all(ids.flatMap(id=>['close','far'].map(p=>load(root+id+'-'+p+'.webp'))));
 const cars=Object.fromEntries(ids.map((id,i)=>{
  const poses={};for(const [j,p] of ['close','far'].entries()){
   const im=sheets[i*2+j];if(im.width!==2172||im.height!==724)throw Error('Unexpected race sprite dimensions for '+id+' '+p);
   poses[p]=Object.fromEntries(['left','right'].map(lane=>[lane,preparePose(im,id,p,lane)]));
  }return [id,poses];
 }));
 for(const c of roster){
  cars[c.id]={};
  for(const view of ['close','far'])cars[c.id][view]={left:racePose(c,view,'left'),right:racePose(c,view,'right')};
 }
 return cars;
}
function paintedBody(pose,paint){
 if(typeof paint!=='string'||!/^#[0-9a-f]{6}$/i.test(paint))return pose.body;
 const c=paint.toLowerCase();if(pose.painted.has(c))return pose.painted.get(c);
 const color=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
 const cv=makeCanvas(pose.body.width,pose.body.height),cx=cv.getContext('2d',{willReadFrequently:true});cx.drawImage(pose.body,0,0);
 const img=cx.getImageData(0,0,cv.width,cv.height),d=img.data;
 for(let j=0;j<pose.mask.length;j++){const weight=pose.mask[j]/255;if(!weight)continue;const i=j*4,l=(d[i]*.2126+d[i+1]*.7152+d[i+2]*.0722)/255;
  for(let k=0;k<3;k++)d[i+k]=Math.max(0,Math.min(255,d[i+k]*(1-weight)+Math.min(255,(color[k]*l*1.26+23*l**3))*weight));
 }cx.putImageData(img,0,0);
 if(pose.painted.size>=4)pose.painted.delete(pose.painted.keys().next().value);
 pose.painted.set(c,cv);return cv;
}
export function drawRacePose(ctx,pose,lane,geometry=tyreGeometry(pose,lane)){
 if(pose.render)return pose.render(ctx,lane);
 if(geometry.clip){ctx.save();ctx.clip(geometry.clip,'evenodd');}
 ctx.drawImage(paintedBody(pose,lane.paint),0,0);
 for(const v of pose.wheels){
  const angle=(lane.laneId==='left'?1:-1)*(lane.wheelRotation?.[v.wheelId]??0);
  const pattern=lane.wheelContacts?.[v.wheelId]?.treadPattern??'street',c=v.buffer.getContext('2d');
  c.clearRect(0,0,v.w,v.h);c.drawImage(v.barrel,0,0);
  // Roll a complete tread surface through its fixed visibility mask. In
  // place burnouts and reverse use the same physical angular displacement.
  const pitch=Math.max(4,v.wr*(pattern==='drag-radial'?.23:.13)),phase=((angle*pitch*2.4)%pitch+pitch)%pitch;
  if(pattern!=='slick'){
   c.strokeStyle='rgba(125,133,144,.15)';c.lineWidth=Math.max(1,v.wr*.016);
   for(let y=-pitch+phase;y<v.h+pitch;y+=pitch){
    c.beginPath();
    if(pattern==='drag-radial'){
     c.moveTo(0,y);c.lineTo(v.w*.22,y+pitch*.32);c.moveTo(v.w*.70,y-pitch*.32);c.lineTo(v.w,y);
    }else{
     c.moveTo(0,y);c.lineTo(v.w*.28,y+pitch*.28);c.lineTo(v.w*.52,y-pitch*.12);c.lineTo(v.w*.75,y+pitch*.18);c.lineTo(v.w,y);
    }c.stroke();
   }
  }else{
   c.strokeStyle='rgba(126,132,141,.10)';c.lineWidth=1;
   for(let y=-pitch+phase;y<v.h;y+=pitch*2){c.beginPath();c.moveTo(0,y);c.lineTo(v.w,y+2);c.stroke();}
  }
  c.globalCompositeOperation='destination-in';c.drawImage(v.barrelMask,0,0);c.globalCompositeOperation='source-over';
  if(v.face){
   const f=v.face,a=v.faceBuffer.getContext('2d');a.clearRect(0,0,v.w,v.h);
   a.drawImage(v.barrel,0,0);
   drawInterceptor(a,v.view,f.x-v.left,f.y-v.top,f.rimRx,f.rimRy,angle,
    lane.wheelAngularSpeed?.[v.wheelId],lane.laneId==='left'?1:-1);
   a.globalCompositeOperation='destination-in';a.drawImage(v.faceMask,0,0);a.globalCompositeOperation='source-over';c.drawImage(v.faceBuffer,0,0);
  }
  if(geometry.clip&&v.shoulder){
   const {start,end,y}=v.shoulder;
   const shade=c.createLinearGradient(start,0,end,0);
   shade.addColorStop(0,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.85)');
   c.globalCompositeOperation='source-atop';c.fillStyle=shade;c.fillRect(start,y,end-start,v.h-y);
   c.globalCompositeOperation='source-over';
  }
  ctx.drawImage(v.buffer,v.left,v.top);
 }
 if(geometry.clip)ctx.restore();
}
