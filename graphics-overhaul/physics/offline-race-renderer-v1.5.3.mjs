// Original MMC assets only: separate, non-mirrored rear body sprites and
// animated wheel layers from the approved starter sheets; original track art.
const A='graphics-overhaul/assets/';
const files={'01':'car01_vx_commodore_executive.png','02':'car02_ke70_corolla.png','03':'car03_x3_hyundai_excel.png'};
// Wheel arch coordinates measured on the actual rear body crops. The arch
// interiors are dark *opaque* artwork, so tyres must be composited above them.
const art={
 '01':{wheel:[53,345,130,127],left:[[318,224,65,108,[[312,168],[332,168],[342,180],[349,204],[347,233],[355,253],[355,286],[279,286],[279,253],[288,231],[291,207],[300,184]]],[456,234,34,78,[[452,195],[466,195],[472,208],[472,244],[477,258],[477,280],[435,280],[435,250],[443,229],[446,209]]]],right:[[174,224,66,108,[[156,168],[178,168],[191,184],[200,209],[204,236],[210,255],[210,286],[137,286],[137,250],[143,226],[144,202],[149,180]]],[34,234,36,78,[[23,195],[39,195],[46,212],[49,242],[54,256],[54,280],[15,280],[15,252],[17,219]]]]},
 '02':{wheel:[52,324,128,128],left:[[338,231,65,105,[[335,177],[354,177],[362,190],[366,211],[364,232],[367,251],[370,286],[301,286],[301,254],[309,228],[317,213],[322,196]]],[465,236,35,76,[[464,197],[474,197],[480,212],[480,237],[484,259],[484,280],[441,280],[441,258],[451,236],[455,215]]]],right:[[156,231,64,105,[[137,177],[157,177],[166,190],[174,211],[183,231],[189,253],[190,286],[124,286],[124,254],[130,231],[130,204]]],[37,236,36,76,[[27,197],[37,197],[43,211],[47,233],[54,253],[57,280],[19,280],[19,252],[22,223]]]]},
 '03':{wheel:[49,337,134,133],checker:true,left:[[345,230,57,106,[[341,177],[359,177],[368,192],[371,212],[369,240],[371,255],[374,286],[313,286],[313,253],[322,234],[329,207],[334,190]]],[466,235,33,78,[[462,197],[476,197],[481,211],[480,240],[484,257],[484,280],[445,280],[445,255],[453,234],[457,211]]]],right:[[159,230,60,106,[[144,177],[164,177],[172,192],[178,212],[184,236],[191,256],[191,286],[129,286],[129,254],[135,235],[135,209],[139,190]]],[40,235,36,78,[[26,197],[42,197],[48,212],[52,235],[57,253],[59,280],[19,280],[19,253],[24,223]]]]}
};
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
 const [staging,downtrack,sand,...sheets]=await Promise.all([
  ...['staging-night','downtrack-night','sandtrap-night'].map(x=>load(A+'locations/racetrack/'+x+'.webp')),
  ...Object.values(files).map(x=>load(A+'starter-cars/'+x))]);
 const cars=Object.fromEntries(Object.keys(files).map((id,i)=>{
  const im=sheets[i],p=art[id];if(im.width!==2172||im.height!==724)throw Error('Unexpected approved sprite dimensions for '+id);
  return [id,{left:crop(im,[1190,0,490,310],p.checker),right:crop(im,[1680,0,492,310],p.checker),wheel:crop(im,p.wheel,p.checker),geometry:p}];
 }));
 return {staging,downtrack,sand,cars,trackArt:trackTextures(staging,downtrack,sand)};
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
const FOLLOW_DEPTH=7.2;
const mod=(n,d)=>((n%d)+d)%d;
// One shared ground plane for cars, tyres, track markings and scenery.
// Camera follows the actual longitudinal position, never timed distance.
export function raceCamera(follow,w,h){
 return {w,h,x:w/2,horizon:h*.57,cameraM:follow.distanceM-FOLLOW_DEPTH,fx:w*.77,fy:h*2.22};
}
export function projectGround(cam,lateralM,worldM){
 const depth=worldM-cam.cameraM;
 if(depth<=.35)return null;
 return {x:cam.x+cam.fx*lateralM/depth,y:cam.horizon+cam.fy/depth,depth,scale:FOLLOW_DEPTH/depth};
}
export function projectRaceCar(cam,lane){
 const p=projectGround(cam,lane.lateralM,lane.distanceM);if(!p)return null;
 // A nearby opponent passes below/outside the viewport; never blow a sprite
 // up across the whole scene. Clip at the foreground road boundary.
 if(p.scale<.025||p.y>cam.h*1.035)return null;
 const sw=cam.w*.33*(lane.modelId==='01'?1:.84)*p.scale;
 if(p.x+sw/2<0||p.x-sw/2>cam.w)return null;
 return {...p,sw};
}
function wheel(ctx,im,coord,angle){
 const [x,y,w,h,arch]=coord;
 ctx.save();ctx.beginPath();ctx.moveTo(...arch[0]);for(const p of arch.slice(1))ctx.lineTo(...p);ctx.closePath();ctx.clip();
 // Draw the approved tyre face over the opaque dark wheel opening.
 ctx.translate(x,y);ctx.scale(w/h,1);ctx.rotate(angle);ctx.drawImage(im,-h/2,-h/2,h,h);ctx.restore();
}
function carSprite(ctx,atlas,lane,cam){
 const sprite=atlas.cars[lane.modelId],p=projectRaceCar(cam,lane);if(!sprite||!p)return;
 const id=lane.laneId,coords=sprite.geometry[id],k=p.sw/490;
 const contact=Math.max(...coords.map(([x,y,w,h])=>y+h/2));
 const heave=clamp(lane.heaveM??0,-.10,.8)*cam.fy/p.depth;
 ctx.save();ctx.translate(p.x,p.y);
 ctx.fillStyle='rgba(0,0,0,.38)';ctx.beginPath();ctx.ellipse(0,-4*k,207*k,19*k,0,0,Math.PI*2);ctx.fill();
 ctx.translate(0,-heave);ctx.scale(k,k);
 ctx.rotate(clamp((lane.yawRad??0)*.35+(lane.rollRad??0)*.45+(lane.pitchRad??0)*.48,-.19,.19));
 ctx.translate(-245,-contact);
 ctx.drawImage(sprite[id],0,0,490,310);
 const near=id==='left'?'rearRight':'rearLeft',far=id==='left'?'frontRight':'frontLeft';
 for(let i=0;i<coords.length;i++)wheel(ctx,sprite.wheel,coords[i],(id==='left'?1:-1)*(lane.wheelRotation?.[i===0?near:far]??0));
 ctx.restore();
}
function poly(ctx,points,color){
 if(points.some(p=>!p))return;
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();ctx.fill();
}
function strip(ctx,cam,l,r,worldA,worldB,color){
 poly(ctx,[projectGround(cam,l,worldA),projectGround(cam,r,worldA),projectGround(cam,r,worldB),projectGround(cam,l,worldB)],color);
}
export function trackSurface(worldM,track){return worldM>=track.timedLengthM+track.shutdownLengthM?'sand':'asphalt';}
function ground(ctx,art,cam,track){
 const {w,h,horizon,fx,fy,cameraM}=cam;
 // Render the asphalt and sand as distance-addressed perspective texture
 // rows. The texture phase moves with metres, including reverse/slow stops.
 // Sand begins on the same world plane, not a different background plate.
 ctx.fillStyle='#3a3b26';ctx.fillRect(0,horizon,w,h-horizon);
 for(let y=Math.ceil(horizon)+1;y<h;y+=2){
  const z=fy/(y-horizon),worldM=cameraM+z,half=fx*4/z;
  const texture=art[trackSurface(worldM,track)],tw=texture.width,th=texture.height;
  const sy=mod(worldM*(texture===art.sand?4:12),th-3),band=Math.min(3,h-y);
  const left=cam.x-half,right=cam.x+half;
  ctx.drawImage(texture,0,sy,tw,2,left,y,half,band);
  ctx.drawImage(texture,0,sy,tw,2,cam.x,y,half,band);
  const verge=art.verge,vs=Math.floor(mod(worldM*9,verge.height-1));
  ctx.globalAlpha=.22;
  if(left>0)ctx.drawImage(verge,0,vs,verge.width,1,0,y,left,band);
  if(right<w)ctx.drawImage(verge,0,vs,verge.width,1,right,y,w-right,band);
  ctx.globalAlpha=1;
 }
 const near=cameraM+fy/(h-horizon),far=cameraM+1000,end=track.timedLengthM+track.shutdownLengthM;
 const asphaltEnd=Math.min(end,far);
 if(asphaltEnd>near){
  strip(ctx,cam,-.045,.045,near,asphaltEnd,'#b9b9b9');
  for(const side of [-1,1])strip(ctx,cam,side*3.84,side*3.89,near,asphaltEnd,'#c4c5be');
 }
 for(const line of [0,track.timedLengthM]){
  const a=Math.max(near,line-.055),b=line+.055;if(b<=a||a>far)continue;
  strip(ctx,cam,-4,4,a,b,'#dddcd4');
 }
 // Timing reflectors and light pools are world objects. No sliding HUD marks.
 const first=Math.ceil(near/9)*9;
 for(let z=first;z<Math.min(asphaltEnd,cameraM+140);z+=9){
  for(const side of [-1,1])strip(ctx,cam,side*3.74,side*3.79,z,z+.34,'#d1cbb1');
 }
}
function billboard(ctx,cam,image,lateral,world,height,width,anchor=.5){
 const p=projectGround(cam,lateral,world);if(!p)return;
 const dw=cam.fx*width/p.depth,dh=cam.fy*height/p.depth;
 if(dw<1||p.x+dw*(1-anchor)<0||p.x-dw*anchor>cam.w||p.y-dh>cam.h)return;
 ctx.drawImage(image,p.x-dw*anchor,p.y-dh,dw,dh);
}
function rail(ctx,cam,side,a,b){
 const edge=side*4.04,pa=projectGround(cam,edge,a),pb=projectGround(cam,edge,b);if(!pa||!pb)return;
 const top=(p,m)=>({x:p.x,y:p.y-cam.fy*m/p.depth});
 poly(ctx,[top(pa,.68),top(pb,.68),top(pb,.39),top(pa,.39)],'#686f76');
 poly(ctx,[top(pa,.68),top(pb,.68),top(pb,.61),top(pa,.61)],'#a1a8ae');
 poly(ctx,[top(pa,.46),top(pb,.46),top(pb,.39),top(pa,.39)],'#444b4f');
 const postW=Math.max(1,cam.fx*.065/pa.depth),postH=cam.fy*.48/pa.depth;
 ctx.fillStyle='#687077';ctx.fillRect(pa.x-postW/2,pa.y-postH,postW,postH);
}
function lamp(ctx,cam,side,world){
 const p=projectGround(cam,side*4.95,world);if(!p)return;
 const ht=cam.fy*5.5/p.depth,pw=Math.max(1,cam.fx*.06/p.depth),lx=p.x,ly=p.y-ht;
 if(lx<-100||lx>cam.w+100||p.y<cam.horizon)return;
 ctx.fillStyle='#929a9d';ctx.fillRect(lx-pw/2,ly,pw,ht);
 const lw=cam.fx*.58/p.depth,lh=cam.fy*.20/p.depth;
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
function movingTrack(ctx,art,cam,track){
 const {w,h,horizon,cameraM,fy}=cam;
 const skyShade=ctx.createLinearGradient(0,0,0,horizon);skyShade.addColorStop(0,'#06162d');skyShade.addColorStop(1,'#102c52');
 ctx.fillStyle=skyShade;ctx.fillRect(0,0,w,horizon+1);
 ctx.globalAlpha=.70;ctx.drawImage(art.sky,0,0,w,horizon+1);ctx.globalAlpha=1;
 ground(ctx,art,cam,track);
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
 // The tower and grandstand exist once at the starting area only.
 billboard(ctx,cam,art.tower,-6.3,4,4.6,4.8,.82);
 billboard(ctx,cam,art.stands,6.4,6,2.5,7.5,.16);
 for(let z=Math.floor(far/23)*23;z>=cameraM+near;z-=23)for(const side of [-1,1])lamp(ctx,cam,side,z);
 // Rail height is projected from the same ground plane as the cars.
 const step=3,railNear=cameraM+near;
 const railFar=Math.min(far,track.endM);
 for(let z=Math.floor(railFar/step)*step;z>railNear;z-=step){
  const a=Math.max(railNear,z-step);for(const side of [-1,1])rail(ctx,cam,side,a,z);
 }
 const end=track.endM,lp=projectGround(cam,-4,end),rp=projectGround(cam,4,end);
 if(lp&&rp&&lp.depth<140){
  const top=p=>({x:p.x,y:p.y-cam.fy*.75/p.depth});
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
 panel(ctx,198,h-95,91,76);txt(ctx,'GEAR',244,h-72,12,'#afc0d3','center');txt(ctx,lane.gear===0?'N':lane.gear===-1?'R':String(lane.gear),244,h-36,38,'#e1f7ff','center');if(!lane.engineRunning)txt(ctx,'STALLED',20,h-202,18,'#ff827d');
}
function stagePopup(ctx,lane,w){
 if(!lane.stagingPopup)return;
 const x=w-224,y=47;panel(ctx,x,y,209,91);txt(ctx,'STAGING BEAMS',x+10,y+17,12,'#c9dbe7');
 const boxW=147,origin=x+10,beamY=y+57;ctx.strokeStyle='#ecb95d';ctx.lineWidth=2;
 for(const z of [lane.preStageM,lane.stageM]){const p=origin+boxW*(z+.45)/.8;ctx.beginPath();ctx.moveTo(p,y+26);ctx.lineTo(p,y+79);ctx.stroke();}
 const g=lane.geometry?.frontLeft;if(g){const p=origin+boxW*(g.centerM+.45)/.8;ctx.save();ctx.beginPath();ctx.rect(origin,y+26,boxW,54);ctx.clip();ctx.fillStyle='#a7b6c3';ctx.beginPath();ctx.ellipse(p,beamY,Math.max(10,g.radiusM*60),21,0,0,Math.PI*2);ctx.fill();ctx.restore();}
 if(lane.tree.startStagingSeconds!=null)txt(ctx,Math.ceil(lane.tree.startStagingSeconds)+'s',x+198,y+20,14,'#f9ce7a','right');else if(lane.tree.stagingSeconds!=null)txt(ctx,Math.ceil(lane.tree.stagingSeconds)+'s',x+198,y+20,14,'#ffa668','right');
}
export function renderOfflineRace(canvas,atlas,frame,transmission){
 const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
 if(!frame){cover(ctx,atlas.staging,w,h);txt(ctx,'MMC QUARTER MILE',w/2,h*.25,37,'#eff4f7','center');return;}
 const own=frame.lanes.find(x=>x.laneId===frame.myLane),follow=frame.lanes.find(x=>x.laneId===frame.followLaneId)??own;
 const cam=raceCamera(follow,w,h);
 movingTrack(ctx,atlas.trackArt,cam,frame.track);
 if(follow.distanceM<10)tree(ctx,frame.lanes,w,h);
 // Distant first, then foreground; each tyre contact shares the road plane.
 for(const l of [...frame.lanes].sort((a,b)=>b.distanceM-a.distanceM))carSprite(ctx,atlas,l,cam);
 for(const l of frame.lanes){const x=l.laneId==='left'?14:w-14,align=l.laneId==='left'?'left':'right';
  txt(ctx,l.driverName,x,27,18,'#f0f5fc',align);if(l.slip.rtS!==null)txt(ctx,'RT '+l.slip.rtS.toFixed(3),x,52,20,l.tree.red?'#ff7472':'#ffdf87',align);
  if(l.tree.red)txt(ctx,'RED LIGHT',x,76,18,'#ff7472',align);
  if(l.finishOverlay){txt(ctx,l.slip.etS?.toFixed(3)+' s',x,l.laneId==='left'?88:160,33,'#e0ffc5',align);txt(ctx,(l.slip.trapMph?.toFixed(2)??'—')+' MPH',x,l.laneId==='left'?119:190,28,'#e0ffc5',align);if(l.winLight)txt(ctx,'WIN',x,l.laneId==='left'?151:220,24,'#90ffc0',align);}
 }
 tach(ctx,own,transmission,w,h);stagePopup(ctx,own,w);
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
