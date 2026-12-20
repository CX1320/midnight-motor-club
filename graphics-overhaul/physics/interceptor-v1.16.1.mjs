// Wheel-space units are rim radii. +Z points out of the wheel, +Y down.
// Revolve this section around the axle. Each row is [radius, depth,
// finish for the strip ending here]. The lip sits in front of the dish.
const TAU=2*Math.PI,VENT_Z=-.085;
const steel=[
 [0,-.17,0],[.119,-.17,.15],[.135,-.13,.26],[.151,-.096,.58],
 [.17,-.094,1.04],[.192,-.135,.76],[.325,-.135,.89],[.363,-.13,.66],
 [.395,-.09,.86],[.437,-.043,.96],[.463,-.032,1.05],[.496,-.03,1.06],
 [.52,-.04,1.0],[.555,-.069,.93],[.582,VENT_Z,.78],[.765,VENT_Z,1],
 [.778,-.103,.18],[.79,-.109,.20],[.80,-.066,.53],[.811,-.048,1.09],
 [.849,-.042,1.09],[.878,-.057,.78],[.901,-.074,.52],[.924,-.072,.74],
 [.94,-.019,.95],[.951,-.002,1.12],[.975,0,1.25],[.988,-.003,1.03],[1,-.01,.38]
];
const views=new Map();
const clamp=v=>Math.max(0,Math.min(1,v));
// Directional skylight and reflected ground. Light stays in camera space,
// including on the six flats of each nut as it turns under the wheel arch.
function silver(nx,ny,nz,finish,y){
 const sky=clamp(.48-.48*ny+.21*nz),reflection=-2*ny*nz;
 const shine=Math.pow(clamp(-.67*ny+.742*nz),16);
 const stripe=Math.exp(-Math.abs(reflection-.13)*15);
 return (46+138*sky+83*shine+44*stripe+24*Math.abs(nx))*finish*(.65+.35*clamp(1.12+y));
}
// A small software depth buffer keeps the same 3D model available on Canvas
// phones and handheld browsers without creating a WebGL context per wheel.
export function makeRimModel(cosine,height=256){
 const c=Math.max(.08,Math.min(1,cosine)),s=Math.sqrt(1-c*c);
 const width=2*Math.ceil(height*c/2),n=height*width,half=height/2;
 const outside=new Uint8Array(n),depth=new Float32Array(n),light=new Uint8ClampedArray(n),vent=new Uint8Array(n);
 depth.fill(-Infinity);
 const px=x=>width*.5*(1+x/c);
 function point(x,y,z){
  return [px(x*c+z*s),half*(1+y),z*c-x*s];
 }
 // Orthographic projection in the sprite's measured axle plane. The same
 // depth test resolves the near lip, vent wall, centre boss and fasteners.
 function triangle(a,b,d,value,band=false){
  const ax=a[0],ay=a[1],bx=b[0]-ax,by=b[1]-ay,dx=d[0]-ax,dy=d[1]-ay;
  const det=bx*dy-by*dx;if(Math.abs(det)<1e-7)return;
  const x0=Math.max(0,Math.ceil(Math.min(ax,b[0],d[0])-.5)),x1=Math.min(width-1,Math.floor(Math.max(ax,b[0],d[0])-.5));
  const y0=Math.max(0,Math.ceil(Math.min(ay,b[1],d[1])-.5)),y1=Math.min(height-1,Math.floor(Math.max(ay,b[1],d[1])-.5));
  const bz=b[2]-a[2],dz=d[2]-a[2];
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const u=((x+.5-ax)*dy-(y+.5-ay)*dx)/det;
   const v=((y+.5-ay)*bx-(x+.5-ax)*by)/det;
   if(u< -1e-6||v< -1e-6||u+v>1.000001)continue;
   const k=y*width+x,z=a[2]+u*bz+v*dz;
   if(outside[k]||z<depth[k])continue;
   depth[k]=z;light[k]=value;vent[k]=band?1:0;
  }
 }
 function revolve(profile,steps,x=0,y=0,phase=0){
  const delta=TAU/steps;
  let last;
  for(let j=0;j<profile.length;j++){
   const [r,z,finish]=profile[j],ring=[];
   for(let i=0;i<steps;i++){
    const t=phase+delta*i;
    ring.push(point(x+r*Math.cos(t),y+r*Math.sin(t),z));
   }
   if(last){
    const dr=r-profile[j-1][0],dz=z-profile[j-1][1],len=Math.hypot(dr,dz);
    const radial=-dz/len,axial=dr/len;
    const isVent=z===VENT_Z&&profile[j-1][1]===VENT_Z;
    for(let i=0;i<steps;i++){
     const t=phase+delta*(i+.5),nx=radial*Math.cos(t),ny=radial*Math.sin(t);
     const k=(i+1)%steps;
     const lum=silver(nx*c+axial*s,ny,axial*c-nx*s,finish,y+r*Math.sin(t));
     triangle(last[i],ring[i],ring[k],lum,isVent);
     triangle(last[i],ring[k],last[k],lum,isVent);
    }
   }
   last=ring;
  }
 }
 revolve(steel,192);
 // Stop the rear of the barrel at the tyre bead. Camera-space depth steps
 // cast a narrow contact shadow into the pressed channels and hub recess.
 for(let k=0;k<n;k++){
  const x=k%width,y=Math.floor(k/width);
  if((2*(x+.5)/width-1)**2+(2*(y+.5)/height-1)**2>1){
   outside[k]=1;depth[k]=-Infinity;light[k]=0;vent[k]=0;continue;
  }
  let shadow=0;
  for(const d of [1,3,6]){
   const left=x>=d?depth[k-d]:-Infinity,right=x+d<width?depth[k+d]:-Infinity;
   const above=y>=d?depth[k-d*width]:-Infinity;
   const jump=Math.max(left,right,above)-depth[k];
   shadow+=clamp((jump-d*2/width)/.08);
  }
  light[k]*=1-shadow*.145;
 }
 // Inverse project only visible samples of the perforated annulus. At each
 // aperture intersect the viewing ray with the back of the stamped sheet.
 // At shallow angles the inner wall obscures the far edge of the opening.
 const holes=[];
 for(let k=0;k<n;k++)if(vent[k]){
  const x=(2*(k%width+.5)/width-1)-s*VENT_Z/c,y=2*(Math.floor(k/width)+.5)/height-1;
  holes.push({k,x,y,angle:Math.atan2(y,x)});
 }
 const fixedDepth=depth.slice(),fixedLight=light.slice();
 const socket=[[0,-.134,0],[.062,-.134,.16],[.075,-.123,.46],[.085,-.135,1.06]];
 const nut=[[.052,-.133,0],[.052,-.052,.92],[.043,-.037,1.16],[.032,-.037,1.08],[.026,-.047,.51],[0,-.047,.39]];
 function render(angle){
  depth.set(fixedDepth);light.set(fixedLight);
  const step=TAU/16;
  for(let i=0;i<holes.length;i++){
   const {k,x,y,angle:a}=holes[i],t=angle+Math.round((a-angle)/step)*step;
   const u=x-.67*Math.cos(t),v=y-.67*Math.sin(t),q=u*u+v*v;
   if(q>.077**2)continue;
   if(q>.066**2){light[k]=v>0?224:65;continue;}
   const travel=.011*s/c;
   light[k]=(u+travel)**2+v*v<.066**2?12:35+48*clamp(v/.066+.5);
  }
  for(let i=0;i<5;i++){
   const t=angle+i*TAU/5-TAU/4,x=.265*Math.cos(t),y=.265*Math.sin(t);
   revolve(socket,16,x,y,t);
   revolve(nut,6,x,y,t);
  }
  return light;
 }
 return {width,height,render,depth,fixedDepth,point};
}
const canv=(w,h)=>{const a=document.createElement('canvas');a.width=w;a.height=h;return a;};
function buildView(cosine){
 // Two samples per axis keep the lip smooth when projected nearly edge-on.
 const model=makeRimModel(cosine,cosine>.36?288:448),{render,fixedDepth}=model;
 const width=model.width/2,height=model.height/2;
 const surface=canv(width,height),ctx=surface.getContext('2d');
 const image=ctx.getImageData(0,0,width,height),data=image.data;
 let lastPhase,lastMix;
 // Only average the small rotating assembly at this angle once. At speed
 // use a stable exposure instead of aliasing the vents backwards.
 function exposure(){
  const sum=new Uint16Array(fixedDepth.length);
  for(let j=0;j<16;j++){
   const pixels=render(j*TAU*5/256);
   for(let k=0;k<sum.length;k++)sum[k]+=pixels[k];
  }
  return Uint8ClampedArray.from(sum,v=>v/16);
 }
 // Prepare the exposure alongside the car art, before staging or an overtake.
 const blur=exposure();
 function frame(angle,speed){
  const mix=clamp((speed-3)/38),phase=mix===1?0:angle;
  if(phase===lastPhase&&mix===lastMix)return surface;

  const pixels=mix===1?blur:render(phase);
  const blend=mix>0&&mix<1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const a=4*y*width+2*x,b=a+model.width,k=4*(y*width+x);
   const count=(fixedDepth[a]>-Infinity)+(fixedDepth[a+1]>-Infinity)+
    (fixedDepth[b]>-Infinity)+(fixedDepth[b+1]>-Infinity);
   if(!count)continue;
   let v=(pixels[a]+pixels[a+1]+pixels[b]+pixels[b+1])/count;
   if(blend)v+=((blur[a]+blur[a+1]+blur[b]+blur[b+1])/count-v)*mix;
   data[k]=v*.97;data[k+1]=v;data[k+2]=v*1.04;data[k+3]=count*255/4;
  }
  ctx.putImageData(image,0,0);lastPhase=phase;lastMix=mix;
  return surface;
 }
 return {frame};
}
export function interceptorView(ratio){
 // Share a bounded pool across the close/far race poses and garage views.
 const key=ratio>.8?1:ratio>.36?.45:ratio>.22?.27:ratio>.155?.18:.12;
 if(!views.has(key))views.set(key,buildView(key));
 return views.get(key);
}
export function drawInterceptor(ctx,view,x,y,rx,ry,angle=0,omega=0,side=1){
 // Reflect only the rim for the opposite side. Preserve the signed screen
 // rotation for both forward travel and reverse, including wheelspin.
 const wheel=view.frame(side*angle,Math.abs(omega));
 ctx.save();ctx.translate(x,y);ctx.scale(side,1);
 ctx.drawImage(wheel,-rx,-ry,2*rx,2*ry);ctx.restore();
}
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
const SIZE=256;let tyre;
export function drawStockWheel(ctx,x,y,rx,ry,angle=0,omega=0,side=1,rim=.665){
 tyre??=layer(c=>profile(c,[[0,'#0d0e10'],[.64,'#101115'],[.69,'#252629'],[.72,'#101216'],
  [.76,'#202125'],[.83,'#222427'],[.9,'#18191c'],[.935,'#242529'],[.97,'#101114'],[1,'#07080b']],
  [[0,'#c8d1dc42'],[.24,'#a5b7d10a'],[.7,'#09090a33'],[1,'#00000091']]));
 ctx.drawImage(tyre,x-rx,y-ry,2*rx,2*ry);
 drawInterceptor(ctx,interceptorView(rx/ry),x,y,rx*rim,ry*rim,angle,omega,side);
}
