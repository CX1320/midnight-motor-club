// MMC Club Sport instrument face. Only the display reads the race snapshot.
// No simulation, engine limits, gearing or traction state are modified.
const TAU=Math.PI*2, START=.76*Math.PI, END=2.24*Math.PI;
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
const angle=(fraction)=>START+(END-START)*fraction;
const circle=(c,x,y,r,fill)=>{c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=fill;c.fill();};
const radial=(c,x,y,r,stops)=>{const g=c.createRadialGradient(x,y,0,x,y,r);for(const [p,color] of stops)g.addColorStop(p,color);return g;};
const linear=(c,x,y,x2,y2,stops)=>{const g=c.createLinearGradient(x,y,x2,y2);for(const [p,color] of stops)g.addColorStop(p,color);return g;};
const arc=(c,x,y,r,a,b,color,width)=>{c.beginPath();c.arc(x,y,r,a,b);c.strokeStyle=color;c.lineWidth=width;c.stroke();};
const line=(c,x,y,x2,y2,color,width)=>{c.beginPath();c.moveTo(x,y);c.lineTo(x2,y2);c.strokeStyle=color;c.lineWidth=width;c.stroke();};
function label(c,value,x,y,size,color,weight=600,face='Arial, sans-serif'){
 c.font=weight+' '+size+'px '+face;c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(String(value),x,y);
}
function capsule(c,x,y,w,h,r,fill,stroke){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
export function instrumentValues(lane){
 const max=lane.swapped?Math.ceil((lane.cutRpm+500)/1000)*1000:lane.modelId==='01'?7000:Math.max(8000,Math.ceil((lane.cutRpm||0)/1000)*1000);
 const rpm=Number.isFinite(lane.rpm)?Math.max(0,lane.rpm):0;
 return {max,needle:angle(clamp(rpm/max,0,1)),mph:Math.round(Math.abs(lane.speedMps||0)*2.236936),gear:lane.gear===0?'N':lane.gear===-1?'R':String(lane.gear??'—'),slip:lane.tractionLoss===true,stalled:lane.engineRunning===false};
}
// 206 x 206 circular gauge at the same lower-left anchor as the old tach.
// The speed and gear use recessed, illuminated digits rather than a separate box.
export function drawRaceInstruments(c,lane,w,h){
 const {max,needle,mph,gear,slip,stalled}=instrumentValues(lane),x=104,y=h-105,r=91;
 c.save();c.translate(x,y);
 // Machined outside rim, stepped bezel, rubber gasket and deep instrument face.
 c.shadowColor='#000b';c.shadowBlur=10;c.shadowOffsetY=4;
 circle(c,0,0,r+5,'#080a0c');c.shadowBlur=0;c.shadowOffsetY=0;
 circle(c,0,0,r+2,linear(c,-62,-72,62,72,[[0,'#e7e9e7'],[.16,'#899095'],[.32,'#c6ccd0'],[.52,'#333a40'],[.73,'#71777a'],[1,'#16191c']]));
 circle(c,0,0,r-2,'#202326');circle(c,0,0,r-5,linear(c,0,-r,0,r,[[0,'#0a0c0d'],[.5,'#44494c'],[1,'#090a0b']]));
 circle(c,0,0,r-9,radial(c,-12,-24,r+23,[[0,'#303438'],[.55,'#171a1d'],[1,'#07090b']]));
 // Fine engraved ticks: five graduations per thousand rpm.
 const steps=max/200;
 arc(c,0,0,75,START,END,'#616568',1);
 arc(c,0,0,77,angle((lane.swapped?lane.cutRpm:max-1000)/max),END,'#ef4943',5);
 for(let j=0;j<=steps;j++){
  const a=angle(j/steps),major=j%5===0,mid=j%5!==0&&j%5===2;
  const inner=major?65:mid?69:72,outer=76,hot=lane.swapped?j*200>=lane.cutRpm:j>=steps-5;
  line(c,Math.cos(a)*inner,Math.sin(a)*inner,Math.cos(a)*outer,Math.sin(a)*outer,hot?'#ff6660':major?'#f3f0e8':'#a8abad',major?2:1);
  if(major)label(c,j/5,Math.cos(a)*55,Math.sin(a)*55,15,hot?'#ff7770':'#f5f0e5',700);
 }
 label(c,'RPM × 1000',0,-27,9,'#c3c5c1',600);
 // Recessed indicator glass. Dark when inactive, amber only when the
 // existing simulation tractionLoss flag is true.
 capsule(c,-30,12,60,15,4,'#080a0b','#3b3c3d');
 if(slip){c.shadowColor='#ffb13b';c.shadowBlur=10;capsule(c,-27,14,54,11,3,'#ffab2c');c.shadowBlur=0;}
 label(c,'SLIP',0,20,9,slip?'#281800':'#686159',800);
 // Lower segmented-look speed and gear window stays clear of the needle's sweep.
 capsule(c,-58,33,116,33,5,'#090c0d','#565b5e');
 capsule(c,-56,35,112,29,3,linear(c,0,35,0,64,[[0,'#1e2725'],[1,'#0c1512']]));
 line(c,15,38,15,61,'#44534a',1);
 label(c,mph,-23,47,24,'#e7ffe1',700,'monospace');label(c,'MPH',-23,59,8,'#9cae99',700);
 label(c,gear,35,47,24,'#e7ffe1',700,'monospace');label(c,'GEAR',35,59,8,'#9cae99',700);
 // Tapered painted needle with a narrow highlight and counterweight.
 c.save();c.rotate(needle);c.shadowColor='#ff4d38';c.shadowBlur=6;
 c.beginPath();c.moveTo(-12,-3);c.lineTo(60,-1.1);c.lineTo(66,0);c.lineTo(60,1.1);c.lineTo(-12,3);c.closePath();
 c.fillStyle='#f65040';c.fill();c.shadowBlur=0;
 line(c,7,-1,61,-.2,'#ffc0a3',.9);c.restore();
 circle(c,0,0,10,linear(c,-5,-7,5,7,[[0,'#bec2c4'],[.45,'#42474a'],[1,'#111416']]));
 circle(c,0,0,6,'#141719');circle(c,-1,-1,2,'#5c5d5e');
 // Subtle curved glass reflection, deliberately away from the figures.
 arc(c,0,0,82,3.77,4.47,'rgba(255,255,255,.12)',2);
 if(stalled){capsule(c,-43,-108,86,18,4,'#200b08','#e26850');label(c,'STALLED',0,-99,11,'#ff9a7f',800);}
 c.restore();
}
