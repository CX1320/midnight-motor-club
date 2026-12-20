// Sidewall and forged wheel are separate. Only the tyre compresses at
// the road. The rim and beadlock stay circular in wheel space.
const textures=new Map(),tau=2*Math.PI;
function lettering(c,mark,skinny,r){
 const paint=mark==='HOOSIER'?'#faf6e7':mark==='M/T'?'#ffd038':'#c1cad2';
 for(const angle of [0,Math.PI]){
  c.save();c.rotate(angle);
  c.strokeStyle=paint;c.lineWidth=4;
  c.beginPath();c.arc(0,0,174,-.46,.46);c.stroke();
  c.fillStyle=paint;c.font='italic 1000 '+(skinny?29:34)+'px Arial';c.textAlign='center';c.textBaseline='middle';
  const step=Math.min(.21,1.95/mark.length);
  c.rotate(-step*(mark.length-1)/2);
  for(const letter of mark){c.fillText(letter,0,-(180+r)/2,30);c.rotate(step)}
  c.restore();
 }
}
// Ordinary road upgrades retain the original wheel style on both axles.
export function roadLettering(ctx,x,y,rx,ry,gear,angle){
 const key='road/'+gear.mark+'/'+gear.rim;
 if(!textures.has(key)){
  const cv=document.createElement('canvas');cv.width=cv.height=384;
  const c=cv.getContext('2d');c.translate(192,192);
  lettering(c,gear.mark,true,Math.max(126,gear.rim*190));
  textures.set(key,cv);
 }
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.rotate(angle);
 ctx.drawImage(textures.get(key),-1,-1,2,2);ctx.restore();
}
function face(mark,skinny,ratio){
 const key=[mark,skinny,ratio].join('/');
 if(textures.has(key))return textures.get(key);
 const cv=document.createElement('canvas');cv.width=cv.height=384;
 const c=cv.getContext('2d');c.translate(192,192);
 function disc(r,fill,x=0,y=0){
  c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=fill;c.fill();
 }
 function metal(...colors){
  const g=c.createLinearGradient(-90,-90,90,90);
  colors.forEach((x,i)=>g.addColorStop(i/(colors.length-1),x));return g;
 }
 const silver=metal('#384251','#eef5ff','#87909e','#fff','#4f5a68','#bcc4cd','#484f57');
 const dark=metal('#2a3240','#5b626b','#121823','#383c41','#060911');
 const ring=c.createRadialGradient(0,0,105,0,0,191);
 ['#08090c','#34363d','#17191f','#2a2b31','#07080c'].forEach((col,i)=>ring.addColorStop(i/4,col));
 disc(191,ring);
 const r=ratio*190;
 lettering(c,mark,skinny,r);
 disc(r,silver);disc(r*.963,dark);disc(r*.84,silver);disc(r*.79,'#0b0f14');disc(r*.63,'#303639');disc(r*.58,'#13171d');
 for(let i=0;i<10;i++){
  c.rotate(tau/10);
  c.fillStyle=i%2?'#424952':'#686f79';
  c.beginPath();c.moveTo(-r*.1,-.19*r);c.lineTo(-r*.055,-.84*r);c.lineTo(r*.12,-.84*r);c.lineTo(r*.07,-.16*r);c.fill();
  c.fillStyle='#181e27';c.fillRect(-.032*r,-.77*r,.105*r,.56*r);
 }
 disc(.33*r,silver);disc(.3*r,dark);
 for(let i=0;i<5;i++){c.rotate(tau/5);disc(.05*r,'#070b11',0,.23*r);disc(.029*r,'#cbd2d7',0,.23*r)}
 disc(.138*r,silver);disc(.109*r,'#222832');
 if(!skinny)for(let i=0;i<20;i++){
  c.rotate(tau/20);disc(r*.044,'#06090a',0,.905*r);disc(r*.03,'#e6edf3',0,.905*r);
 }
 textures.set(key,cv);return cv;
}
export function dragWheel(ctx,x,y,rx,ry,gear,angle,motion,twist){
 const texture=face(gear.mark,gear.skinny,gear.rim);
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 ctx.save();ctx.scale(1+motion.bulge,1+motion.growth);ctx.rotate(angle+twist);
 ctx.drawImage(texture,-1,-1,2,2);ctx.restore();
 if(!gear.skinny&&motion.wrinkle>.02){
  ctx.save();ctx.scale(1+motion.bulge,1+motion.growth);
  ctx.strokeStyle='rgba(1,2,5,'+motion.wrinkle*.63+')';ctx.lineWidth=.033;
  for(let i=-4;i<=4;i++){
   const a=i*.22+angle%.22;
   ctx.save();ctx.rotate(a);ctx.beginPath();ctx.moveTo(0,.94);ctx.quadraticCurveTo(.09,.82,twist*.8,gear.rim);ctx.stroke();ctx.restore();
  }
  ctx.restore();
 }
 ctx.beginPath();ctx.arc(0,0,gear.rim+.012,0,tau);ctx.clip();ctx.rotate(angle);
 ctx.drawImage(texture,-1,-1,2,2);ctx.restore();
}
