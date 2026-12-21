import {exhaustPulse} from "./exhaust-art-v1.16.25.mjs";
import {damageState} from './failure-art-v1.16.23.mjs';
import {drawWarp} from './warp-v1.16.8.mjs';
import {roadMarks,bars} from './track-marks-v1.16.25.mjs';
import {shiftEquipment} from './vehicle-art-v1.16.25.mjs';
import {drawRaceHardware} from './race-hardware-v1.16.23.mjs';
import {streetLamp,skyPlane,nightSky,nightRoadside,lightRoad,streetStarter,nightLight} from './night-road-v1.16.21.mjs';
import {EIGHTH_M,timingBoards,SETBACK_M} from './timing-boards-v1.10.7.mjs';
// All venues share one car projection, contact geometry, tyre smoke and beam layout.
import * as geometry from './race-geometry-v1.16.25.mjs';
const {raceCamera,projectGround,projectRaceCar,stableSpriteTransform,visibleTyreContacts,drawTyreSmoke,timingLines,trackSurface}=geometry;
export {raceCamera,projectGround,projectRaceCar,stableSpriteTransform,visibleTyreContacts,drawTyreSmoke,timingLines,trackSurface};
export {FOLLOW_DEPTH} from './race-geometry-v1.16.25.mjs';
import {drawRaceInstruments} from './race-instruments-v1.16.0.mjs';
import {isStreetVenue} from './maccas.mjs';
import {drawStagingPositionOverlay} from './staging-position-overlay-v1.16.1.mjs';
import {drawReactionHud,drawReactionGrade} from './reaction-hud-v1.16.7.mjs';
import {loadRaceCars,drawRacePose,tyreGeometry} from './race-car-art-v1.16.25.mjs';
const A='graphics-overhaul/assets/';
const load=url=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error('Missing race artwork: '+url));im.src=url;});

