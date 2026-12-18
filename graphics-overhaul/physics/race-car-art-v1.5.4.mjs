// Original MMC racing poses, calibrated in each half of the approved
// 2172×724 transparent generated atlas. No mirrored vehicle bodies.
const models={
 '01':{width:1.84,length:4.89,close:[
  {b:[4,64,964,707],t:[[211,678,100,'rearLeft'],[715,707,130,'rearRight'],[929,565,30,'frontRight']],r:[[783,521,29,102,'rearRight'],[951,481,8,46,'frontRight']]},
  {b:[121,64,1084,707],t:[[877,678,100,'rearRight'],[370,707,130,'rearLeft'],[160,565,30,'frontLeft']],r:[[302,521,29,102,'rearLeft'],[134,481,8,46,'frontLeft']]}],
 far:[
  {b:[73,106,944,663],t:[[151,663,54,'rearLeft'],[803,663,57,'rearRight'],[893,646,31,'frontRight']],r:[[851,536,12,76,'rearRight'],[930,539,6,54,'frontRight']]},
  {b:[143,106,1014,663],t:[[933,663,54,'rearRight'],[280,663,57,'rearLeft'],[180,646,31,'frontLeft']],r:[[233,536,12,76,'rearLeft'],[156,539,6,54,'frontLeft']]}]},
 '02':{width:1.61,length:4.23,close:[
  {b:[2,59,973,694],t:[[210,679,100,'rearLeft'],[714,694,105,'rearRight'],[928,581,30,'frontRight']],r:[[765,533,24,90,'rearRight'],[950,497,7,42,'frontRight']]},
  {b:[113,60,1085,694],t:[[875,679,100,'rearRight'],[372,694,105,'rearLeft'],[151,581,30,'frontLeft']],r:[[320,533,24,90,'rearLeft'],[135,497,7,42,'frontLeft']]}],
 far:[
  {b:[149,108,923,673],t:[[249,673,55,'rearLeft'],[797,673,54,'rearRight'],[888,657,28,'frontRight']],r:[[845,550,8,68,'rearRight'],[909,550,5,48,'frontRight']]},
  {b:[164,108,938,673],t:[[837,673,55,'rearRight'],[282,673,54,'rearLeft'],[197,657,28,'frontLeft']],r:[[243,550,8,68,'rearLeft'],[177,550,5,48,'frontLeft']]}]},
 '03':{width:1.62,length:4.10,close:[
  {b:[9,47,978,692],t:[[180,682,100,'rearLeft'],[715,692,125,'rearRight'],[936,587,31,'frontRight']],r:[[783,541,24,85,'rearRight'],[958,509,7,41,'frontRight']]},
  {b:[104,48,1078,693],t:[[906,682,100,'rearRight'],[370,693,125,'rearLeft'],[141,587,31,'frontLeft']],r:[[294,541,24,85,'rearLeft'],[121,509,7,41,'frontLeft']]}],
 far:[
  {b:[195,66,952,666],t:[[265,666,55,'rearLeft'],[816,666,57,'rearRight'],[914,644,28,'frontRight']],r:[[864,535,9,70,'rearRight'],[939,535,5,49,'frontRight']]},
  {b:[135,66,891,666],t:[[818,666,55,'rearRight'],[276,666,57,'rearLeft'],[169,644,28,'frontLeft']],r:[[222,535,9,70,'rearLeft'],[148,535,5,49,'frontLeft']]}]}
};
export const raceModelDimensions=Object.freeze(Object.fromEntries(Object.entries(models).map(([id,v])=>[id,{width:v.width,length:v.length}])));
function makeCanvas(w,h){const cv=document.createElement('canvas');cv.width=w;cv.height=h;return cv;}
function ellipseInside(x,y,cx,cy,rx,ry){return ((x-cx)/rx)**2+((y-cy)/ry)**2<=1;}
// Calibrated individual contact points; tyre patches share exactly the
// original silhouette's ground contact instead of anchoring its image box.
export function racePoseGeometry(modelId,pose,lane){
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
function preparePose(sheet,modelId,pose,lane){
 const g=racePoseGeometry(modelId,pose,lane);
 const width=1086,height=724,base=makeCanvas(width,height),ctx=base.getContext('2d',{willReadFrequently:true});
 ctx.drawImage(sheet,lane==='left'?0:1086,0,width,height,0,0,width,height);
 tintNight(ctx,width,height);
 const data=ctx.getImageData(0,0,width,height),pixels=data.data;
 const tyre=makeCanvas(width,height),tc=tyre.getContext('2d',{willReadFrequently:true}),td=tc.getImageData(0,0,width,height);
 // Extract the actual image texture of each visible rim, then remove the
 // animated ellipse from the fixed body/tyre images. No duplicate baked
 // rim remains below the rotating factory face.
 const rims=g.r.map(([x,y,rx,ry,wheelId])=>{
  const cv=makeCanvas(rx*2,ry*2),rc=cv.getContext('2d');
  rc.drawImage(base,x-rx,y-ry,rx*2,ry*2,0,0,rx*2,ry*2);
  return {x,y,rx,ry,wheelId,image:cv};
 });
 const mask=new Uint8Array(width*height);
 // Use exact pixel ownership in the rear wheel openings and rubber bands
 // rather than alpha-blending two copies of a wheel. Preserve silhouettes.
 for(let y=g.b[1];y<g.b[3];y++)for(let x=g.b[0];x<g.b[2];x++){
  const i=(y*width+x)*4;if(pixels[i+3]===0)continue;
  const r=pixels[i],gg=pixels[i+1],b=pixels[i+2];
  if(rims.some(v=>ellipseInside(x+.5,y+.5,v.x,v.y,v.rx,v.ry))){pixels[i+3]=0;continue;}
  const onTyre=g.t.some(([wx,wy,wr])=>Math.abs(x-wx)<wr*1.18&&y>=wy-(pose==='close'?wr*2.7:wr*2.5)&&y<=wy+1&&Math.max(r,gg,b)<94&&Math.max(r,gg,b)-Math.min(r,gg,b)<25);
  if(onTyre){td.data.set(pixels.subarray(i,i+4),i);pixels[i+3]=0;continue;}
  mask[y*width+x]=Math.round(255*paintWeight(modelId,pose,lane,x,y,r,gg,b));
 }
 ctx.putImageData(data,0,0);tc.putImageData(td,0,0);
 return {geometry:g,body:base,tyre,rims,mask,painted:new Map()};
}
export async function loadRaceCars(load,root){
 const ids=Object.keys(models);
 const sheets=await Promise.all(ids.flatMap(id=>['close','far'].map(p=>load(root+id+'-'+p+'.webp'))));
 return Object.fromEntries(ids.map((id,i)=>{
  const poses={};for(const [j,p] of ['close','far'].entries()){
   const im=sheets[i*2+j];if(im.width!==2172||im.height!==724)throw Error('Unexpected race sprite dimensions for '+id+' '+p);
   poses[p]=Object.fromEntries(['left','right'].map(lane=>[lane,preparePose(im,id,p,lane)]));
  }return [id,poses];
 }));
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
export function drawRacePose(ctx,pose,lane){
 ctx.drawImage(paintedBody(pose,lane.paint),0,0);
 ctx.drawImage(pose.tyre,0,0);
 for(const {x,y,rx,ry,wheelId,image} of pose.rims){
  const angle=(lane.laneId==='left'?1:-1)*(lane.wheelRotation?.[wheelId]??0);
  ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.clip();
  // Normalise the original ellipsoidal face to a unit circle before
  // rotating, then project it back through the original wheel ellipse.
  ctx.rotate(angle);ctx.drawImage(image,-1,-1,2,2);ctx.restore();
 }
 // Low-contrast moving bands on the exposed rear tread. The geometry is
 // inside the measured bottom of the tyre, not on the painted fender.
 for(const [x,y,rx,wheelId] of pose.geometry.t){
  const angle=lane.wheelRotation?.[wheelId]??0,phase=((angle*11)%8+8)%8;
  if(Math.abs(lane.speedMps??0)<.15)continue;
  ctx.save();ctx.beginPath();ctx.ellipse(x,y-15,rx*.44,9,0,0,Math.PI*2);ctx.clip();
  ctx.strokeStyle='rgba(5,8,12,.19)';ctx.lineWidth=1.25;
  for(let step=-24+phase;step<0;step+=8){ctx.beginPath();ctx.moveTo(x-rx*.46,y+step);ctx.lineTo(x+rx*.46,y+step+2);ctx.stroke();}
  ctx.restore();
 }
}
