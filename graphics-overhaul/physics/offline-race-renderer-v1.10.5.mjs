import {EIGHTH_M,timingBoards} from './timing-boards-v1.10.5.mjs';
// Both venues share one car projection, contact geometry, tyre smoke and beam layout.
import * as streetRenderer from './street-renderer-v1.10.5.mjs';
const {raceCamera,projectGround,projectRaceCar,stableSpriteTransform,visibleTyreContacts,drawTyreSmoke,timingLines,trackSurface}=streetRenderer;
export {raceCamera,projectGround,projectRaceCar,stableSpriteTransform,visibleTyreContacts,drawTyreSmoke,timingLines,trackSurface};
export {FOLLOW_DEPTH} from './street-renderer-v1.10.5.mjs';
import {drawRaceInstruments} from './race-instruments-v1.7.1.mjs';
import {isStreetVenue} from './maccas.mjs';
import {drawStagingPositionOverlay} from './staging-position-overlay.mjs';
import {drawReactionHud} from './reaction-hud.mjs';
import {loadRaceCars,drawRacePose} from './race-car-art-v1.10.5.mjs';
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
function preparedSurface(type){
 if(surfaces.has(type))return surfaces.get(type);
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
 surfaces.set(type,c);return c;
}
export async function loadOfflineRaceArt(venue='strip'){
 if(isStreetVenue(venue))return streetRenderer.loadOfflineRaceArt();
 const folder=A+'locations/racetrack/';
 const [sky,sheet,cars]=await Promise.all([
  load(folder+'strip-sky-v1.10.4.webp'),load(folder+'strip-scenery-v1.10.4.webp'),
  loadRaceCars(load,A+'starter-cars/race-v1.5.4/')]);
 return {cars,trackArt:{sky,sheet,verge:preparedSurface('verge'),sand:preparedSurface('sand'),asphalt:preparedSurface('asphalt')}};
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
 const near=cameraM+fy/(h-horizon),end=track.timedLengthM+track.shutdownLengthM;
 ctx.fillStyle='#b39c6b';ctx.fillRect(0,horizon,w,h-horizon);
 // Each row spans the complete width of both lanes. No per-row CSS filters.
 const step=h>900?3:2;
 for(let y=Math.floor(horizon)+1;y<h;y+=step){
  const z=fy/(y-horizon),m=cameraM+z,half=fx*4/z;
  if(m>=EIGHTH_M&&half<cam.x){
   const span=Math.max(w,half*5),grass=art.verge;
   ctx.drawImage(grass,0,mod(m*32,grass.height-3),grass.width,2,cam.x-span,y,2*span,step+1);
  }
  const t=art[trackSurface(m,track)],sand=t===art.sand;
  const sy=mod(m*(sand?88:54),t.height-3);
  ctx.drawImage(t,0,sy,t.width,2,cam.x-half,y,half*2,step+1);
 }
 const far=Math.min(end,cameraM+1000);
 if(far>near){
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
  if(b>a)strip(ctx,cam,-4,4,a,b,line.color);
 }
}
function walls(ctx,cam,track){
 const start=cam.cameraM+4.9,stop=Math.min(EIGHTH_M,track.endM);
 if(stop<=start)return;
 for(const side of [-1,1]){
  const at=(z,h)=>{const p=projectGround(cam,side*4,z);p.y-=cam.focalY*h/p.depth;return p;};
  const face=(a,b,bottom,top,fill)=>poly(ctx,[at(a,bottom),at(b,bottom),at(b,top),at(a,top)],fill);
  const stone=ctx.createLinearGradient(0,cam.horizon-cam.w*.05,0,cam.horizon+cam.w*.08);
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
function floodlight(ctx,cam,side,z){
 const p=projectGround(cam,side*6.4,z);if(!p)return;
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
  const p=projectGround(cam,side*5.4,z);if(!p||p.depth>180)continue;
  const k=cam.fx/p.depth;
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(k/100,k/100);
  ctx.fillStyle='#39434f';ctx.fillRect(-6,-181,12,181);
  ctx.fillStyle=finish?'#be1729':'#102232';ctx.fillRect(-92,-226,184,72);
  ctx.fillStyle=finish?'#fafbf7':'#ea443b';ctx.fillRect(-92,-226,184,6);
  ctx.font='italic 900 39px Arial,sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';ctx.fillText(label,0,-174);
  ctx.restore();
 }
}
function movingTrack(ctx,art,cam,track,lanes){
 const {w,horizon,cameraM}=cam;
 // Keep the distant hills on the horizon with a wider crop in the lobby.
 const skyW=Math.max(w,(horizon+1)*1.5),skyH=skyW/1.5;
 ctx.drawImage(art.sky,(w-skyW)/2,horizon+1-skyH,skyW,skyH);
 if(lanes.length){
  const shade=ctx.createLinearGradient(0,0,0,96);
  shade.addColorStop(0,'#09192f99');shade.addColorStop(1,'#09192f00');
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,Math.min(96,horizon));
 }
 ground(ctx,art,cam,track,lanes);
 const far=cameraM+280;
 for(let i=Math.floor(far/16);i*16>cameraM+5;i--){
  for(const side of [-1,1]){
   const n=mod(i*31+side*17,71)/71;
   const z=i*16+side*3;
   scenery(ctx,art,cam,'bush',side*(24+n*9),z,32,9+n*4);
   if(z>29)scenery(ctx,art,cam,'gums',side*(14+6*n),z,8+6*n,7+5*n);
  }
 }
 // The inner edges always sit outside the walls. Buildings recede towards
 // the centre of the track and pass entirely out of view as the cars advance.
 scenery(ctx,art,cam,'tower',-5.6,16.5,10.2,6.65,1);
 scenery(ctx,art,cam,'stand',5.5,15,13.9,6.4,0);
 for(let z=Math.floor(far/38)*38;z>cameraM+4;z-=38){
  if(z>0&&z<track.timedLengthM+track.shutdownLengthM)for(const side of [-1,1])floodlight(ctx,cam,side,z);
 }
 timingBoards(ctx,cam,track,lanes);
 for(const feet of [60,330,660,1000])marker(ctx,cam,feet*.3048,String(feet)+' ft',false);
 marker(ctx,cam,track.timedLengthM,'FINISH',true);
 walls(ctx,cam,track);
}
export function renderOfflineRace(canvas,atlas,frame,transmission,venue='strip',instruments=null){
 if(isStreetVenue(frame?.track.id??venue))return streetRenderer.renderOfflineRace(canvas,atlas,frame,transmission,venue,instruments);
 const w=canvas.width,h=canvas.height,ctx=canvas.getContext('2d');ctx.clearRect(0,0,w,h);
 if(!frame){
  const cam=raceCamera({distanceM:-3},w,h);
  movingTrack(ctx,atlas.trackArt,cam,{id:'mmc-quarter',timedLengthM:402.336,shutdownLengthM:400,endM:857.336},[]);
  ctx.save();ctx.textAlign='center';ctx.fillStyle='#fff';ctx.shadowColor='#051527';ctx.shadowBlur=7;
  ctx.shadowOffsetY=2;ctx.font='italic 900 '+Math.min(40,Math.round(h*.115))+'px Arial,sans-serif';
  ctx.fillText('MMC QUARTER MILE',w/2,Math.min(60,h*.17),w*.40);ctx.restore();return;
 }
 const own=frame.lanes.find(x=>x.laneId===frame.myLane),follow=frame.lanes.find(x=>x.laneId===frame.followLaneId)??own;
 const cam=raceCamera(follow,w,h);
 movingTrack(ctx,atlas.trackArt,cam,frame.track,frame.lanes);
 if(follow.distanceM<10)tree(ctx,frame.lanes,w,h);
 // Distant first, then foreground; each tyre contact shares the road plane.
 const visible={};
 for(const l of [...frame.lanes].sort((a,b)=>b.distanceM-a.distanceM))visible[l.laneId]=carSprite(ctx,atlas,l,cam);
 drawTyreSmoke(ctx,cam,frame,canvas,visible);
 for(const l of frame.lanes){const x=l.laneId==='left'?14:w-14,align=l.laneId==='left'?'left':'right';
  txt(ctx,l.driverName,x,27,18,'#f0f5fc',align);if(l.slip.rtS!==null)txt(ctx,'RT '+l.slip.rtS.toFixed(3),x,52,20,l.tree.red?'#ff7472':'#ffdf87',align);
  if(l.tree.red)txt(ctx,'RED LIGHT',x,76,18,'#ff7472',align);
  if(l.finishOverlay){txt(ctx,l.slip.etS?.toFixed(3)+' s',x,l.laneId==='left'?88:160,33,'#e0ffc5',align);txt(ctx,(l.slip.trapMph?.toFixed(2)??'—')+' MPH',x,l.laneId==='left'?119:190,28,'#e0ffc5',align);if(l.winLight)txt(ctx,'WIN',x,l.laneId==='left'?151:220,24,'#90ffc0',align);}
 }
 if(instruments){const hud=instruments.getContext('2d');hud.clearRect(0,0,instruments.width,instruments.height);drawRaceInstruments(hud,own,instruments.width,instruments.height);}else drawRaceInstruments(ctx,own,w,h);drawStagingPositionOverlay(ctx,own,w,h);
 // Exactly one cue, on the player's assigned lane, for every venue.
 drawReactionHud(ctx,own.qte,frame.clockS,frame.myLane,w,h);
 // The nose trips the beam before the centre of the car crosses the stripe.
 const finished=own.slip.finished??own.finishOverlay;
 const ft=Math.max(finished?1320:0,Math.round(own.distanceM/.3048));
 txt(ctx,finished?ft+' ft · SHUTDOWN':ft+' / 1320 ft',w/2,24,15,'#dce9f2','center');
}
