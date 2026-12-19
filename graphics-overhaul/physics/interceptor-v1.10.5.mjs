// Silver Holden Interceptor. The pressed dish stays lit from above while
// the vents and five wheel nuts turn around the axle in the wheel plane.
const TAU=2*Math.PI,SIZE=256;
let cached;
function layer(paint){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=SIZE;
 const c=canvas.getContext('2d');c.translate(SIZE/2,SIZE/2);c.scale(SIZE/2,SIZE/2);
 paint(c);return canvas;
}
function disk(c,x,y,r,fill){
 c.fillStyle=fill;c.beginPath();c.arc(x,y,r,0,TAU);c.fill();
}
function profile(c,stops,light){
 const radial=c.createRadialGradient(0,0,0,0,0,1);
 for(const [r,colour] of stops)radial.addColorStop(r,colour);
 disk(c,0,0,1,radial);
 const sky=c.createLinearGradient(-.32,-1,.32,1);
 for(const [t,colour] of light)sky.addColorStop(t,colour);
 disk(c,0,0,1,sky);
}
function dish(c){
 profile(c,[
  [0,'#41454b'],[.11,'#272b32'],[.14,'#111419'],[.16,'#6b7076'],[.18,'#e7e9ea'],
  [.21,'#868a8e'],[.28,'#cdd0d1'],[.334,'#acb0b5'],[.351,'#626769'],[.395,'#44484c'],
  [.45,'#a5a9ac'],[.49,'#f2f4f3'],[.535,'#bfc3c7'],[.58,'#73767a'],[.62,'#c8cbce'],
  [.715,'#bcc0c4'],[.754,'#81858b'],[.766,'#23282b'],[.78,'#71767c'],[.818,'#f0f1ef'],
  [.844,'#afb3b7'],[.875,'#5e6469'],[.91,'#454950'],[.94,'#babdbf'],[.957,'#f3f5f8'],
  [.975,'#999ea3'],[.986,'#363a3c'],[1,'#101115']
 ],[[0,'#101218aa'],[.22,'#18223936'],[.43,'#ffffff32'],[.66,'#20233149'],[.95,'#fffff320']]);
}
function hardware(c){
 for(let i=0;i<16;i++){
  const a=i*TAU/16,x=.668*Math.cos(a),y=.668*Math.sin(a);
  disk(c,x,y,.078,'#e4e6e6');disk(c,x,y,.071,'#43474b');disk(c,x,y,.061,'#0b0e12');
 }
 for(let i=0;i<5;i++){
  const a=i*TAU/5-TAU/4,x=.269*Math.cos(a),y=.269*Math.sin(a);
  disk(c,x,y,.085,'#e1e3e5');disk(c,x,y,.071,'#25282b');
  c.beginPath();
  for(let j=0;j<6;j++)c.lineTo(x+.045*Math.cos(j*TAU/6),y+.045*Math.sin(j*TAU/6));
  c.closePath();c.fillStyle='#9fa3a8';c.fill();
  disk(c,x,y,.024,'#45494c');
 }
}
// Integrate just the moving hardware over an angular exposure. These buffers
// are shared across the garage, both lanes and all cars for the whole session.
function swept(rotor,span){
 return layer(c=>{
  const n=32;c.globalCompositeOperation='lighter';c.globalAlpha=1/n;
  c.rotate(-span*(n-1)/(2*n));
  for(let i=0;i<n;i++){c.drawImage(rotor,-1,-1,2,2);c.rotate(span/n);}
 });
}
export function stockWheelLayers(){
 if(cached)return cached;
 const rotor=layer(hardware);
 const tyre=layer(c=>profile(c,[[0,'#0d0e10'],[.64,'#101115'],[.69,'#252629'],[.72,'#101216'],
  [.76,'#202125'],[.83,'#222427'],[.9,'#18191c'],[.935,'#242529'],[.97,'#101114'],[1,'#07080b']],
  [[0,'#c8d1dc42'],[.24,'#a5b7d10a'],[.7,'#09090a33'],[1,'#00000091']]));
 cached={tyre,base:layer(dish),rotor,rolling:swept(rotor,TAU/16),fast:swept(rotor,TAU/5)};
 return cached;
}
export function drawInterceptor(ctx,layers,x,y,rx,ry,angle=0,omega=0){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 ctx.drawImage(layers.base,-1,-1,2,2);
 const speed=Math.abs(omega),amount=Math.min(1,speed/24),fast=Math.min(1,Math.max(0,(speed-24)/46));
 const opacity=ctx.globalAlpha;
 // At road speed the repeated pattern would alias backwards. Keep the
 // fully swept layer stationary to avoid subpixel shimmer at grazing angles.
 if(fast<1){
  ctx.save();ctx.rotate(angle);
  if(amount<1){ctx.globalAlpha=opacity*(1-amount);ctx.drawImage(layers.rotor,-1,-1,2,2);}
  if(amount>0){ctx.globalAlpha=opacity*amount*(1-fast);ctx.drawImage(layers.rolling,-1,-1,2,2);}
  ctx.restore();
 }
 if(fast>0){ctx.globalAlpha=opacity*fast;ctx.drawImage(layers.fast,-1,-1,2,2);}
 ctx.restore();
}
export function drawStockWheel(ctx,x,y,rx,ry,angle,omega){
 const layers=stockWheelLayers();
 ctx.drawImage(layers.tyre,x-rx,y-ry,2*rx,2*ry);
 drawInterceptor(ctx,layers,x,y,rx*.665,ry*.665,angle,omega);
}
