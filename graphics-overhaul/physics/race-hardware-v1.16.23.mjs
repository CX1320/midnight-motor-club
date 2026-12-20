import {raceFittings} from './vehicle-mounts-v1.16.21.mjs';
// Local coordinates for each independently drawn half of the race sheets.
// Window polygons keep the braces behind the glass. Packs clear the plate and attach to the rear panel.
const mount={
 '01':[[110,203,0,[289,41,340,42,338,52,321,49],[369,59,391,78,400,111,381,88]],
       [435,203,0,[206,42,251,41,221,50,207,61],[154,82,174,59,162,89,143,115]],
       [218,228,0,[146,70,352,70,370,112,106,113]],
       [323,228,0,[191,70,390,70,433,113,174,112]]],
 '02':[[163,222,0,[185,52,333,43,332,85,140,89],[384,72,397,85,406,126,391,117]],
       [378,222,0,[205,42,351,52,404,89,210,84],[140,88,158,71,151,116,133,129]],
       [247,244,0,[178,72,366,72,380,126,139,126]],
       [297,244,0,[176,72,364,72,403,126,159,126]]],
 '03':[[168,232,0,[161,46,328,39,329,81,98,87],[405,83,424,100,439,135,416,117]],
       [381,232,0,[213,40,377,45,451,89,217,81],[119,99,138,81,127,117,104,135]],
       [255,224,0,[194,49,366,49,385,100,154,100]],
       [288,224,0,[174,49,346,49,390,100,155,100]]]
};
function line(c,x,y,u,v,width,color){
 c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=width;c.strokeStyle=color;c.stroke();
}
function glass(c,points,net=false){
 if(!points)return;
 c.save();c.beginPath();
 for(let i=0;i<8;i+=2)c.lineTo(points[i],points[i+1]);
 c.closePath();c.clip();c.globalAlpha=.66;
 if(net){
  c.fillStyle='#09121a44';c.fill();
  const x=Math.min(points[0],points[6]),y=points[1]-25;
  for(let i=0;i<90;i+=6){
   line(c,x+i-10,y,x+i+10,y+100,2,'#090e13');
   line(c,x-15,y+i,x+76,y+i+15,1.6,'#090e13');
  }
 }else{
  const x=(points[0]+points[2])/2,y=points[1],h=points[5]-y;
  for(const sign of [-1,1]){
   line(c,x-sign*1.15*h,y-7,x+sign*1.15*h,y+h+7,5,'#050912');
   line(c,x-sign*1.15*h,y-7,x+sign*1.15*h,y+h+7,1.7,'#8997ac');
  }
 }
 c.restore();
}
function pack(c,x,y,chute,dir,spread){
 c.save();c.translate(x,y);
 // The yoke stays attached after the bag opens.
 for(const sign of [-1,1]){
  line(c,sign*21,22,sign*8,0,4,'#11151d');
  line(c,sign*21,21,sign*8,0,1.4,'#929ba7');
 }
 c.save();c.scale(1.55,1.5);
 c.fillStyle='#080b12aa';c.fillRect(-17,-13,36,31);
 const shade=c.createLinearGradient(0,-16,0,16);
 shade.addColorStop(0,'#58606b');shade.addColorStop(.25,'#272d36');shade.addColorStop(1,'#090c12');
 c.fillStyle=shade;c.beginPath();c.roundRect(-16,-15,32,30,3);c.fill();
 c.strokeStyle='#646b78';c.lineWidth=.7;c.stroke();
 for(const sign of [-1,1]){
  line(c,-13,sign*13,13,sign*13,1.2,'#0d1017');
  line(c,-12,sign*12,12,sign*12,.55,'#959ba8');
 }
 for(const edge of [-1,1]){
  line(c,edge*11,-15,edge*11,15,3,'#11141b');
  line(c,edge*13,-14,edge*13,14,.7,'#78808b');
 }
 if(chute.phase==='packed'){
  line(c,-15,-12,15,12,2,'#101319');line(c,15,-12,-15,12,2,'#101319');
  line(c,-4,0,4,0,2.4,'#d3d4cf');line(c,2,0,5,9,2,'#ea4127');
  line(c,5,9,9,6,2,'#ff6036');
 }
 c.restore();
 if(chute.torn){
  const age=chute.age??0,t=Math.min(age,1.8),side=dir?-dir:1;
  const endX=side*(68+Math.min(1,age*4)*47)+spread*95,endY=42+Math.sin(age*14)*19;
  if(!chute.gone)line(c,0,0,endX,endY,2.5,'#ada79a');
  if(!chute.gone||age<1.8){
   c.translate(endX+(chute.gone?side*t*174:0),endY+(chute.gone?t*t*44:0));
   for(let i=0;i<8;i++){
    const y=i*5-20,tip=side*(60+25*Math.sin(i*19+age*5));
    c.fillStyle=i%2?'#db8431':'#212332';c.beginPath();c.moveTo(0,0);
    c.quadraticCurveTo(tip*.52,y*2,tip,y*2.6+Math.sin(age*26+i)*17);
    c.lineTo(tip*.63,y*.6+6);c.closePath();c.fill();
   }
  }
 }else if(chute.phase!=='packed'&&chute.phase!=='failed'){
  const length=Math.min(chute.airTravelM/4.5,1),fill=Math.min(1,Math.max(0,(chute.airTravelM-4.5)/10));
  const u=(dir*245+spread*103)*length,v=(chute.phase==='collapsed'?116:-95)*length;
  const r=5+fill*92;
  line(c,0,0,u*.55,v*.55,3.5,'#171a22');
  for(let i=0;i<8;i++){
   const a=i*Math.PI/4;
   line(c,u*.55,v*.55,u+r*Math.cos(a),v+r*Math.sin(a),.8,'#c1b8a5');
  }
  c.translate(u,v);c.scale(.66,1);
  for(let i=0;i<12;i++){
   c.rotate(Math.PI/6);
   c.beginPath();c.moveTo(0,0);c.lineTo(r,0);c.quadraticCurveTo(1.16*r,.3*r,.866*r,.5*r);c.closePath();
   c.fillStyle=i%2?'#e2943b':'#252934';c.fill();c.strokeStyle='#121721';c.lineWidth=1;c.stroke();
  }
  c.beginPath();c.arc(0,0,r*.16,0,Math.PI*2);c.fillStyle='#131720';c.fill();
 }
 c.restore();
}
export function drawRaceHardware(ctx,lane,pose){
 const level=lane.cage,packs=lane.canopies??[];
 if(!packs.length&&level!=='6.00'&&level!=='unlimited')return;
 const right=lane.laneId==='right',near=pose==='close';
 const [x,y,,window,side]=raceFittings(lane.modelId,right)??(mount[lane.modelId]??mount['01'])[(near?0:2)+Number(right)];
 ctx.save();ctx.scale(2,2);
 if(level==='6.00'||level==='unlimited')glass(ctx,window);
 if(level==='unlimited'&&!right)glass(ctx,side,true);
 packs.forEach((chute,i)=>{
  const offset=packs.length===1?0:i?1:-1;
  if(lane.fx?.tear&&i===(lane.fx.has('chute1')?1:0))chute={...chute,phase:'failed',torn:true,gone:lane.fx.detach,age:lane.age};
  pack(ctx,x+offset*29,y,chute,near?(right?1:-1):0,offset);
 });
 ctx.restore();
}

export function garageMount(car){
 // Locate opaque bumper pixels on the approved profile, above the tyre centre.
 const y=Math.round(car.axles[0][1]-car.diameter*.49);
 const px=car.body.getContext('2d').getImageData(0,y-7,110,15).data;
 for(let x=0;x<110;x++)for(let j=0;j<15;j++)if(px[(j*110+x)*4+3]>200)return {x,y};
 return {x:18,y};
}
export function drawGaragePacks(ctx,anchor,count){
 const {x,y}=anchor;
 for(let i=count-1;i>=0;i--){
  const left=x-13-i*5,top=y-i*5;
  for(const slope of [0,15]){
   line(ctx,x+7,y+slope,left,top,4,'#0c1017');
   line(ctx,x+6,y+slope-1,left,top-1,1.4,'#a9adb0');
  }
  ctx.save();ctx.translate(left,top);ctx.rotate(-.08);ctx.scale(.39,.62);
  pack(ctx,0,0,{phase:'packed'},0,0);ctx.restore();
 }
}
