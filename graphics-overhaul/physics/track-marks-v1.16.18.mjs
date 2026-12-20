import {projectGround} from './race-geometry-v1.16.18.mjs';

// Store the projected artwork contact in road coordinates. Anchoring
// directly to the raw axle would leave marks beside the close-up tyres.
const trails=new WeakMap();
function imprint(cam,x,y,r){
 const depth=cam.fy/Math.max(1,y-cam.horizon);
 return {z:cam.cameraM+depth,x:(x-cam.x)*depth/cam.fx,r:r*depth/cam.fx};
}
export function barEnds(lane,points){
 if(!lane.appearance?.bars||!points?.rearLeft||!points?.rearRight)return [];
 const a=points.rearLeft,b=points.rearRight,span=b.x-a.x,scale=Math.abs(span)/500;
 const lift=Math.max(0,-(lane.bar?.compressionM??-.05))*scale*296;
 return [-1,1].map(side=>{
  const x=(a.x+b.x)/2+side*span*.18,y=(a.y+b.y)/2;
  return {x,y,scale,tx:x+(lane.laneId==='right'?1:-1)*scale*95,ty:y+scale*41,lift};
 });
}
function tube(ctx,x,y,u,v,s){
 ctx.lineCap='round';
 for(const [width,col,offset] of [[8,'#090b10',0],[4,'#64717a',0],[1.55,'#d3dde6',-1]]){
  ctx.beginPath();ctx.moveTo(x,y+offset*s);ctx.lineTo(u,v+offset*s);
  ctx.lineWidth=width*s;ctx.strokeStyle=col;ctx.stroke();
 }
}
export function bars(ctx,lane,points){
 const ends=barEnds(lane,points);if(!ends.length)return;
 const [a,b]=ends,s=a.scale;
 ctx.save();
 const rise=(Math.min(15,Math.max(-10,(lane.bar?.compressionM??-.05)*135+6))+(lane.shake??0))*s;
 const y=p=>p.y-77*s+rise,tip=p=>p.ty-p.lift-12*s;
 tube(ctx,a.x,y(a),b.x,y(b),s);
 for(const p of ends){
  const other=p===a?b:a;
  tube(ctx,p.x,y(p),p.tx,tip(p),s);
  tube(ctx,other.x,y(other),p.tx,tip(p),s*.78);
  tube(ctx,p.x,y(p),p.x,y(p)-25*s,s);
  tube(ctx,p.x,y(p)-25*s,p.tx,tip(p),s);
  ctx.save();ctx.translate(p.tx,p.ty);ctx.scale(s,s);
  ctx.fillStyle='#07091199';ctx.beginPath();ctx.ellipse(0,1,16,4,0,0,2*Math.PI);ctx.fill();
  ctx.translate(0,-p.lift/s-12);
  for(const [r,col] of [[12,'#07090e'],[9,'#d5d5ca'],[6,'#3c4351'],[2,'#d7d7cf']]){
   ctx.fillStyle=col;ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
 }
 ctx.restore();
}
export function roadMarks(ctx,canvas,cam,frame,visible){
 let state=trails.get(canvas);
 if(!state||frame.clockS<state.clock||frame.clockS===0){
  state={clock:-1,previous:new Map(),marks:[]};trails.set(canvas,state);
 }
 if(frame.clockS>state.clock){
  const current=new Map();
  function push(key,x,y,r,chalk){
   const next=imprint(cam,x,y,r),prev=state.previous.get(key);
   if(prev&&frame.clockS-state.clock<.35&&Math.abs(next.z-prev.z)<30){
    state.marks.push({a:prev,b:next,chalk});
   }else state.marks.push({a:{...next,z:next.z-.075},b:next,chalk});
   current.set(key,next);
  }
  for(const lane of frame.lanes){
   const points=visible[lane.laneId];if(!points)continue;
   for(const [key,point] of Object.entries(points)){
    const wheel=lane.wheelContacts?.[key];
    if(!(wheel?.loadN>0)||wheel.liftM>0||!wheel.slipping||Math.abs(wheel.slipSpeedMps)<1.2)continue;
    push(lane.laneId+key,point.x,point.y,point.width*.67,false);
   }
   if(lane.bar?.inContact&&lane.bar.normalLoadN>0)
    barEnds(lane,points).forEach(({tx,ty,scale},i)=>push(lane.laneId+'bar'+i,tx,ty,scale*4,true));
  }
  state.clock=frame.clockS;state.previous=current;
  state.marks=state.marks.filter(m=>Math.max(m.a.z,m.b.z)>cam.cameraM+.35).slice(-1100);
 }
 ctx.save();
 for(const {a,b,chalk} of state.marks){
  const p=projectGround(cam,a.x,a.z),q=projectGround(cam,b.x,b.z);
  if(!p||!q||Math.min(p.y,q.y)>cam.h)continue;
  const u=cam.fx*a.r/p.depth,v=cam.fx*b.r/q.depth;
  ctx.fillStyle=chalk?'#fffdefda':'#07091070';
  ctx.beginPath();ctx.moveTo(p.x-u,p.y);ctx.lineTo(p.x+u,p.y);ctx.lineTo(q.x+v,q.y);ctx.lineTo(q.x-v,q.y);ctx.closePath();ctx.fill();
 }
 ctx.restore();
 return state.marks.length;
}
