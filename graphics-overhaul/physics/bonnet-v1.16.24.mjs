// Local millimetre-like drawing units, scaled to the projected bonnet.
// The rear camera sees the back of the housings, not the intake trumpets.
function paint(c,x,y,w,h,stops){
 const g=c.createLinearGradient(x,y,w,h);
 stops.forEach((k,i)=>g.addColorStop(i/(stops.length-1),k));return g;
}
const chrome=['#222935','#828c97','#fcfbec','#b2bfcb','#424e5f','#151c25','#909ca8'];
const gun=['#0a0e15','#525c69','#293644','#141920'];
function box(c,x,y,w,h,r,fill){
 c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();c.strokeStyle='#10131cd9';c.lineWidth=1.4;c.stroke();
}
function disk(c,x,y,w,h,fill){
 c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fillStyle=fill;c.fill();
}
function tube(c,x,y,u,v,x1,y1,width,colour){
 c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(u,v,x1,y1);c.lineWidth=width;c.strokeStyle=colour;c.stroke();
}
function snail(c,x,y,size,mirror,view,t){
 c.save();c.translate(x,y);c.scale(mirror*size,size);
 const side=view==='side',rear=view==='race',q=side?.45:rear?.71:.9;
 const metal=paint(c,-25,-34,20,42,chrome),iron=paint(c,0,-32,0,38,['#342829','#9b7455','#574641','#1f242a']);
 const dx=side?-30:-14;
 tube(c,dx,7,dx-19,12,dx-16,42,18,iron);
 disk(c,dx,0,24,29,iron);
 box(c,dx-3,-18,23-dx,39,7,paint(c,0,-18,0,21,gun));
 tube(c,-1,-22,43,-28,35,32,19,'#181c23');
 tube(c,-1,-22,43,-28,35,32,15,metal);
 tube(c,35,16,35,24,35,34,17,'#19232b');
 for(const k of [17,27])tube(c,35,k,35,k+1,35,k+3,18,'#b3beca');
 disk(c,0,0,35*q,34,'#0b1017');disk(c,0,-1,33*q,32,rear?iron:metal);
 c.scale(q,1);
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4;
  disk(c,Math.cos(a)*28,Math.sin(a)*28,1.85,1.85,'#171c23');
 }
 disk(c,3,0,23,23,paint(c,-16,-22,23,21,chrome));
 disk(c,3,0,19,19,'#080d14');
 if(rear)disk(c,3,0,16,16,iron);
 else{
  c.save();c.translate(3,0);c.rotate(t*35);
  for(let k=0;k<11;k++){
   c.rotate(Math.PI*2/11);c.beginPath();c.moveTo(2,0);c.quadraticCurveTo(12,-5,17,2);
   c.lineTo(16,5);c.quadraticCurveTo(12,-1,2,2);c.fillStyle=k%2?'#9da4ab':'#647380';c.fill();
  }
  c.restore();
 }
 disk(c,3,0,5,5,metal);c.restore();
}
function blower(c,view,t,throttle){
 const side=view==='side',rear=view==='race',metal=paint(c,0,-46,0,-3,chrome);
 box(c,-56,-12,112,17,4,'#1a202c');
 box(c,-51,-45,102,38,8,metal);
 for(let k=-41;k<=42;k+=10)box(c,k,-40,4,29,1,metal);
 box(c,-44,-52,87,9,2,'#606b76');
 if(!rear){
  box(c,40,-36,15,41,4,'#10141b');disk(c,46,-29,11,16,metal);
  disk(c,47,-29,8,12,'#0e151e');
  for(let i=0;i<5;i++)disk(c,47+5*Math.cos(t*30+1.257*i),-29+8*Math.sin(t*30+1.257*i),1.4,2,'#c5cbd2');
 }
 box(c,-55,-83,113,34,13,paint(c,0,-83,0,-49,chrome));
 if(!rear){
  c.save();if(side){c.translate(48,0);c.scale(.25,1)}
  else{c.translate(12,0);c.scale(.88,1)}
  box(c,-47,-81,99,31,9,'#17202a');
  for(const x of [-30,2,34]){
   disk(c,x,-66,14,14,'#d7dbdc');disk(c,x,-66,12,12,'#0b1015');
   disk(c,x,-66,11.5,Math.max(1,10-9*throttle),'#c13a23');
   box(c,x-12,-67,24,2,0,'#dbad70');
  }
  c.restore();
 }else box(c,-44,-72,88,10,4,'#212b36');
 for(const k of [-1,1])tube(c,k*25,-40,k*28,-25,k*38,3,4,'#141820');
}
// Recess the casing into the panel. Split twin cutouts share depth, with
// the far bank drawn first. The side camera sees the two housings in line.
function mouth(c,width,side){
 const dy=side?2:8;
 c.save();c.scale(1,dy/width);
 const shade=c.createRadialGradient(0,0,0,0,0,width*1.38);
 shade.addColorStop(.45,'#10151ccc');shade.addColorStop(1,'#14182400');
 disk(c,-4,1,width*1.4,width*1.35,shade);c.restore();
 disk(c,0,0,width+1,dy+1.3,'#b8b8ae');
 disk(c,0,0,width,dy,'#101722');
}
function compressor(c,view,t,direction){
 const side=view==='side',rear=view==='race';
 const steel=paint(c,0,-41,0,4,['#292a32','#cab599','#5b4842','#241f20']);
 // Bend back into the bay behind the cold housing.
 c.save();c.scale(side?1:direction,1);
 tube(c,-5,-21,-54,-41,-55,10,17,'#1b1e22');
 tube(c,-5,-21,-54,-41,-55,10,14,steel);
 tube(c,-7,-25,-49,-40,-52,4,2,'#ded0b1');
 tube(c,-42,-29,-42,-28,-46,-21,4,'#958779');
 c.restore();
 snail(c,side?15:3,-21,1,side?1:direction,view,t);
 if(!rear&&side){
  box(c,27,-31,18,23,4,paint(c,0,-31,0,-8,chrome));
  disk(c,45,-19,4,14,'#cad2d5');disk(c,46,-19,3,12,'#0c1119');
 }
}
export function bonnet(c,s,plane,view){
 const kind=s.appearance?.induction??(s.supercharger?'supercharger':s.turbo?'turbo':'');
 if(!kind||s.fx?.blowerLost)return;
 const race=view==='race',side=view==='side',t=s.engineRunning?s.time??0:0;
 const twin=s.appearance?.turbos===2&&kind==='turbo',blown=kind==='supercharger';
 const scale=plane.unit*(blown?1.06:twin?.87:1.03);
 const flip=race&&s.laneId==='right'?-1:1;
 for(const bank of twin&&!side?[1,-1]:[0]){
  const depth=blown?.46:s.appearance?.exit==='hood'?.505:.54;
  const [x,y]=plane.at(depth,bank*(race?.27:.215),blown?24:18);
  c.save();c.translate(x,y);c.scale(flip*scale/100,scale/100);
  if(race)c.rotate(.16);
  if(!race)mouth(c,blown?58:57,side);
  c.beginPath();c.rect(-100,-140,200,side?140:race?146:144);c.clip();
  c.translate(0,Math.sin(t*78)*.65);
  if(blown){
   c.translate(0,15);
   if(!side&&!race)c.transform(.93,-.055,.12,1,0,0);
   blower(c,view,t,s.throttle??0);
  }else compressor(c,view,t,bank||1);
  c.restore();
 }
}
