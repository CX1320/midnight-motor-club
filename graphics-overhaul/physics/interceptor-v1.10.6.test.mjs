import assert from 'node:assert/strict';
import {makeRimModel,drawInterceptor,interceptorView} from './interceptor-v1.10.6.mjs';

const tau=Math.PI*2,front=makeRimModel(1),oblique=makeRimModel(.27);
function sample(model,x,y,z){
 const [u,v]=model.point(x,y,z);
 return Math.floor(v)*model.width+Math.floor(u);
}
const still=front.render(0).slice();
for(let i=0;i<16;i++){
 const t=tau*i/16;
 assert.equal(still[sample(front,.67*Math.cos(t),.67*Math.sin(t),-.085)],12,'open vent');
 assert.ok(still[sample(front,.67*Math.cos(t+tau/32),.67*Math.sin(t+tau/32),-.085)]>70,'steel between vents');
}
for(let i=0;i<5;i++){
 const t=tau*i/5-tau/4,k=sample(front,.265*Math.cos(t),.265*Math.sin(t),-.135);
 assert.ok(front.depth[k]-front.fixedDepth[k]>.08,'wheel nut stands proud of the seat');
}
assert.ok(front.fixedDepth[sample(front,.966,0,0)]-front.fixedDepth[sample(front,0,0,0)]>.15);
assert.notDeepEqual(still,front.render(.18));
assert.deepEqual(still,front.render(0),'return to standstill has no previous-frame residue');
assert.equal(front.point(0,0,0)[0],front.point(0,0,-.135)[0]);
assert.ok(oblique.point(0,0,0)[0]-oblique.point(0,0,-.135)[0]>14,'off-axis depth changes projection');
const [u,v,z]=oblique.point(-.67,0,-.085);
assert.ok(u<0||oblique.fixedDepth[Math.floor(v)*oblique.width+Math.floor(u)]>z,'lip hides near vent');
for(const ratio of [.12,.18,.27,.45,1]){
 const model=makeRimModel(ratio);
 for(const angle of [0,-.57,2.61]){
  const pixels=model.render(angle);
  for(let y=0;y<model.height;y++)for(let x=0;x<model.width;x++){
   const radius=Math.hypot(2*(x+.5)/model.width-1,2*(y+.5)/model.height-1);
   const k=y*model.width+x;
   if(radius<.94)assert.ok(pixels[k]>0,'no cracks in recessed mesh');
   if(radius>1)assert.equal(pixels[k],0,'rim stays inside the bead');
  }
 }
}
let updates=0;
globalThis.document={createElement:()=>({getContext:()=>({
 getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
 putImageData(){updates++;}
})})};
const view=interceptorView(.27);
assert.equal(view,interceptorView(.28));
view.frame(0,0);view.frame(0,0);assert.equal(updates,1);
view.frame(.12,5);view.frame(-.12,5);assert.equal(updates,3);
view.frame(.2,130);view.frame(.8,141);assert.equal(updates,4,'cached high speed exposure');
view.frame(0,0);assert.equal(updates,5);
const calls=[],scales=[];
const ctx={save(){},restore(){},translate(){},scale(x){scales.push(x);},drawImage(){}};
for(const side of [-1,1])for(const angle of [-.6,.6]){
 drawInterceptor(ctx,{frame:(a,w)=>calls.push([a,w])},0,0,20,80,angle,-19,side);
}
assert.deepEqual(calls,[[.6,19],[-.6,19],[-.6,19],[.6,19]]);
assert.deepEqual(scales,[-1,-1,1,1]);
console.log('Interceptor mesh, vent cutouts, nut projection, occlusion, bead, rotation, reverse and speed cache passed.');
