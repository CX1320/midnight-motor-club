// Original MMC assets only: separate, non-mirrored rear body sprites and
// animated wheel layers from the approved starter sheets; original track art.
const A='graphics-overhaul/assets/';
const files={'01':'car01_vx_commodore_executive.png','02':'car02_ke70_corolla.png','03':'car03_x3_hyundai_excel.png'};
const art={
 '01':{wheel:[53,345,130,127],left:[[324,225,78,102],[453,235,37,72]],right:[[167,225,78,102],[37,235,37,72]]},
 '02':{wheel:[52,324,128,128],left:[[326,229,73,103],[452,238,30,67]],right:[[171,229,73,103],[37,238,30,67]]},
 '03':{wheel:[49,337,134,133],checker:true,left:[[344,221,74,100],[457,235,30,66]],right:[[156,221,74,100],[31,235,30,66]]}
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
export async function loadOfflineRaceArt(){
 const [staging,downtrack,sand,...sheets]=await Promise.all([
  ...['staging-night','downtrack-night','sandtrap-night'].map(x=>load(A+'locations/racetrack/'+x+'.webp')),
  ...Object.values(files).map(x=>load(A+'starter-cars/'+x))]);
 const cars=Object.fromEntries(Object.keys(files).map((id,i)=>{
  const im=sheets[i],p=art[id];if(im.width!==2172||im.height!==724)throw Error('Unexpected approved sprite dimensions for '+id);
  return [id,{left:crop(im,[1190,0,490,310],p.checker),right:crop(im,[1680,0,492,310],p.checker),wheel:crop(im,p.wheel,p.checker),geometry:p}];
 }));
 return {staging,downtrack,sand,cars};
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
function wheel(ctx,im,x,y,w,h,angle){
 ctx.save();ctx.translate(x,y);ctx.scale(w/h,1);ctx.rotate(angle);ctx.drawImage(im,-h/2,-h/2,h,h);ctx.restore();
}
function carSprite(ctx,atlas,lane,follow,w,h){
 const sprite=atlas.cars[lane.modelId];if(!sprite)return;
 const id=lane.laneId,rel=lane.distanceM-follow.distanceM;
 // Perspective at a fixed low follow offset. An overtaking car grows as
 // it approaches, and disappears behind the follow camera rather than
 // being teleported to a fixed lane marker.
 const depth=7.2+rel;if(depth<1.4)return;
 const scale=clamp(7.2/depth,.015,2.2);
 if(scale<.035)return;
 const baseW=w*.35*(lane.modelId==='01'?1:.84),sw=baseW*scale,sh=sw*310/490;
 const side=id==='left'?-1:1,x=w/2+side*w*.226*scale+(lane.lateralM-(id==='left'?-2:2))*w*.075*scale;
 const ground=h*.46+h*.36*scale,bodyY=ground-sh*.80-lane.heaveM*scale*35;
 ctx.save();
 ctx.translate(x-sw/2,bodyY);ctx.scale(sw/490,sh/310);ctx.translate(245,155);ctx.rotate(clamp(lane.yawRad*.45+lane.rollRad+lane.pitchRad*.6,-.65,.65));ctx.translate(-245,-155);
 ctx.fillStyle='rgba(0,0,0,.38)';ctx.beginPath();ctx.ellipse(245,260,205,24,0,0,Math.PI*2);ctx.fill();
 const coords=sprite.geometry[id],near=id==='left'?'rearRight':'rearLeft',far=id==='left'?'frontRight':'frontLeft';
 for(let i=0;i<coords.length;i++){const [wx,wy,ww,wh]=coords[i];wheel(ctx,sprite.wheel,wx,wy,ww,wh,lane.wheelRotation?.[i===0?near:far]??0);}
 ctx.drawImage(sprite[id],0,0,490,310);ctx.restore();
}
function roadMotion(ctx,follow,w,h){
 // Project road-side reflector marks and transverse distance markings from
 // their world positions. The lane scenery remains in the camera frame.
 const horizon=h*.45;
 for(let i=0;i<20;i++){
  const z=3+i*5-((follow.distanceM%5+5)%5);if(z<2)continue;
  const p=5/z,yy=horizon+(h-horizon)*p*.62;if(yy>h)continue;
  const off=w*.30*p;ctx.fillStyle='rgba(218,208,174,.72)';
  for(const s of [-1,1])ctx.fillRect(w/2+s*off-2,yy,Math.max(2,10*p),Math.max(1,4*p));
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
 const im=follow.distanceM>=frame.track.timedLengthM+frame.track.shutdownLengthM-20?atlas.sand:follow.distanceM>30?atlas.downtrack:atlas.staging;
 cover(ctx,im,w,h);roadMotion(ctx,follow,w,h);
 if(follow.distanceM<10)tree(ctx,frame.lanes,w,h);
 // Distant first, then foreground, so the camera sees natural overtakes.
 for(const l of [...frame.lanes].sort((a,b)=>b.distanceM-a.distanceM))carSprite(ctx,atlas,l,follow,w,h);
 for(const l of frame.lanes){const x=l.laneId==='left'?14:w-14,align=l.laneId==='left'?'left':'right';
  txt(ctx,l.driverName,x,27,18,'#f0f5fc',align);if(l.slip.rtS!==null)txt(ctx,'RT '+l.slip.rtS.toFixed(3),x,52,20,l.tree.red?'#ff7472':'#ffdf87',align);
  if(l.tree.red)txt(ctx,'RED LIGHT',x,76,18,'#ff7472',align);
  if(l.finishOverlay){ctx.fillStyle='rgba(34,112,84,.18)';ctx.fillRect(l.laneId==='left'?0:w/2,0,w/2,h);txt(ctx,l.slip.etS?.toFixed(3)+' s',x,l.laneId==='left'?88:160,33,'#e0ffc5',align);txt(ctx,(l.slip.trapMph?.toFixed(2)??'—')+' MPH',x,l.laneId==='left'?119:190,28,'#e0ffc5',align);if(l.winLight)txt(ctx,'WIN',x,l.laneId==='left'?151:220,24,'#90ffc0',align);}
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
 txt(ctx,Math.max(0,Math.min(1320,Math.round((own.distanceM+2)*3.28084)))+' / 1320 ft',w/2,24,15,'#dce9f2','center');
}