function txt(ctx,t,x,y,size=24,color='#edf4ff',align='left',bold=true){
 ctx.font=(bold?'700 ':'400 ')+size+'px Arial,sans-serif';ctx.fillStyle=color;ctx.textAlign=align;ctx.shadowColor='#000';ctx.shadowBlur=4;ctx.fillText(t,x,y);ctx.shadowBlur=0;
}
const mod=(n,d)=>((n%d)+d)%d;
function lens(ctx,x,y,r,lit,color){
 // Cast alloy rim, black hood and recessed prismatic glass.
 ctx.beginPath();ctx.arc(x,y,r+3,0,Math.PI*2);
 ctx.fillStyle='#080e16';ctx.fill();ctx.strokeStyle='#69737a';ctx.lineWidth=1.3;ctx.stroke();
 const glass=ctx.createRadialGradient(x-r*.25,y-r*.25,1,x,y,r);
 glass.addColorStop(0,lit?'#fffde2':'#48515c');
 glass.addColorStop(.42,lit?color:'#232d38');glass.addColorStop(1,lit?color:'#0a1017');
 ctx.fillStyle=glass;ctx.shadowColor=color;ctx.shadowBlur=lit?21:0;
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
 ctx.strokeStyle=lit?'#fffad7':'#dcefff4a';ctx.lineWidth=1.5;
 ctx.beginPath();ctx.arc(x,y,r*.78,3.75,5);ctx.stroke();
}
function tree(ctx,lanes,w,h){
 ctx.save();ctx.translate(w/2,Math.min(h*.115,92));
 const scale=Math.min(1,h/490);ctx.scale(scale,scale);
 const edge=ctx.createLinearGradient(-6,0,6,0);
 edge.addColorStop(0,'#303841');edge.addColorStop(.4,'#d6d9d9');edge.addColorStop(1,'#363f46');
 ctx.fillStyle=edge;ctx.fillRect(-6,4,12,246);
 function plate(x,y,width,height){
  const metal=ctx.createLinearGradient(0,y,0,y+height);
  metal.addColorStop(0,'#394651');metal.addColorStop(.25,'#151d26');metal.addColorStop(1,'#080e15');
  ctx.beginPath();ctx.roundRect(x,y,width,height,7);ctx.fillStyle=metal;ctx.fill();
  ctx.strokeStyle='#98a3aa';ctx.lineWidth=1.5;ctx.stroke();
 }
 plate(-68,-4,136,66);
 for(const y of [88,129,170,211,252]){ctx.fillStyle='#1a222d';ctx.fillRect(-40,y-6,80,12);}
 for(const side of [-1,1]){
  const x=side*42;
  plate(x-21,66,42,209);
  const s=lanes.find(v=>v.laneId===(side<0?'left':'right'))?.tree??{};
  lens(ctx,x,13,9,s.preStage,'#ffb314');lens(ctx,x,44,9,s.stage,'#ffb314');
  const lamps=[...(s.amber??[false,false,false]),s.green,s.red];
  lamps.forEach((lit,i)=>lens(ctx,x,88+41*i,14,lit,i<3?'#ffae00':i===3?'#24ff70':'#ff2329'));
 }
 txt(ctx,'PRE',0,17,12,'#eef5ff','center');txt(ctx,'STAGE',0,48,12,'#eef5ff','center');
 ctx.restore();
}
function shadow(ctx,x,y,rx,ry,alpha){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);const grad=ctx.createRadialGradient(0,0,0,0,0,1);grad.addColorStop(0,'rgba(0,0,0,'+alpha+')');grad.addColorStop(.55,'rgba(0,0,0,'+alpha*.75+')');grad.addColorStop(1,'rgba(0,0,0,0)');ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function mapSprite(m,x,y){return {x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]};}
function mechanicalEffects(ctx,lane,x,y,w,time){
 const g=lane.gauges;
 if(!g||!Number.isFinite(time))return;
 const steam=Math.max(0,Math.min(1,(g.coolant-119)/22),g.coolantLeak??0);
 const blue=g.oilLeak??0,black=0,fire=0;
 const strength=Math.max(steam,blue,black,fire);
 if(!(strength>.14))return;
 ctx.save();
 const tint=steam>=Math.max(blue,black)?'233,242,246':blue>=black?'116,156,202':'49,44,43';
 const side=lane.laneId==='left'?1:-1;
 if(Math.abs(lane.speedMps)<.6&&(g.leak>.35||g.oilLeak>.35||g.coolantLeak>.35)){
  ctx.fillStyle=g.coolantLeak>.35?'#53762599':'#141116b3';ctx.beginPath();
  ctx.ellipse(x+w*.18*side,y,w*.105,w*.018,-.06,0,Math.PI*2);ctx.fill();
 }
 for(let i=0;i<12;i++){
  const age=(time*(fire>.25?1.5:.64)+i/12)%1;
  const px=x+w*side*(.24+.055*Math.sin(i*4.23+age*3)),py=y-w*(.07+age*.38);
  const radius=w*(.035+.13*age);
  if(radius<.1)continue;
  const grad=ctx.createRadialGradient(px,py,0,px,py,radius);
  const colour=fire>.25&&age<.34?'255,111,24':tint;
  grad.addColorStop(0,'rgba('+colour+','+Math.min(.75,strength*(1-age)*.58)+')');
  grad.addColorStop(1,'rgba('+colour+',0)');ctx.fillStyle=grad;
  ctx.fillRect(px-radius,py-radius,2*radius,2*radius);
 }
 ctx.restore();
}
function pool(ctx,x,y,w,h,color){
 ctx.save();ctx.translate(x,y);ctx.scale(w,h);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,color);g.addColorStop(1,'rgba(0,0,0,0)');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
