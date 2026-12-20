import {tyreMotion} from './visible-build-v1.16.16.mjs';
import {raceModelDimensions} from './race-car-art-v1.16.16.mjs';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const FOLLOW_DEPTH=3.2;
// One shared ground plane for cars, tyres, track markings and scenery.
// Camera follows the actual longitudinal position, never timed distance.
export function raceCamera(follow,w,h){
 // Keep the original full portrait framing. Once the 4:3 safe area
 // fits, lock vertical field of view and reveal the extra world at the sides.
 const focal=Math.min(.63*w,.84*h);
 return {w,h,x:w/2,horizon:h*.64,cameraM:follow.distanceM-FOLLOW_DEPTH,
  fx:focal,fy:focal*.61,focalY:focal};
}
export function projectGround(cam,lateralM,worldM){
 const depth=worldM-cam.cameraM;
 if(depth<=.35)return null;
 return {x:cam.x+cam.fx*lateralM/depth,y:cam.horizon+cam.fy/depth,depth,scale:FOLLOW_DEPTH/depth};
}
export function projectRaceCar(cam,lane){
 const p=projectGround(cam,lane.lateralM,lane.distanceM);if(!p)return null;
 if(p.scale<.012||p.y>cam.h*1.035)return null;
 const d=raceModelDimensions[lane.modelId];if(!d)return null;
 // Lane-normal width is fixed at a given depth. Actual lateral motion
 // translates the sprite, rather than repeatedly stretching its body.
 const absX=2,half=d.width/2;
 // Continuous projected width from real-world model dimensions. A
 // close sprite naturally crops the outside rear corner, as approved.
 const sw=cam.fx*((absX+half)/p.depth-Math.max(0,absX-half)/(p.depth+d.length));
 if(p.x+sw<0||p.x-sw>cam.w)return null;
 return {...p,sw,pose:p.depth<7.6?'close':'far'};
}
// Restore the approved original camera and independently drawn sprite
// shape. A 2D artwork's three contacts cannot be forced onto arbitrary
// perspective coordinates without deforming the body. Anchor its visible
// front contact to the actual timing geometry; keep the rear contacts and
// shadows at the artwork's own measured positions. No yaw/roll/heave
// mixing or per-frame affine shear is allowed.
export function stableSpriteTransform(cam,lane,g,p){
 const k=p.sw/g.width,[fx,fy,,id]=g.t[2],front=lane.wheelContacts?.[id];
 const target=front&&projectGround(cam,front.lateralM,front.distanceM);
 if(!target)return [k,0,0,k,p.x-k*g.anchorX,p.y-k*g.anchorY];
 // Genuine front lift, when calculated by the suspension, is a rigid
 // rotation about the rear, not an arbitrary body shape change.
 const lift=Math.max(0,front.liftM??0)*cam.focalY/target.depth;
 const run=k*(fx-g.anchorX),angle=lift>.5?clamp(-Math.sign(run)*Math.atan2(lift,Math.abs(run)),-.32,.32):0;
 const a=k*Math.cos(angle),b=k*Math.sin(angle);
 return [a,b,-b,a,target.x-a*fx+b*fy,target.y-lift-b*fx-a*fy];
}
function mapSprite(m,x,y){return {x:m[0]*x+m[2]*y+m[4],y:m[1]*x+m[3]*y+m[5]};}
export function visibleTyreContacts(cam,lane,g,p,m=stableSpriteTransform(cam,lane,g,p)){
 return Object.fromEntries((g.tread??g.t).map(([x,y,rx,id])=>{
  const point=mapSprite(m,x,y),real=lane.wheelContacts?.[id],ground=real&&projectGround(cam,real.lateralM,real.distanceM);
  // A genuinely lifted tyre has its shadow on the ground. Otherwise
  // shadow follows the measured artwork contact, not a mismatched axle.
  return [id,{x:point.x,y:point.y+(real?.liftM??0)*(ground?cam.focalY/ground.depth:0),rx:g.tread?rx:rx*(.5+.5*tyreMotion(lane,id).depth),point}];
 }));
}
export function timingLines(track,lanes){
 const lane=lanes.find(l=>Number.isFinite(l.preStageM)&&Number.isFinite(l.stageM));
 return [{worldM:lane?.preStageM??-.1778,halfWidthM:.025,color:'#e4ca91'},
 {worldM:lane?.stageM??0,halfWidthM:.025,color:'#f0eee4'},
 {worldM:track.timedLengthM,halfWidthM:.055,color:'#dddcd4'}];
}
// World-space tyre smoke persists and drifts after grip is restored. The
// simulation clock freezes it on pause and resets it for a new run.
const smokeStates=new WeakMap();
function smokeParticles(canvas,frame,cam,visible){
 let s=smokeStates.get(canvas);
 if(!s||frame.clockS<s.clock||s.mode!==frame.mode||s.myLane!==frame.myLane||frame.clockS===0){s={clock:frame.clockS,mode:frame.mode,myLane:frame.myLane,puffs:[],seq:0};smokeStates.set(canvas,s);}
 const elapsed=clamp(frame.clockS-s.clock,0,.25);s.clock=frame.clockS;
 s.puffs=s.puffs.filter(p=>frame.clockS-p.born<1.75);
 if(elapsed<=0)return s.puffs;
 for(const l of frame.lanes)for(const [id,c] of Object.entries(l.wheelContacts??{})){
  if(!c.slipping||c.loadN<=10||c.liftM>0||c.distanceM>=frame.track.timedLengthM+frame.track.shutdownLengthM)continue;
  const power=clamp((Math.abs(c.slipSpeedMps)-.35)/6,.08,1),count=Math.min(4,Math.ceil(elapsed*26*power));
  for(let i=0;i<count;i++){
   const q=++s.seq,r=((q*73)%101)/101-.5;
   const visual=visible?.[l.laneId]?.[id],depth=visual&&visual.y>cam.horizon?cam.fy/(visual.y-cam.horizon):null;
   const distanceM=depth?cam.cameraM+depth:c.distanceM,lateralM=depth?(visual.x-cam.x)*depth/cam.fx:c.lateralM;
   s.puffs.push({behind:!visual&&id.startsWith('front'),born:frame.clockS-i*elapsed/Math.max(1,count),distanceM,lateralM,drift:r*.55,back:Math.sign(l.speedMps||1),power,size:.15+power*.17+Math.abs(r)*.12});
  }
 }
 if(s.puffs.length>180)s.puffs.splice(0,s.puffs.length-180);
 return s.puffs;
}
export function drawTyreSmoke(ctx,cam,frame,canvas,visible,drawCars){
 // Smoke from the front tyre hidden on the other side of the car must
 // pass behind the body, or it appears to come through the rear bumper.
 const puffs=smokeParticles(canvas,frame,cam,visible);
 if(drawCars){
  paintSmoke(ctx,cam,frame,puffs,true);
  drawCars();
 }
 paintSmoke(ctx,cam,frame,puffs,drawCars?false:null);
}
function paintSmoke(ctx,cam,frame,puffs,behind){
 for(const p of puffs){
  if(behind!==null&&p.behind!==behind)continue;
  const age=frame.clockS-p.born,q=projectGround(cam,p.lateralM+p.drift*age,p.distanceM-p.back*age*.45);if(!q)continue;
  const r=cam.fx*(p.size+.49*age)/q.depth,alpha=(1-age/1.75)*(.08+.23*p.power);
  if(r<1||q.x+r*2<0||q.x-r*2>cam.w)continue;
  const y=q.y-cam.focalY*(.07+age*.37)/q.depth;
  ctx.save();ctx.translate(q.x,y);ctx.scale(r,r*.63);
  const grad=ctx.createRadialGradient(-.12,-.2,0,0,0,1);grad.addColorStop(0,'rgba(201,208,219,'+alpha+')');grad.addColorStop(.50,'rgba(163,174,190,'+alpha*.72+')');grad.addColorStop(1,'rgba(145,157,174,0)');ctx.fillStyle=grad;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
}
export function trackSurface(worldM,track){return worldM>=track.timedLengthM+track.shutdownLengthM?'sand':'asphalt';}
