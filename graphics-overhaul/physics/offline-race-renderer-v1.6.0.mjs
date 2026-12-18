import {drawStagingPositionOverlay} from './staging-position-overlay.mjs';
import {loadRaceCars,drawRacePose,raceModelDimensions} from './race-car-art-v1.5.8.mjs';
const A='graphics-overhaul/assets/';
const load=url=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Missing race artwork: '+url));im.src=url;});
function crop(im,rect,checker=false){
 const cv=document.createElement('canvas');cv.width=rect[2];cv.height=rect[3];const ctx=cv.getContext('2d',{willReadFrequently:checker});ctx.drawImage(im,...rect,0,0,cv.width,cv.height);
 if(checker){
  const w=cv.width,h=cv.height,img=ctx.getImageData(0,0,w,h),a=img.data,seen=new Uint8Array(w*h),q=[];
  const add=i=>{if(i<0||i>=w*h||seen[i])return;seen[i]=1;const j=i*4,lo=Math.min(a[j],a[j+1],a[j+2]),hi=Math.max(a[j],a[j+1],a[j+2]);if(lo>=216&&hi-lo<=17||a[j+3]===0)q.push(i);};
  for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
  for(let n=0;n<q.length;n++){const i=q[n],x=i%w,y=Math.floor(i/w);a[i*4+3]=0;if(x)add(i-1);if(x<w-1)add(i+1);if(y)add(i-w);if(y<h-1)add(i+w);}
  ctx.putImageData(img,0,0);
 }
 return cv;
}
// Runtime texture/sprite extraction from approved track artwork.
function prop(im,rect,outline=null,keySky=false){
 const cv=crop(im,rect),ctx=cv.getContext('2d',{willReadFrequently:keySky});
 if(outline){ctx.globalCompositeOperation='destination-in';ctx.beginPath();ctx.moveTo(...outline[0]);for(const p of outline.slice(1))ctx.lineTo(...p);ctx.closePath();ctx.fill();ctx.globalCompositeOperation='source-over';}
 if(keySky){
  const img=ctx.getImageData(0,0,cv.width,cv.height),d=img.data;
  for(let i=0;i<d.length;i+=4){
   const b=d[i+2],r=d[i],g=d[i+1],x=(i/4)%cv.width,y=Math.floor(i/4/cv.width);
   // Reject blue sky including dark blue pixels, and soften the atlas edges.
   const sky=clamp((b-g+1)/10,0,1)*clamp((b-r+2)/12,0,1);
   const edge=clamp(Math.min(x,cv.width-1-x,y)/12,0,1);
   const lamp=Math.min(r,g,b)>140&&Math.max(r,g,b)-Math.min(r,g,b)<26;
   d[i+3]*=(1-sky)*edge*(lamp?0:1);
  }
  ctx.putImageData(img,0,0);
 }
 return cv;
}
function trackTextures(staging,downtrack,sand){
 return {
  sky:crop(sand,[520,0,360,390]),
  asphalt:crop(downtrack,[105,680,480,225]),
  sand:crop(sand,[735,632,260,21]),
  verge:crop(sand,[50,612,250,14]),
  trees:[
   prop(sand,[0,0,251,578],[[0,0],[251,0],[251,125],[213,180],[150,188],[105,250],[94,330],[75,430],[55,578],[0,578]],true),
   prop(sand,[245,238,193,354],[[12,14],[42,1],[104,1],[158,12],[190,41],[190,101],[148,124],[135,152],[109,179],[96,231],[100,354],[56,354],[66,226],[70,180],[36,143],[6,111],[2,58]],true),
   prop(sand,[458,403,122,188],[[0,36],[16,8],[48,0],[83,4],[116,28],[119,88],[89,113],[78,188],[38,188],[39,125],[0,91]],true)
  ],
  tower:prop(staging,[0,211,362,377],[[0,48],[229,5],[362,131],[341,144],[335,377],[0,377]]),
  stands:prop(staging,[995,416,405,176],[[1,172],[23,119],[69,77],[112,51],[248,16],[405,0],[405,176]])
 };
}
export async function loadOfflineRaceArt(){
 const [staging,downtrack,sand,cars,starter]=await Promise.all([
  ...['staging-night','downtrack-night','sandtrap-night'].map(x=>load(A+'locations/racetrack/'+x+'.webp')),
  loadRaceCars(load,A+'starter-cars/race-v1.5.4/'),load(A+'locations/cash-days/starter.webp')]);
 return {staging,downtrack,sand,cars,starter,trackArt:trackTextures(staging,downtrack,sand)};
}
function cover(ctx,im,w,h){const scale=Math.max(w/im.width,h/im.height),iw=im.width*scale,ih=im.height*scale;ctx.drawImage(im,(w-iw)/2,(h-ih)/2,iw,ih);}
function txt(ctx,t,x,y,size=24,color='#edf4ff',align='left',bold=true){
 ctx.font=(bold?'700 ':'400 ')+size+'px Arial,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.shadowColor='#000';ctx.shadowBlur=4;ctx.fillText(t,x,y);ctx.shadowBlur=0;
}
function panel(ctx,x,y,w,h,fill='rgba(12,23,36,.84)'){
 ctx.fillStyle=fill;ctx.fillRect(x,y,w,h);ctx.strokeStyle='#8099ac';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-1,h-1);
}
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
function disk(ctx,x,y,r,lit,color){
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=lit?color:'#282d31';ctx.shadowBlur=lit?18:0;ctx.shadowColor=color;ctx.fill();ctx.shadowBlur=0;ctx.strokeStyle='#9a8f70';ctx.lineWidth=2;ctx.stroke();
}
function tree(ctx,lanes,w,h){
 const x=w/2,y=h*.115,ys=[25,51,91,126,161,200,237],names=['PRE','STAGE'];
 panel(ctx,x-64,y-8,128,270,'rgba(17,25,30,.9)');ctx.fillStyle='#8b9393';ctx.fillRect(x-4,y+6,8,240);
 for(let j=0;j<2;j++){
  const l=lanes.find(v=>v.laneId===(j?'right':'left')),s=l?.tree??{},dx=j?34:-34;
  [s.preStage,s.stage,...(s.amber??[false,false,false]),s.green,s.red].forEach((lit,i)=>disk(ctx,x+dx,y+ys[i],i<2?8:13,lit,i<5?'#ffc64b':i===5?'#45f18a':'#f04d48'));
 }
 txt(ctx,names[0],x,y+20,9,'#cbd3da','center');txt(ctx,names[1],x,y+47,9,'#cbd3da','center');
}
export const FOLLOW_DEPTH=3.2;
const mod=(n,d)=>((n%d)+d)%d;
// One shared ground plane for cars, tyres, track markings and scenery.
// Camera follows the actual longitudinal position, never timed distance.
export function raceCamera(follow,w,h){
 return {w,h,x:w/2,horizon:h*.64,cameraM:follow.distanceM-FOLLOW_DEPTH,fx:w*.63,fy:w*.63*.61,focalY:w*.63};
}
export function projectGround(cam,lateralM,worldM){
 const depth=worldM-cam.cameraM;
 if(depth<=.35)return null;
 return {x:cam.x+cam.fx*lateralM/depth,y:cam.horizon+cam.fy/depth,depth,scale:FOLLOW_DEPTH/depth};
}
export function projectRaceCar(cam,lane){
 const p=projectGround(cam,lane.lateralM,lane.distanceM);if(!p)return null;
 if(p.scale<.012||p.y>cam.h*1.035)return null;
 const d=raceModelDimensions[lane.modelId];if(!d)return null;
 // Lane-normal width is fixed at a given depth. Actual lateral motion
 // translates the sprite, rather than repeatedly stretching its body.
 const absX=2,half=d.width/2;
 // Continuous projected width from real-world model dimensions. A
 // close sprite naturally crops the outside rear corner, as approved.
 const sw=cam.fx*((absX+half)/p.depth-Math.max(0,absX-half)/(p.depth+d.length));
 if(p.x+sw<0||p.x-sw>cam.w)return null;
 return {...p,sw,pose:p.depth<7.6?'close':'far'};
}
function shadow(ctx,x,y,rx,ry,alpha){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);const grad=ctx.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,'rgba(0,0,0,'+alpha+')');grad.addColorStop(.55,'rgba(0,0,0,'+alpha*.75+')');grad.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
// Restore the approved original camera and independently drawn sprite
// shape. A 2D artwork's three contacts cannot be forced onto arbitrary
// perspective coordinates without deforming the body. Anchor its visible
// front contact to the actual timing geometry; keep the rear contacts and
// shadows at the artwork's own measured positions. No yaw/roll/heave
// mixing or per-frame affine shear is allowed.
export function stableSpriteTransform(cam,lane,g,p){
 const k=p.sw/g.width,[fx,fy,,id]=g.t[2],front=lane.wheelContacts?.[id];
 const target=front&&projectGround(cam,front.lateralM,front.distanceM);
 if(!target)return [k,0,0,k,p.x-k*g.anchorX,p.y-k*g.anchorY];
 // Genuine front lift, when calculated by the suspension, is a rigid
 // rotation about the rear, not an arbitrary body shape change.
 const lift=Math.max(0,front.liftM??0)*cam.focalY/target.depth;
 const run=k*(fx-g.anchorX),angle=lift>.5?clamp(-Math.sign(run)*Math.atan2(lift,Math.abs(run)),-.32,.32):0;
 const a=k*Math.cos(angle),b=k*Math.sin(angle);
 return [a,b,-b,a,target.x-a*fx+b*fy,target.y-lift-b*fx-a*fy];
}
function mapSprite(m,x,y){return {x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]};}
export function visibleTyreContacts(cam,lane,g,p,m=stableSpriteTransform(cam,lane,g,p)){
 return Object.fromEntries(g.t.map(([x,y,rx,id])=>{
  const point=mapSprite(m,x,y),real=lane.wheelContacts?.[id],ground=real&&projectGround(cam,real.lateralM,real.distanceM);
  // A genuinely lifted tyre has its shadow on the ground. Otherwise
  // shadow follows the measured artwork contact, not a mismatched axle.
  return [id,{x:point.x,y:point.y+(real?.liftM??0)*(ground?cam.focalY/ground.depth:0),rx,point}];
 }));
}
function carSprite(ctx,atlas,lane,cam){
 const p=projectRaceCar(cam,lane);if(!p)return null;
 const sprite=atlas.cars[lane.modelId]?.[p.pose]?.[lane.laneId];if(!sprite)return null;
 const g=sprite.geometry,m=stableSpriteTransform(cam,lane,g,p),contacts=visibleTyreContacts(cam,lane,g,p,m);
 const k=p.sw/g.width,center=mapSprite(m,g.anchorX,g.anchorY);
 shadow(ctx,center.x,center.y-28*k,g.width*.48*k,65*k,.78);
 for(const {x,y,rx} of Object.values(contacts)){
  shadow(ctx,x,y+1,rx*.82*k,13*k,.93);shadow(ctx,x,y,rx*.56*k,5*k,.98);
 }
 ctx.save();ctx.transform(...m);drawRacePose(ctx,sprite,lane);ctx.restore();
 return contacts;
}
export function timingLines(track,lanes){
 const lane=lanes.find(l=>Number.isFinite(l.preStageM)&&Number.isFinite(l.stageM));
 return [{worldM:lane?.preStageM??-.1778,halfWidthM:.025,color:'#e4ca91'},
 {worldM:lane?.stageM??0,halfWidthM:.025,color:'#f0eee4'},
 {worldM:track.timedLengthM,halfWidthM:.055,color:'#dddcd4'}];
}
// World-space tyre smoke persists and drifts after grip is restored. The
// simulation clock freezes it on pause and resets it for a new run.
const smokeStates=new WeakMap();
function smokeParticles(canvas,frame,cam,visible){
 let s=smokeStates.get(canvas);
 if(!s||frame.clockS<s.clock||s.mode!==frame.mode||s.myLane!==frame.myLane||frame.clockS===0){s={clock:frame.clockS,mode:frame.mode,myLane:frame.myLane,puffs:[],seq:0};smokeStates.set(canvas,s);}
 const elapsed=clamp(frame.clockS-s.clock,0,.25);s.clock=frame.clockS;
 s.puffs=s.puffs.filter(p=>frame.clockS-p.born<1.75);
 if(elapsed<=0)return s.puffs;
 for(const l of frame.lanes)for(const [id,c] of Object.entries(l.wheelContacts??{})){
  if(!c.slipping||c.loadN<=10||c.liftM>0||c.distanceM>=frame.track.timedLengthM+frame.track.shutdownLengthM)continue;
  const power=clamp((Math.abs(c.slipSpeedMps)-.35)/6,.08,1),count=Math.min(4,Math.ceil(elapsed*26*power));
  for(let i=0;i<count;i++){
   const q=++s.seq,r=((q*73)%101)/101-.5;
   const visual=visible?.[l.laneId]?.[id],depth=visual&&visual.y>cam.horizon?cam.fy/(visual.y-cam.horizon):null;
   const distanceM=depth?cam.cameraM+depth:c.distanceM,lateralM=depth?(visual.x-cam.x)*depth/cam.fx:c.lateralM;
   s.puffs.push({born:frame.clockS-i*elapsed/Math.max(1,count),distanceM,lateralM,drift:r*.55,back:Math.sign(l.speedMps||1),power,size:.15+power*.17+Math.abs(r)*.12});
  }
 }
 if(s.puffs.length>180)s.puffs.splice(0,s.puffs.length-180);
 return s.puffs;
}
export function drawTyreSmoke(ctx,cam,frame,canvas,visible){
 for(const p of smokeParticles(canvas,frame,cam,visible)){
  const age=frame.clockS-p.born,q=projectGround(cam,p.lateralM+p.drift*age,p.distanceM-p.back*age*.45);if(!q)continue;
  const r=cam.fx*(p.size+.49*age)/q.depth,alpha=(1-age/1.75)*(.08+.23*p.power);
  if(r<1||q.x+r*2<0||q.x-r*2>cam.w)continue;
  const y=q.y-cam.focalY*(.07+age*.37)/q.depth;
  ctx.save();ctx.translate(q.x,y);ctx.scale(r,r*.63);
  const grad=ctx.createRadialGradient(-.12,-.2,0,0,0,1);grad.addColorStop(0,'rgba(201,208,219,'+alpha+')');grad.addColorStop(.50,'rgba(163,174,190,'+alpha*.72+')');grad.addColorStop(1,'rgba(145,157,174,0)');ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
}
function poly(ctx,points,color){
 if(points.some(p=>!p))return;
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();ctx.fill();
}
function strip(ctx,cam,l,r,worldA,worldB,color){
 poly(ctx,[projectGround(cam,l,worldA),projectGround(cam,r,worldA),projectGround(cam,r,worldB),projectGround(cam,l,worldB)],color);
}
export function trackSurface(worldM,track){return worldM>=track.timedLengthM+track.shutdownLengthM?'sand':'asphalt';}
function ground(ctx,art,cam,track,lanes,street=false){
 const {w,h,horizon,fx,fy,cameraM}=cam;
 // Render the asphalt and sand as distance-addressed perspective texture
 // rows. The texture phase moves with metres, including reverse/slow stops.
 // Sand begins on the same world plane, not a different background plate.
 ctx.fillStyle=street?'#18251c':'#66794f';ctx.fillRect(0,horizon,w,h-horizon);
 for(let y=Math.ceil(horizon)+1;y<h;y+=2){
  const z=fy/(y-horizon),worldM=cameraM+z,half=fx*4/z;
  const texture=art[trackSurface(worldM,track)],tw=texture.width,th=texture.height;
  const sy=mod(worldM*(texture===art.sand?4:12),th-3),band=Math.min(3,h-y);
  const left=cam.x-half,right=cam.x+half;
  ctx.filter=street?'brightness(.82) saturate(.75)':'brightness(1.42) saturate(.82)';ctx.drawImage(texture,0,sy,tw,2,left,y,half,band);
  ctx.drawImage(texture,0,sy,tw,2,cam.x,y,half,band);
  const verge=art.verge,vs=Math.floor(mod(worldM*9,verge.height-1));
  ctx.globalAlpha=.22;
  if(left>0)ctx.drawImage(verge,0,vs,verge.width,1,0,y,left,band);
  if(right<w)ctx.drawImage(verge,0,vs,verge.width,1,right,y,w-right,band);
  ctx.globalAlpha=1;ctx.filter='none';
 }
 const near=cameraM+fy/(h-horizon),far=cameraM+1000,end=track.timedLengthM+track.shutdownLengthM;
 const asphaltEnd=Math.min(end,far);
 if(asphaltEnd>near){
  if(street){for(let z=Math.floor(near/9)*9;z<asphaltEnd;z+=9){const a=Math.max(near,z),b=Math.min(asphaltEnd,z+3);if(b>a)strip(ctx,cam,-.045,.045,a,b,'#c3bca5');}}else strip(ctx,cam,-.045,.045,near,asphaltEnd,'#ddd9d2');
  for(const side of [-1,1])strip(ctx,cam,side*3.84,side*3.89,near,asphaltEnd,'#c4c5be');
 }
 for(const line of timingLines(track,lanes)){
  const a=Math.max(near,line.worldM-line.halfWidthM),b=line.worldM+line.halfWidthM;if(b<=a||a>far)continue;
  strip(ctx,cam,-4,4,a,b,line.color);
 }
 // Timing reflectors and light pools are world objects. No sliding HUD marks.
 const first=Math.ceil(near/9)*9;
 for(let z=first;z<Math.min(asphaltEnd,cameraM+140);z+=9){
  for(const side of [-1,1])strip(ctx,cam,side*3.74,side*3.79,z,z+.34,'#d1cbb1');
 }
}
function billboard(ctx,cam,image,lateral,world,height,width,anchor=.5){
 const p=projectGround(cam,lateral,world);if(!p)return;
 const dw=cam.fx*width/p.depth,dh=cam.focalY*height/p.depth;
 if(dw<1||p.x+dw*(1-anchor)<0||p.x-dw*anchor>cam.w||p.y-dh>cam.h)return;
 ctx.drawImage(image,p.x-dw*anchor,p.y-dh,dw,dh);
}
function rail(ctx,cam,side,a,b){
 const edge=side*4.04,pa=projectGround(cam,edge,a),pb=projectGround(cam,edge,b);if(!pa||!pb)return;
 const top=(p,m)=>({x:p.x,y:p.y-cam.focalY*m/p.depth});
 poly(ctx,[top(pa,.68),top(pb,.68),top(pb,.39),top(pa,.39)],'#686f76');
 poly(ctx,[top(pa,.68),top(pb,.68),top(pb,.61),top(pa,.61)],'#a1a8ae');
 poly(ctx,[top(pa,.46),top(pb,.46),top(pb,.39),top(pa,.39)],'#444b4f');
 const postW=Math.max(1,cam.fx*.065/pa.depth),postH=cam.focalY*.48/pa.depth;
 ctx.fillStyle='#687077';ctx.fillRect(pa.x-postW/2,pa.y-postH,postW,postH);
}
function lamp(ctx,cam,side,world){
 const p=projectGround(cam,side*4.95,world);if(!p)return;
 const ht=cam.focalY*5.5/p.depth,pw=Math.max(1,cam.fx*.06/p.depth),lx=p.x,ly=p.y-ht;
 if(lx<-100||lx>cam.w+100||p.y<cam.horizon)return;
 ctx.fillStyle='#929a9d';ctx.fillRect(lx-pw/2,ly,pw,ht);
 const lw=cam.fx*.58/p.depth,lh=cam.focalY*.20/p.depth;
 if(ly+lh>0){
  ctx.save();ctx.shadowColor='#dceaff';ctx.shadowBlur=Math.min(24,lw*.8);ctx.fillStyle='#f1f5f6';
  ctx.translate(lx,ly);ctx.rotate(side*.17);ctx.fillRect(-lw*.57,-lh,lw,lh);ctx.restore();
 }
 // Reflections move along the asphalt with the lamp's actual position.
 const q=projectGround(cam,side*2.85,world);if(q&&q.y<cam.h&&q.y>cam.horizon){
  const rw=cam.fx*.6/q.depth,rh=cam.fy*1.1/q.depth;
  ctx.save();ctx.translate(q.x,q.y);ctx.scale(rw,rh);
  const grad=ctx.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,'rgba(235,237,230,.24)');grad.addColorStop(1,'rgba(235,237,230,0)');ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
}
function movingTrack(ctx,art,cam,track,lanes){
 const street=track.id==='cash-days';
 const {w,h,horizon,cameraM,fy}=cam;
 const skyShade=ctx.createLinearGradient(0,0,0,horizon);skyShade.addColorStop(0,street?'#06162d':'#579acd');skyShade.addColorStop(1,street?'#102c52':'#d6e7ee');
 ctx.fillStyle=skyShade;ctx.fillRect(0,0,w,horizon+1);
 if(street){ctx.globalAlpha=.70;ctx.drawImage(art.sky,0,0,w,horizon+1);ctx.globalAlpha=1;}else{ctx.save();ctx.globalAlpha=.09;ctx.filter='brightness(2.7) grayscale(1)';ctx.drawImage(art.sky,0,0,w,horizon+1);ctx.restore();}
 ground(ctx,art,cam,track,lanes,street);
 ctx.save();ctx.filter=street?'brightness(.68)':'brightness(1.36) saturate(1.12)';
 const near=Math.max(.6,fy/(h-horizon)*.60),far=cameraM+230;
 // Scenery uses fixed world positions, not animated background swaps.
 const backgroundStep=13;
 for(let z=Math.floor(far/backgroundStep)*backgroundStep;z>=cameraM+near;z-=backgroundStep){
  const i=Math.round(z/backgroundStep),v=mod(i*17,71)/71;
  for(const side of [-1,1]){
   const img=art.trees[1],height=7.8+v*3.3;
   billboard(ctx,cam,img,side*(11.5+v*5),z,height,height*.70,.45);
  }
 }
 const treeStart=Math.ceil((cameraM+near)/11)*11;
 for(let z=Math.floor(far/11)*11;z>=treeStart;z-=11){
  const i=Math.round(z/11),v=mod(i*37,97)/97;
  for(const side of [-1,1]){
   const idx=mod(i+(side===1?1:0),2),img=art.trees[idx];
   const height=4.9+v*2.8,width=height*(idx===0?.44:idx===1?.53:.70);
   billboard(ctx,cam,img,side*(7.1+v*2.7),z,height,width,idx===0?.13:.45);
  }
 }
 ctx.restore();
 if(street){
  // Country road: open grass shoulders, trees and roadside reflector posts.
  for(let z=Math.floor(far/26)*26;z>=cameraM+near;z-=26)for(const side of [-1,1]){
   const p=projectGround(cam,side*4.8,z);if(!p)continue;
   const ht=cam.focalY*.9/p.depth,pw=Math.max(1,cam.fx*.10/p.depth);
   ctx.fillStyle='#b6b3a3';ctx.fillRect(p.x-pw/2,p.y-ht,pw,ht);
   ctx.fillStyle=side<0?'#d65b4d':'#e7e3c8';ctx.fillRect(p.x-pw/2,p.y-ht,pw,ht*.24);
  }
  return;
 }
 // The tower and grandstand exist once at the starting area only.
 billboard(ctx,cam,art.tower,-6.3,4,4.6,4.8,.82);
 billboard(ctx,cam,art.stands,6.4,6,2.5,7.5,.16);
 // Daytime strip: no illuminated floodlights.
 // Rail height is projected from the same ground plane as the cars.
 const step=3,railNear=cameraM+near;
 const railFar=Math.min(far,track.endM);
 for(let z=Math.floor(railFar/step)*step;z>railNear;z-=step){
  const a=Math.max(railNear,z-step);for(const side of [-1,1])rail(ctx,cam,side,a,z);
 }
 const end=track.endM,lp=projectGround(cam,-4,end),rp=projectGround(cam,4,end);
 if(lp&&rp&&lp.depth<140){
  const top=p=>({x:p.x,y:p.y-cam.focalY*.75/p.depth});
  poly(ctx,[top(lp),top(rp),rp,lp],'#424548');
 }
}
function tach(ctx,lane,transmission,w,h){
 const x=102,y=h-105,r=80,max=lane.modelId==='01'?7000:8000;
 ctx.fillStyle='#0b1425df';ctx.beginPath();ctx.arc(x,y,r+13,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#9cabb9';ctx.lineWidth=3;ctx.stroke();
 const sa=.76*Math.PI,ea=2.24*Math.PI;ctx.strokeStyle='#8cabbf';ctx.lineWidth=6;ctx.beginPath();ctx.arc(x,y,r-8,sa,ea);ctx.stroke();
 for(let i=0;i<=max/1000;i++){const a=sa+(ea-sa)*i/(max/1000),cs=Math.cos(a),sn=Math.sin(a);ctx.strokeStyle=i>=max/1000-1?'#eb5352':'#dddfe2';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x+(r-18)*cs,y+(r-18)*sn);ctx.lineTo(x+(r-5)*cs,y+(r-5)*sn);ctx.stroke();txt(ctx,String(i),x+(r-29)*cs,y+(r-29)*sn+5,13,'#d5eaf5','center');}
 const a=sa+(ea-sa)*clamp(lane.rpm/max,0,1);ctx.strokeStyle='#50e4fc';ctx.lineWidth=4;ctx.shadowBlur=10;ctx.shadowColor='#65efff';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(r-17)*Math.cos(a),y+(r-17)*Math.sin(a));ctx.stroke();ctx.shadowBlur=0;disk(ctx,x,y,6,true,'#a1ecff');
 txt(ctx,Math.round(Math.abs(lane.speedMps)*2.236936),x,y+45,25,'#d5f4ff','center');txt(ctx,'MPH',x,y+60,12,'#9cb9ca','center');
 // Dedicated amber loss-of-traction telltale; off when all four tyres grip.
 const lit=lane.tractionLoss===true;
 ctx.save();ctx.shadowColor='#ffb93c';ctx.shadowBlur=lit?13:0;ctx.fillStyle=lit?'#ffb93c':'#302c24';ctx.fillRect(x-25,y+13,50,17);ctx.shadowBlur=0;
 txt(ctx,'SLIP',x,y+26,11,lit?'#201300':'#726b55','center');ctx.restore();
 panel(ctx,198,h-95,91,76);txt(ctx,'GEAR',244,h-72,12,'#afc0d3','center');txt(ctx,lane.gear===0?'N':lane.gear===-1?'R':String(lane.gear),244,h-36,38,'#e1f7ff','center');if(!lane.engineRunning)txt(ctx,'STALLED',20,h-202,18,'#ff827d');
}
// Position the starter in the actual world, so he recedes as the cars pass.
function cashDaysStarter(ctx,atlas,cam,lanes){
 const p=projectGround(cam,0,3.5);if(!p||p.depth<.8)return;
 const ht=cam.focalY*1.8/p.depth,wd=ht*atlas.starter.width/atlas.starter.height;
 const x=p.x-wd/2,y=p.y-ht;
 ctx.drawImage(atlas.starter,x,y,wd,ht);
 const lit=lanes.some(l=>l.tree?.green);
 const tx=x+wd*.43,ty=y+ht*.235;
 if(lit){const glow=ctx.createRadialGradient(tx,ty,0,tx,ty,Math.max(10,wd*.90));glow.addColorStop(0,'rgba(255,255,255,1)');glow.addColorStop(.12,'rgba(255,252,203,.95)');glow.addColorStop(.35,'rgba(255,231,151,.30)');glow.addColorStop(1,'rgba(255,230,180,0)');ctx.fillStyle=glow;ctx.fillRect(tx-wd,ty-wd,wd*2,wd*2);}
}
export function renderOfflineRace(canvas,atlas,frame,transmission,venue='strip'){
 const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
 if(!frame){
  smokeStates.delete(canvas);const street=venue==='cash-days',cam=raceCamera({distanceM:-3},w,h);
  movingTrack(ctx,atlas.trackArt,cam,{id:street?'cash-days':'mmc-quarter',timedLengthM:402.336,shutdownLengthM:400,endM:857.336},[]);
  if(street)cashDaysStarter(ctx,atlas,cam,[]);
  txt(ctx,street?'CASH DAYS':'MMC QUARTER MILE',w/2,h*.12,37,'#eff4f7','center');return;
 }
 const own=frame.lanes.find(x=>x.laneId===frame.myLane),follow=frame.lanes.find(x=>x.laneId===frame.followLaneId)??own;
 const cam=raceCamera(follow,w,h);
 movingTrack(ctx,atlas.trackArt,cam,frame.track,frame.lanes);
 if(frame.track.id==='cash-days')cashDaysStarter(ctx,atlas,cam,frame.lanes);else if(follow.distanceM<10)tree(ctx,frame.lanes,w,h);
 // Distant first, then foreground; each tyre contact shares the road plane.
 const visible={};
 for(const l of [...frame.lanes].sort((a,b)=>b.distanceM-a.distanceM))visible[l.laneId]=carSprite(ctx,atlas,l,cam);
 drawTyreSmoke(ctx,cam,frame,canvas,visible);
 for(const l of frame.lanes){const x=l.laneId==='left'?14:w-14,align=l.laneId==='left'?'left':'right';
  txt(ctx,l.driverName,x,27,18,'#f0f5fc',align);if(l.slip.rtS!==null)txt(ctx,'RT '+l.slip.rtS.toFixed(3),x,52,20,l.tree.red?'#ff7472':'#ffdf87',align);
  if(l.tree.red)txt(ctx,'RED LIGHT',x,76,18,'#ff7472',align);
  if(l.finishOverlay){txt(ctx,l.slip.etS?.toFixed(3)+' s',x,l.laneId==='left'?88:160,33,'#e0ffc5',align);txt(ctx,(l.slip.trapMph?.toFixed(2)??'—')+' MPH',x,l.laneId==='left'?119:190,28,'#e0ffc5',align);if(l.winLight)txt(ctx,'WIN',x,l.laneId==='left'?151:220,24,'#90ffc0',align);}
 }
 tach(ctx,own,transmission,w,h);drawStagingPositionOverlay(ctx,own,w,h);
 if(own.qte){
  const progress=clamp((frame.clockS-own.qte.spawnS)/Math.max(.001,own.qte.targetS-own.qte.spawnS),0,1.2),x=w*.64,y=h*.73;
  panel(ctx,x-112,y-45,224,90);const arrow={up:'↑',down:'↓',left:'←',right:'→'}[own.qte.direction];
  ctx.strokeStyle='#abcad7';ctx.lineWidth=2;ctx.strokeRect(x+48,y-26,48,52);
  txt(ctx,arrow,x+72,y+13,36,'#708a9d','center');
  const ax=x-88+160*progress;ctx.save();ctx.beginPath();ctx.rect(x-110,y-43,220,86);ctx.clip();
  txt(ctx,arrow,ax,y+13,36,Math.abs(progress-1)<.10?'#9cffb1':'#ffd17b','center');ctx.restore();
 }
 const ft=Math.max(0,Math.round(own.distanceM*3.28084));
 txt(ctx,own.distanceM>=frame.track.timedLengthM?ft+' ft · SHUTDOWN':ft+' / 1320 ft',w/2,24,15,'#dce9f2','center');
}