const turboEvents=new WeakMap();
function turbineAge(sprite,lane,time){
 if(!lane.appearance?.turbos||!['fault_shaft','fault_overspeed'].includes(lane.stressFailure)){
  turboEvents.delete(sprite);return 0;
 }
 const previous=turboEvents.get(sprite);
 if(!previous||previous.plate!==lane.plate||time<previous.start)turboEvents.set(sprite,{plate:lane.plate,start:time});
 return time-turboEvents.get(sprite).start;
}
function carSprite(ctx,atlas,lane,cam,visible,time,venue){
 const street=isStreetVenue(venue);
 const lamp=venue==='maccas'?streetLamp(lane.distanceM):null;
 const p=projectRaceCar(cam,lane);if(!p)return null;
 const sprite=atlas.cars[lane.modelId]?.[p.pose]?.[lane.laneId];if(!sprite)return null;
 const g=tyreGeometry(sprite,lane),m=stableSpriteTransform(cam,lane,g,p),contacts=visibleTyreContacts(cam,lane,g,p,m);
 const k=p.sw/g.width,center=mapSprite(m,g.anchorX,g.anchorY);
 for(const point of Object.values(contacts))point.width=point.rx*k;
 visible[lane.laneId]=contacts;
 return ()=>{
 const width=g.width*k,side=lane.laneId==='left'?1:-1;
 const front=contacts[side===1?'frontRight':'frontLeft'];
 shadow(ctx,center.x-(lamp?.side??0)*width*.036*(lamp?.strength??0),center.y-28*k,width*.53,82*k,.87);
 if(front)shadow(ctx,(center.x+front.x)/2,(center.y+front.y)/2,width*.35,43*k,.7);
 if(street&&lane.brakePedal>.04)for(const dx of [-.29,.29])
  pool(ctx,center.x+dx*width,center.y+12*k,width*.19,40*k,'rgba(255,35,9,'+lane.brakePedal*.23+')');
 for(const {x,y,rx,point} of Object.values(contacts)){
  if(point.y<y-1){shadow(ctx,x,y,rx*k,14*k,.42);continue;}
  shadow(ctx,x,y+1,rx*1.23*k,16*k,.94);shadow(ctx,x,y,rx*.56*k,5*k,.98);
 }
 const state=damageState({...lane,street,lamp,time,pulse:exhaustPulse(sprite,lane,time),turbineAge:turbineAge(sprite,lane,time)},sprite);
 ctx.save();ctx.transform(...m);drawRacePose(ctx,sprite,state,g);shiftEquipment(ctx,state);drawRaceHardware(ctx,state,p.pose);ctx.restore();
 if(!state.fx.bars)bars(ctx,lane,contacts);
 mechanicalEffects(ctx,lane,center.x,center.y,g.width*k,time);
 };
}
function poly(ctx,points,color){
 if(points.some(p=>!p))return;
 ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);for(const p of points.slice(1))ctx.lineTo(p.x,p.y);ctx.closePath();ctx.fill();
}
function strip(ctx,cam,l,r,worldA,worldB,color){
 poly(ctx,[projectGround(cam,l,worldA),projectGround(cam,r,worldA),projectGround(cam,r,worldB),projectGround(cam,l,worldB)],color);
}
// Build a fixed stretch of aggregate and tyre deposits once. The texture is
// sampled by distance, including during reverse, so it never crawls at rest.
const surfaces=new Map();
function preparedSurface(type,night){
 const key=type+(night?'-night':'');
 if(surfaces.has(key))return surfaces.get(key);
 const sand=type==='sand';
 const c=document.createElement('canvas'),w=c.width=1024,h=c.height=512;
 const g=c.getContext('2d'),pixels=g.getImageData(0,0,w,h),d=pixels.data;
 let seed=1629;
 const noise=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)-.5;
 for(let x=0;x<w;x++){
  const m=Math.abs(x*8/w-4);
  const rubber=Math.exp(-(((Math.abs(m-2)-.73)/.29)**2));
  const streak=noise()*7+noise()*rubber*16;
  for(let y=0;y<h;y++){
   const k=(y*w+x)*4;
   if(night){
    const grain=(noise()+noise())*26+Math.sin(y*.32+x*.041)*2;
    if(sand){d[k]=83+grain;d[k+1]=77+grain;d[k+2]=74+grain;}
    else if(type==='verge'){
     const grass=grain+Math.sin(.01*x+.04*y)*8;
     d[k]=27+grass;d[k+1]=42+grass;d[k+2]=45+grass;
    }else{
     const tone=grain+streak*.56+Math.sin((x+y*.07)*.12)*2-rubber*11;
     d[k]=34+tone;d[k+1]=42+tone;d[k+2]=56+tone;
    }
    d[k+3]=255;continue;
   }
   if(type==='verge'){
    const grain=(noise()+noise())*46+Math.sin(x*.09+y*.04)*4+Math.sin(x*.012-y*.049)*7;
    d[k]=147+grain;d[k+1]=142+grain;d[k+2]=74+grain*.8;d[k+3]=255;
    continue;
   }
   if(sand){
    const grain=(noise()+noise())*39+Math.sin(y*.37+Math.sin(x*.035)*2)*5;
    d[k]=199+grain;d[k+1]=164+grain;d[k+2]=120+grain;d[k+3]=255;
    continue;
   }
   const n=68+streak+(noise()+noise())*24-rubber*29+Math.sin((x+y*.07)*.12)*2;
   d[k]=n-3;d[k+1]=n;d[k+2]=n+6;d[k+3]=255;
  }
 }
 g.putImageData(pixels,0,0);
 surfaces.set(key,c);return c;
}
export async function loadOfflineRaceArt(venue='strip'){
 const night=isStreetVenue(venue),folder=A+'locations/racetrack/';
 const [sky,sheet,cars,starter]=await Promise.all([
  load(folder+(night?'night-sky-v1.10.7.webp':'strip-sky-v1.10.4.webp')),
  load(folder+(night?'night-scenery-v1.10.7.webp':'strip-scenery-v1.10.4.webp')),
  loadRaceCars(load),
  night?load(A+'locations/cash-days/starter.webp'):null]);
 return {cars,starter,trackArt:{sky,sheet,verge:preparedSurface('verge',night),sand:preparedSurface('sand',night),asphalt:preparedSurface('asphalt',night)}};
}
const sprites={
 tower:[12,5,689,483],stand:[715,20,821,456],
 gums:[0,495,651,523],bush:[653,562,882,432]
};
function scenery(ctx,art,cam,key,x,z,width,height,anchor=.5){
 const p=projectGround(cam,x,z);if(!p)return;
 const w=cam.fx*width/p.depth,h=cam.focalY*height/p.depth,left=p.x-w*anchor;
 if(left>cam.w||left+w<0||w<1)return;
 // Keep the neighbouring bush out of the gum tree's lower right corner.
 if(key==='gums'){
  ctx.save();ctx.beginPath();ctx.rect(left,p.y-h,w,h*.64);
  ctx.rect(left,p.y-h*.37,w*.95,h*.37);ctx.clip();
 }
 ctx.drawImage(art.sheet,...sprites[key],left,p.y-h,w,h);
 if(key==='gums')ctx.restore();
}
function ground(ctx,art,cam,track,lanes){
 const {w,h,horizon,fx,fy,cameraM}=cam;
 const street=isStreetVenue(track.id);
 const near=cameraM+fy/(h-horizon),end=track.timedLengthM+track.shutdownLengthM;
 ctx.fillStyle=street?'#202d39':'#b39c6b';ctx.fillRect(0,horizon,w,h-horizon);
 // Each row spans the complete width of both lanes. No per-row CSS filters.
 const step=h>900?3:2;
 for(let y=Math.floor(horizon)+1;y<h;y+=step){
  const z=fy/(y-horizon),m=cameraM+z,half=fx*4/z;
  if(half<cam.x){
   const span=half*8,grass=art.verge;
   ctx.drawImage(grass,0,mod(m*32,grass.height-3),grass.width,2,cam.x-span,y,2*span,step+1);
  }
  const t=art[trackSurface(m,track)],sand=t===art.sand;
  const sy=mod(m*(sand?88:54),t.height-3);
  ctx.drawImage(t,0,sy,t.width,2,cam.x-half,y,half*2,step+1);
 }
 const far=Math.min(end,cameraM+1000);
 if(street&&far>near){
  lightRoad(ctx,cam,track,near,far,strip);
  for(const lane of lanes){
   if(!lane.engineRunning)continue;
   const centre=lane.lateralM;
   for(const dx of [-.65,.65]){
    const beam=projectGround(cam,centre+dx,lane.distanceM+10);
    if(beam)pool(ctx,beam.x,beam.y,cam.fx*3.1/beam.depth,cam.fy*.72/beam.depth,'#ffeac744');
   }
  }
 }else if(far>near){
  const sheen=ctx.createLinearGradient(0,horizon,0,h);
  sheen.addColorStop(0,'#d7e3eeaa');sheen.addColorStop(.22,'#b0c4d634');sheen.addColorStop(1,'#43506600');
  strip(ctx,cam,-4,4,near,far,sheen);
  strip(ctx,cam,-.045,.045,near,far,'#eeeae0');
  for(const side of [-1,1]){
   strip(ctx,cam,side*3.76,side*3.84,near,far,'#e7e4dc');
   strip(ctx,cam,side*3.84,side*4,near,far,'#1a253977');
  }
 }
 for(const line of timingLines(track,lanes)){
  const a=Math.max(near,line.worldM-line.halfWidthM),b=line.worldM+line.halfWidthM;
  if(b<=a)continue;
  if(!street||line.worldM===track.timedLengthM)strip(ctx,cam,-4,4,a,b,line.color);
  else for(const side of [-1,1])for(const edge of [.56,3.42])
   strip(ctx,cam,side*edge-.19,side*edge+.19,a,b,line.color+'cf');
 }
}
function walls(ctx,cam,track){
 const start=cam.cameraM+Math.max(.36,cam.fx*4/(cam.x+2)),stop=Math.min(EIGHTH_M,track.endM);
 if(stop<=start)return;
 for(const side of [-1,1]){
  const at=(z,h)=>{const p=projectGround(cam,side*4,z);p.y-=cam.focalY*h/p.depth;return p;};
  const face=(a,b,bottom,top,fill)=>poly(ctx,[at(a,bottom),at(b,bottom),at(b,top),at(a,top)],fill);
  const stone=ctx.createLinearGradient(0,cam.horizon-cam.fx*.08,0,cam.horizon+cam.fx*.13);
  stone.addColorStop(0,side<0?'#a2a8ae':'#fffdf1');stone.addColorStop(.6,side<0?'#818b9b':'#e1decf');stone.addColorStop(1,'#636973');
  face(start,stop,0,.90,stone);
  face(start,stop,.86,.9,'#f6f1db');
  face(start,stop,.65,.79,'#b71f2d');
  face(start,stop,0,.12,'#222b35');
  face(start,stop,.12,.16,'#525967');
  for(let z=Math.ceil(start/4)*4;z<Math.min(stop,start+95);z+=4){
   face(z,Math.min(stop,z+.027),.09,.87,'#17232d66');
   if(z+.027<stop)face(z+.027,Math.min(stop,z+.055),.14,.87,'#ffffff77');
   if(z%12===0)face(z,Math.min(stop,z+4),.65,.79,'#222b35');
  }
 }
}
// Widen the setbacks toward the finish to keep the full lamp head
// outside either board's sightline, even from behind the staging beams.
export function floodlightOffset(z,boardsM){
 return z<boardsM?Math.max(6.4,.85+17*(z+12)/(boardsM+12)):6.4;
}
function floodlight(ctx,cam,side,z,boardsM){
 const p=projectGround(cam,side*floodlightOffset(z,boardsM),z);if(!p)return;
 const k=cam.fx/p.depth;if(p.x<-k||p.x>cam.w+k)return;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(k,k);
 ctx.fillStyle='#495461';ctx.fillRect(-.065,-6.9,.13,6.9);
 ctx.fillStyle='#b6b8b4';ctx.fillRect(-.06,-6.9,.043,6.9);
 ctx.fillStyle='#1b2a37';ctx.fillRect(-.77,-7.53,1.54,.72);
 for(let i=0;i<4;i++)for(let j=0;j<2;j++){
  ctx.fillStyle=j?'#9fadb4':'#e9ebe7';ctx.fillRect(-.71+i*.37,-7.46+j*.33,.31,.24);
 }
 ctx.restore();
}
function marker(ctx,cam,z,label,finish){
 for(const side of [-1,1]){
  const p=projectGround(cam,side*5.4,z);if(!p||p.depth>240)continue;
  const k=cam.fx/p.depth;
  ctx.save();ctx.globalAlpha=Math.min(1,(240-p.depth)/85);ctx.translate(p.x,p.y);ctx.scale(k/100,k/100);
  ctx.fillStyle='#39434f';ctx.fillRect(-6,-181,12,181);
  ctx.fillStyle=finish?'#be1729':'#102232';ctx.fillRect(-92,-226,184,72);
  ctx.fillStyle=finish?'#fafbf7':'#ea443b';ctx.fillRect(-92,-226,184,6);
  ctx.font='italic 900 39px Arial,sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText(label,0,-174);
  ctx.restore();
 }
}
function movingTrack(ctx,art,cam,track,lanes){
 const {w,horizon,cameraM}=cam;
 const street=isStreetVenue(track.id);
 if(street)nightSky(ctx,art,cam,track);
 else skyPlane(ctx,art.sky,cam,false);
 if(lanes.length){
  const shade=ctx.createLinearGradient(0,0,0,96);
  shade.addColorStop(0,'#09192f99');shade.addColorStop(1,'#09192f00');
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,Math.min(96,horizon));
 }
 ground(ctx,art,cam,track,lanes);
 if(street)return nightRoadside(ctx,art,cam,track);
 // Project every prop from its world position, far to near. A light post
 // closer than a board must hide the board, and vice versa.
 const far=cameraM+310,objects=[],add=(z,draw)=>{if(z>cameraM+.35)objects.push({z,draw});};
 const boardsM=track.timedLengthM+SETBACK_M;
 for(let i=Math.floor(far/16);i*16>cameraM+2;i--){
  for(const side of [-1,1]){
   const n=mod(i*31+side*17,71)/71,z=i*16+side*3;
   add(z,()=>scenery(ctx,art,cam,'bush',side*(38+n*9),z,30,9+n*4));
   if(z>29&&Math.abs(z-boardsM)>13)add(z,()=>scenery(ctx,art,cam,'gums',side*((z>EIGHTH_M&&z<boardsM?22:15)+6*n),z,8+6*n,7+5*n));
  }
 }
 add(16.5,()=>scenery(ctx,art,cam,'tower',-5.6,16.5,10.2,6.65,1));
 add(15,()=>scenery(ctx,art,cam,'stand',5.5,15,13.9,6.4,0));
 for(let z=Math.floor(far/38)*38;z>cameraM+.35;z-=38){
  if(z<=0||z>=track.timedLengthM+track.shutdownLengthM||Math.abs(z-boardsM)<12)continue;
  add(z,()=>{for(const side of [-1,1])floodlight(ctx,cam,side,z,boardsM);});
 }
 add(boardsM,()=>timingBoards(ctx,cam,track,lanes));
 for(const feet of [60,330,660,1000])add(feet*.3048,()=>marker(ctx,cam,feet*.3048,String(feet)+' ft',false));
 add(track.timedLengthM,()=>marker(ctx,cam,track.timedLengthM,'FINISH',true));
 objects.sort((a,b)=>b.z-a.z);
 for(const o of objects)o.draw();
 walls(ctx,cam,track);
}
export function renderOfflineRace(canvas,atlas,frame,transmission,venue='strip',instruments=null){
 const id=frame?.track.id??venue,street=isStreetVenue(id);
 const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
 if(!frame){
  drawWarp(ctx,null);
  const cam=raceCamera({distanceM:-3},w,h);
  movingTrack(ctx,atlas.trackArt,cam,{id:street?id:'mmc-quarter',timedLengthM:201.168,shutdownLengthM:400,endM:656.168},[]);
  if(street)streetStarter(ctx,atlas,cam,[]);
  ctx.save();ctx.textAlign='center';ctx.fillStyle='#fff';ctx.shadowColor='#051527';ctx.shadowBlur=7;
  ctx.shadowOffsetY=2;ctx.font='italic 900 '+Math.min(40,Math.round(h*.115))+'px Arial,sans-serif';
  ctx.fillText(street?(id==='maccas'?"MACCA'S":'CASH DAYS'):'MMC EIGHTH MILE',w/2,Math.min(60,h*.17),w*.40);ctx.restore();return;
 }
 const own=frame.lanes.find(x=>x.laneId===frame.myLane),follow=frame.lanes.find(x=>x.laneId===frame.followLaneId)??own;
 const cam=raceCamera(follow,w,h);
 movingTrack(ctx,atlas.trackArt,cam,frame.track,frame.lanes);
 drawWarp(ctx,frame,own,cam);
 if(street)streetStarter(ctx,atlas,cam,frame.lanes);
 else if(follow.distanceM<10)tree(ctx,frame.lanes,w,h);
 // Distant first, then foreground; each tyre contact shares the road plane.
 const visible={};
 const cars=[...frame.lanes].sort((a,b)=>b.distanceM-a.distanceM).map(l=>carSprite(ctx,atlas,l,cam,visible,frame.clockS,id));
 roadMarks(ctx,canvas,cam,frame,visible);
 drawTyreSmoke(ctx,cam,frame,canvas,visible,()=>{for(const draw of cars)draw?.();});
 if(street)nightLight(ctx,cam,id);
 for(const l of frame.lanes){const x=l.laneId==='left'?14:w-14,align=l.laneId==='left'?'left':'right';
  txt(ctx,l.driverName,x,27,18,'#f0f5fc',align);if(!street&&l.slip.rtS!==null)txt(ctx,'RT '+l.slip.rtS.toFixed(3),x,52,20,l.tree.red?'#ff7472':'#ffdf87',align);
  if(l.tree.red)txt(ctx,'RED LIGHT',x,76,18,'#ff7472',align);
  if(!street&&l.finishOverlay){txt(ctx,l.slip.etS?.toFixed(3)+' s',x,l.laneId==='left'?88:160,33,'#e0ffc5',align);txt(ctx,(l.slip.trapMph?.toFixed(2)??'—')+' MPH',x,l.laneId==='left'?119:190,28,'#e0ffc5',align);if(l.winLight)txt(ctx,'WIN',x,l.laneId==='left'?151:220,24,'#90ffc0',align);}
 }
 if(instruments){const hud=instruments.getContext('2d');hud.clearRect(0,0,instruments.width,instruments.height);drawRaceInstruments(hud,own,instruments.width,instruments.height);}else drawRaceInstruments(ctx,own,w,h);
 if(own.stagingPopup){
  const clearance=Math.max(own.engineRunning===false?225:207,canvas.dialClearance||0);
  const scale=Math.min(1,Math.max(.35,(h-clearance-58)/226));
  ctx.save();ctx.translate(0,h-clearance-scale*(h-(own.engineRunning===false?225:207)));
  ctx.scale(scale,scale);drawStagingPositionOverlay(ctx,own,w,h);ctx.restore();
 }
 // Exactly one cue, on the player's assigned lane, for every venue.
 drawReactionHud(ctx,own.qte,frame.clockS,frame.myLane,w,h);
 drawReactionGrade(ctx,own.reaction,frame.clockS,frame.myLane,w,h);
 // The nose trips the beam before the centre of the car crosses the stripe.
 const finished=own.slip.finished??own.finishOverlay;
 const ft=Math.max(finished?1320:0,Math.round(own.distanceM/.3048));
 txt(ctx,finished?ft+' ft · SHUTDOWN':ft+' / 1320 ft',w/2,24,15,'#dce9f2','center');
}

export function rollRoad(ctx,art,d){
 movingTrack(ctx,art.trackArt,raceCamera({distanceM:d},ctx.canvas.width,ctx.canvas.height),{id:'mmc-quarter',timedLengthM:402.336,shutdownLengthM:400,endM:857.336},[]);
}
