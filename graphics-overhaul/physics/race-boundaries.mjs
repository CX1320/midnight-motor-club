// Straight drag course rule enforcement independent of contact/damage
// response. Boundary positions are track data. No collision is undone by
// a QTE. Centre line crossing is DQ, wall or grass is a crash (MMC rules).
const finite=(x,label,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(x)||x<min||x>max)throw new RangeError('Invalid '+label);return x;};
const kinds=['wall','grass'];
export function defineRaceBoundaries({left,right,centerlineM=null,assignedSide=null,endArrestorM=null}){
 const edge=(x)=>{if(!kinds.includes(x?.kind))throw new RangeError('Missing outer boundary kind');return Object.freeze({kind:x.kind,lateralM:finite(x.lateralM,'boundary position')});};
 const l=edge(left),r=edge(right);
 if(r.lateralM<=l.lateralM)throw new RangeError('Invalid course edges');
 if(centerlineM!==null){
  finite(centerlineM,'centre line',l.lateralM,r.lateralM);
  if(centerlineM===l.lateralM||centerlineM===r.lateralM||!['left','right'].includes(assignedSide))throw new RangeError('Invalid assigned lane');
 }else if(assignedSide!==null)throw new RangeError('No centre line for assigned lane');
 if(endArrestorM!==null)finite(endArrestorM,'end arrestor position',.001);
 return Object.freeze({left:l,right:r,centerlineM,assignedSide,endArrestorM});
}
export function warningLane(boundaries){
 return {leftM:boundaries.assignedSide==='right'?boundaries.centerlineM:boundaries.left.lateralM,
  rightM:boundaries.assignedSide==='left'?boundaries.centerlineM:boundaries.right.lateralM};
}
function bodyPoints(spec){
 const x=spec.bodyCenterXFromCgM,y=spec.bodyCenterYFromCgM;
 return [-1,1].flatMap(a=>[-1,1].map(b=>({xM:x+a*spec.lengthM/2,yM:y+b*spec.widthM/2})));
}
function tyrePoints(spec){
 // Outermost physical tyre sidewall from the wheel centre. For grass a
 // tyre reaching the edge is a crash, unlike body touching a rigid wall.
 return Object.values(spec.corners).flatMap(c=>[-1,1].map(sign=>({xM:c.xM,yM:c.yM+sign*c.tyreHalfWidthM})));
}
// Continuous lateral sweep of a body point under linear CG/yaw interpolation
// across a physics tick. Include derivative extrema, then bisect monotonic
// intervals. This catches fast or rotating cars, even if both tick endpoints
// alone look safe. Unwrapped yaw is supplied by the rigid chassis solver.
function firstCrossing(point,previous,next,boundaryM,side,strict){
 const yaw0=finite(previous.yawRad,'previous heading'),dYaw=finite(next.yawRad,'next heading')-yaw0;
 const y0=finite(previous.lateralM,'previous lateral position'),dy=finite(next.lateralM,'next lateral position')-y0;
 const x=point.xM,y=point.yM,sign=side==='right'?1:-1;
 const value=t=>sign*(y0+dy*t+x*Math.sin(yaw0+dYaw*t)+y*Math.cos(yaw0+dYaw*t)-boundaryM);
 const crossed=v=>strict?v>1e-10:v>=-1e-10;
 const knots=[0,1],radius=Math.hypot(x,y);
 if(radius>0&&Math.abs(dYaw)>1e-12){
  const rhs=-dy/(radius*dYaw);
  if(Math.abs(rhs)<=1){
   const phi=Math.atan2(y,x),acos=Math.acos(rhs);
   const low=Math.min(yaw0+phi,yaw0+dYaw+phi),high=Math.max(yaw0+phi,yaw0+dYaw+phi);
   for(const base of [acos,-acos]){
    for(let n=Math.ceil((low-base)/(2*Math.PI));n<=Math.floor((high-base)/(2*Math.PI));n++){
     const t=(base+2*Math.PI*n-phi-yaw0)/dYaw;if(t>0&&t<1)knots.push(t);
    }
   }
  }
 }
 knots.sort((a,b)=>a-b);
 if(crossed(value(0)))return 0;
 for(let i=1;i<knots.length;i++){
  const end=knots[i];if(!crossed(value(end)))continue;
  let lo=knots[i-1],hi=end;
  for(let j=0;j<45;j++){const mid=(lo+hi)/2;if(crossed(value(mid)))hi=mid;else lo=mid;}
  return hi;
 }
 return null;
}
function firstEdge(points,previous,next,position,side,strict){
 let result=null;const tied=[];
 for(const point of points){
  const fraction=firstCrossing(point,previous,next,position,side,strict);
  if(fraction===null)continue;
  if(!result||fraction<result.fraction-1e-9){result={fraction,point};tied.length=0;tied.push(point);}
  else if(Math.abs(fraction-result.fraction)<=1e-9)tied.push(point);
 }
 if(result&&tied.length>1)result.point={xM:tied.reduce((s,p)=>s+p.xM,0)/tied.length,yM:tied.reduce((s,p)=>s+p.yM,0)/tied.length};
 return result;
}
function eventAt(hit,previous,next,kind,side,dt){
 const f=hit.fraction,blend=(name)=>finite(previous[name],'previous '+name)+(finite(next[name],'next '+name)-previous[name])*f;
 const yaw=blend('yawRad'),p=hit.point;
 const arm=p.xM*Math.cos(yaw)-p.yM*Math.sin(yaw);
 const contactSideVelocity=blend('lateralVelocityMps')+arm*blend('yawRateRadS');
 const sideSign=side==='right'?1:-1;
 return {kind,side,fraction:f,timeWithinStepS:f*dt,distanceM:blend('distanceM'),
  forwardSpeedMps:blend('forwardSpeedMps'),contactPointBodyM:{...p},outwardNormal:{x:0,y:sideSign},normalImpactSpeedMps:Math.max(0,contactSideVelocity*sideSign)};
}
export function initialBoundaryOutcome(){return {disqualified:false,dqReason:null,crashed:false,crash:null};}
export function evaluateRaceBoundaries(boundaries,spec,previous,next,outcome,dt,{mode='driver'}={}){
 finite(dt,'boundary step',1e-8,.05);
 if(!['driver','guest'].includes(mode))throw new RangeError('Invalid run mode');
 const body=bodyPoints(spec),tyres=tyrePoints(spec);
 const events=[];
 if(!outcome.disqualified&&boundaries.centerlineM!==null){
  const side=boundaries.assignedSide==='left'?'right':'left';
  // Explicit game rule: crossing with the vehicle body envelope creates
  // DQ; merely touching the centre line is not crossing.
  const hit=firstEdge(body,previous,next,boundaries.centerlineM,side,true);
  if(hit)events.push(eventAt(hit,previous,next,'centerline',side,dt));
 }
 if(!outcome.crashed)for(const side of ['left','right']){
  const edge=boundaries[side],hit=firstEdge(edge.kind==='wall'?body:tyres,previous,next,edge.lateralM,side,false);
  if(hit)events.push(eventAt(hit,previous,next,edge.kind,side,dt));
 }
 if(!outcome.crashed&&boundaries.endArrestorM!=null){
  // Reuse continuous swept-body solver on the downtrack coordinate:
  // x*cos(yaw)-y*sin(yaw) = x*sin(yaw+pi/2)+y*cos(yaw+pi/2).
  const transform=p=>({...p,lateralM:p.distanceM,yawRad:p.yawRad+Math.PI/2});
  const hit=firstEdge(body,transform(previous),transform(next),boundaries.endArrestorM,'right',false);
  if(hit){
   const f=hit.fraction,blend=k=>previous[k]+(next[k]-previous[k])*f,yaw=blend('yawRad');
   const arm=-hit.point.xM*Math.sin(yaw)-hit.point.yM*Math.cos(yaw);
   events.push({kind:'end-arrestor',side:'end',fraction:f,timeWithinStepS:f*dt,distanceM:blend('distanceM'),
    forwardSpeedMps:blend('forwardSpeedMps'),contactPointBodyM:{...hit.point},outwardNormal:{x:1,y:0},normalImpactSpeedMps:Math.max(0,blend('forwardSpeedMps')+arm*blend('yawRateRadS'))});
  }
 }
 events.sort((a,b)=>a.fraction-b.fraction);
 const state={...outcome};
 const recorded=[];
 for(const event of events){
  if(state.crashed)break; // Post-crash travel is not a valid continuation of the preimpact sweep.
  if(event.kind==='centerline'){state.disqualified=true;state.dqReason='centerline';}
  else{state.crashed=true;state.crash=event;}
  recorded.push(event);
 }
 return {state,events:recorded,rewardsAllowed:mode==='driver'&&!state.disqualified&&!state.crashed,
  damageEnabled:mode==='driver'};
}
// A DQ/crash decision is made from the actual swept physics pose before
// applying any QTE recovery in a race tick. Collision response and repair
// persistence require the future impact/crash system, not a teleport.
