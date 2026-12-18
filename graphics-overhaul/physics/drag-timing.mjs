// Original MMC drag timing. One shared simulation clock; per-lane clocks
// start only when the staged front tyre clears the beam. No automatic
// staging, throttle, clutch, brake, launch, or forced position updates.
export const FOOT_M=.3048;
const MPH_PER_MPS=2.2369362920544,EPS=1e-9;
const finite=(v,n,min=-Infinity,max=Infinity)=>{if(!Number.isFinite(v)||v<min||v>max)throw new RangeError('Invalid '+n);return v;};
const cmp=(a,b)=>a-b;
export function defineDragTiming(track,{treeType,stageBeamHeightM,stageHoldS,approachGapM,splitFeet=[60,330,660,1000],speedTrapFeet=66,allowDeepStage=true,reactionOffsetS=0,initialMovementTimeoutS=null,allowPreTreeRestage=false,movementThresholdM=.02}){
 if(!track?.lanes?.length||!['pro','sportsman'].includes(treeType))throw new RangeError('Missing lane/course/tree definition');
 const finishM=finite(track.timedLengthM,'timed course distance',1),trapM=finite(speedTrapFeet,'speed trap distance',1)*FOOT_M;
 if(trapM>=finishM)throw new RangeError('Speed trap longer than race');
 const byM=new Map();
 const add=(name,distanceM,trapStartM=null)=>{
  if(distanceM>finishM+EPS)return;
  if(byM.has(distanceM))throw new RangeError('Overlapping timing checkpoints');
  byM.set(distanceM,{name,distanceM,trapStartM});
 };
 for(const ft of [...splitFeet].sort(cmp)){
  finite(ft,'split feet',1);
  const d=ft*FOOT_M;if(d>=finishM-EPS)continue;
  add(String(ft),d,ft===660&&d>trapM?d-trapM:null);
 }
 add('finish',finishM,finishM-trapM);
 const checkpoints=[...byM.values()].sort((a,b)=>a.distanceM-b.distanceM).map(Object.freeze);
 // 7" apart, 66 ft speed traps by default; alternate course lengths can
 // supply different intervals and trap lengths. Seven-second rule is MMC.
 return Object.freeze({trackId:track.id,trackRevision:track.revision,laneIds:Object.freeze(track.lanes.map(l=>l.id)),stageM:0,preStageM:-7*.0254,
  stageBeamHeightM:finite(stageBeamHeightM,'beam height',.001,.3),stageHoldS:finite(stageHoldS,'tree activation delay',0,10),
  approachGapM:finite(approachGapM,'starting approach gap',.01,20),treeType,treeDurationS:treeType==='pro'?.4:1.5,
  stagingTimeoutS:7,allowDeepStage:allowDeepStage===true,allowPreTreeRestage:allowPreTreeRestage===true,
  reactionOffsetS:finite(reactionOffsetS,'reaction time offset',0,1),initialMovementTimeoutS:initialMovementTimeoutS===null?null:finite(initialMovementTimeoutS,'initial movement timeout',1,60),
  movementThresholdM:finite(movementThresholdM,'movement threshold',.001,.1),finishM,checkpoints:Object.freeze(checkpoints)});
}
// Observed tyre shadows at the horizontal beam plane. Use actual motion,
// tyre radius/hub height and lane geometry from the physics adapter.
function validateSample(sample){
 finite(sample?.noseM,'timing nose position');finite(sample?.frontCenterM,'front wheel location');
 finite(sample?.forwardSpeedMps,'vehicle speed');
 for(const shadow of Object.values(sample.front??{})){
  if(shadow==null)continue;
  finite(shadow.leadingM,'leading tyre edge');finite(shadow.trailingM,'trailing tyre edge');
  if(shadow.leadingM<=shadow.trailingM)throw new RangeError('Invalid tyre shadow');
 }
 if(!sample.front||!Object.hasOwn(sample.front,'frontLeft')||!Object.hasOwn(sample.front,'frontRight'))throw new RangeError('Missing front tyre observations');
 return sample;
}
const blocked=(sample,beam)=>Object.values(sample.front).some(p=>p&&p.leadingM>=beam&&p.trailingM<beam);
// Find every make/break in a physics step, including a complete passage
// across a beam in one coarse sample. Vertical beam exits without a shadow
// are resolved at the observed sample endpoint rather than guessing a path.
function shadowAt(a,b,k,f){
 const x=a.front[k],y=b.front[k];
 if(!x||!y)return f>=1?y:x;
 return {leadingM:x.leadingM+(y.leadingM-x.leadingM)*f,trailingM:x.trailingM+(y.trailingM-x.trailingM)*f};
}
function beamTransitions(a,b,beam){
 const knots=[0,1];
 for(const k of Object.keys(a.front)){
  const x=a.front[k],y=b.front[k];if(!x||!y)continue;
  for(const v of ['leadingM','trailingM']){
   const delta=y[v]-x[v];if(delta!==0){const f=(beam-x[v])/delta;if(f>0&&f<1)knots.push(f);}
  }
 }
 const sorted=[...new Set(knots)].sort(cmp);
 let before=blocked(a,beam);const events=[];
 for(let i=0;i<sorted.length;i++){
  const f=sorted[i],test=i===sorted.length-1?1:(f+sorted[i+1])/2;
  const shadow={front:Object.fromEntries(Object.keys(a.front).map(k=>[k,shadowAt(a,b,k,test)]))};
  const after=blocked(shadow,beam);
  if(after!==before){events.push({fraction:f,blocked:after});before=after;}
 }
 return events;
}
function laneState(sample){
 return {sample,preStaged:false,staged:false,everPreStaged:false,everStaged:false,departedAtS:null,greenAtS:null,rtS:null,
  fouls:[],checkpoints:{},trapEntries:{},finish:null,retired:false,spawnCenterM:sample.frontCenterM,startedStagingAtS:null,stagingInactive:false,overshotStage:false};
}
export function initialDragTiming(spec,{mode,laneMode='heads-up',participants}){
 if(!['guest','driver'].includes(mode)||!['heads-up','bracket'].includes(laneMode)||!Array.isArray(participants)||participants.length<1||participants.length>2)throw new RangeError('Invalid race format');
 if(mode==='guest'&&(participants.length!==1||laneMode==='bracket'))throw new RangeError('Guest runs are solo only');
 if(laneMode==='bracket'&&participants.length!==2)throw new RangeError('Bracket racing needs two drivers');
 const lanes={};
 for(const p of participants){
  if(!spec.laneIds.includes(p.laneId)||Object.hasOwn(lanes,p.laneId))throw new RangeError('Invalid/duplicate participant lane');
  const sample=validateSample(p.sample);
  // In staged races every car starts physically behind both beams. No
  // auto-stage or fabricated ET for a car starting on the timed course.
  if(Object.values(sample.front).some(v=>!v||v.leadingM>=spec.preStageM)||blocked(sample,spec.preStageM)||blocked(sample,spec.stageM))throw new RangeError('Car must start before pre-stage beam');
  const dialInS=laneMode==='bracket'?finite(p.dialInS,'dial-in ET',.1,120):null;
  lanes[p.laneId]={...laneState(sample),dialInS,driverName:p.driverName??null,plate:p.plate??null};
 }
 return {mode,laneMode,clockS:0,lanes,armAtS:null,armedAtS:null,stagingDeadline:null,initialMovementDeadlineS:mode==='driver'&&participants.length===2?spec.initialMovementTimeoutS:null,stagingCancelledAtS:null,events:[]};
}
const ready=l=>l.fouls.length>0||l.staged;
function record(s,e){s.events.push(e);}
function foul(s,id,reason,timeS){
 const l=s.lanes[id];
 if(l.fouls.some(f=>f.reason===reason))return;
 l.fouls.push({reason,timeS});record(s,{kind:'foul',laneId:id,reason,timeS});
}
function updateReadiness(spec,s,timeS){
 if(s.armedAtS!==null||s.stagingCancelledAtS!==null&&s.stagingCancelledAtS!==undefined)return;
 const ids=Object.keys(s.lanes),values=Object.values(s.lanes);
 if(values.every(ready)){
  s.stagingDeadline=spec.allowPreTreeRestage&&s.stagingDeadline?{...s.stagingDeadline,waitingFor:null}:null;
  // A double foul has no useful start sequence.
  if(values.every(l=>l.fouls.length)&&s.armAtS===null)return;
  if(s.armAtS===null)s.armAtS=timeS+spec.stageHoldS;
  return;
 }
 s.armAtS=null;
 if(ids.length!==2){s.stagingDeadline=null;return;}
 if(s.stagingDeadline){
  if(spec.allowPreTreeRestage){
   // Once the double-bulb clock starts, neither driver may restart it
   // by backing out. A fulfilled clock is kept until the tree arms.
   const waiting=ids.filter(id=>!ready(s.lanes[id]));
   if(timeS>s.stagingDeadline.expiresAtS+EPS){
    for(const id of waiting)foul(s,id,'staging-timeout',timeS);
    s.stagingDeadline=null;
    updateReadiness(spec,s,timeS);return;
   }
   s.stagingDeadline={...s.stagingDeadline,waitingFor:waiting[0]};
  }else if(s.lanes[s.stagingDeadline.waitingFor].staged||!s.lanes[s.stagingDeadline.stagedLane].staged)s.stagingDeadline=null;
 }
 if(!s.stagingDeadline){
  for(const id of ids){
   const l=s.lanes[id],other=ids.find(k=>k!==id),o=s.lanes[other];
   if(l.staged&&!l.fouls.length&&o.preStaged&&!o.staged&&!o.fouls.length){
    s.stagingDeadline={waitingFor:other,stagedLane:id,startsAtS:timeS,expiresAtS:timeS+spec.stagingTimeoutS};
    record(s,{kind:'staging-clock',laneId:other,timeS,expiresAtS:s.stagingDeadline.expiresAtS});break;
   }
  }
 }
}
function arm(spec,s,timeS){
 s.armedAtS=timeS;s.armAtS=null;s.stagingDeadline=null;
 const dials=Object.values(s.lanes).map(l=>l.dialInS??0),slowest=Math.max(...dials);
 for(const l of Object.values(s.lanes)){
  const handicap=s.laneMode==='bracket'?slowest-l.dialInS:0;
  l.greenAtS=timeS+handicap+spec.treeDurationS;
  if(l.departedAtS!==null)l.rtS=l.departedAtS-l.greenAtS+spec.reactionOffsetS;
 }
 record(s,{kind:'tree-armed',timeS});
}
function processScheduled(spec,s,limit,includeTimeout){
 while(true){
  const armAt=s.armAtS,deadline=s.stagingDeadline?.waitingFor!=null?s.stagingDeadline.expiresAtS:undefined,moveDeadline=s.initialMovementDeadlineS;
  // Physical movement at the exact deadline is legal, like the stage beam.
  const movementDue=moveDeadline!=null&&(moveDeadline<limit-EPS||includeTimeout&&moveDeadline<=limit+EPS)
   &&(armAt===null||moveDeadline<=armAt)&&(deadline===undefined||moveDeadline<=deadline);
  if(movementDue){
   s.initialMovementDeadlineS=null;
   const waiting=Object.keys(s.lanes).filter(id=>s.lanes[id].startedStagingAtS===null&&!s.lanes[id].retired&&!s.lanes[id].fouls.length);
   if(waiting.length===Object.keys(s.lanes).length){
    // Both inactive: no race result, refund wagers, normal missed-call SC candidates.
    s.stagingCancelledAtS=moveDeadline;s.armAtS=null;s.stagingDeadline=null;
    for(const id of waiting){s.lanes[id].stagingInactive=true;s.lanes[id].retired=true;}
    record(s,{kind:'staging-cancelled',reason:'both-inactive',laneIds:waiting,timeS:moveDeadline});
   }else for(const id of waiting){
    s.lanes[id].stagingInactive=true;s.lanes[id].retired=true;foul(s,id,'staging-inactivity',moveDeadline);
   }
   updateReadiness(spec,s,moveDeadline);continue;
  }
  // Allow a physical stage make exactly at seven seconds before timing out.
  const useDeadline=deadline!==undefined&&(deadline<limit-EPS||includeTimeout&&deadline<=limit+EPS)&&(armAt===null||deadline<armAt);
  if(useDeadline){
   const losers=spec.allowPreTreeRestage?Object.keys(s.lanes).filter(id=>!ready(s.lanes[id])):[s.stagingDeadline.waitingFor];s.stagingDeadline=null;
   for(const loser of losers)if(!ready(s.lanes[loser]))foul(s,loser,'staging-timeout',deadline);
   updateReadiness(spec,s,deadline);continue;
  }
  if(armAt!==null&&armAt<=limit+EPS){arm(spec,s,armAt);continue;}
  break;
 }
}
function depart(spec,s,id,timeS){
 const l=s.lanes[id];
 if(l.departedAtS!==null)return;
 l.departedAtS=timeS;l.rtS=l.greenAtS===null?null:timeS-l.greenAtS+spec.reactionOffsetS;
 if(l.greenAtS===null||timeS<l.greenAtS-EPS)foul(s,id,'red-light',timeS);
 else if(Math.abs(timeS-l.greenAtS)<EPS)l.rtS=spec.reactionOffsetS;
 record(s,{kind:'beam-departure',laneId:id,timeS,rtS:l.rtS});
}
function handleEvent(spec,s,e){
 const l=s.lanes[e.laneId],t=e.timeS;
 if(l.stagingInactive&&(e.kind==='pre'||e.kind==='stage'||e.kind==='start-staging'))return;
 switch(e.kind){
  case 'start-staging':
   if(l.startedStagingAtS===null){l.startedStagingAtS=t;record(s,{kind:'start-staging',laneId:e.laneId,timeS:t});}
   break;
  case 'pre':
   if(l.departedAtS!==null)return;
   l.preStaged=e.blocked;if(e.blocked)l.everPreStaged=true;
   if(!e.blocked&&l.staged&&!spec.allowDeepStage)foul(s,e.laneId,'deep-stage',t);
   break;
  case 'stage':
   if(l.departedAtS!==null)return;
   l.staged=e.blocked;
   if(e.blocked){
    if(!l.everPreStaged)foul(s,e.laneId,'invalid-stage',t);
    l.overshotStage=false;
    l.everStaged=true;
    if(!l.preStaged&&!spec.allowDeepStage)foul(s,e.laneId,'deep-stage',t);
   }else if(l.everStaged){
    if(e.forward&&spec.allowPreTreeRestage&&s.armedAtS===null){
     l.overshotStage=true;record(s,{kind:'restage-needed',laneId:e.laneId,timeS:t});
    }else if(e.forward)depart(spec,s,e.laneId,t);
    else if(s.armedAtS!==null)foul(s,e.laneId,'unstaged',t);
   }
   break;
  case 'trap-entry':
   if(l.departedAtS!==null&&!l.finish&&l.trapEntries[e.name]===undefined)l.trapEntries[e.name]=t;
   break;
  case 'split':
   if(l.departedAtS===null||l.finish||l.checkpoints[e.name])return;
   if(t<l.departedAtS)throw new RangeError('Checkpoint before departure');
   {
    const entry=l.trapEntries[e.name],def=spec.checkpoints.find(p=>p.name===e.name);
    const trapMph=entry!==undefined&&t>entry&&def.trapStartM!==null?(def.distanceM-def.trapStartM)/(t-entry)*MPH_PER_MPS:null;
    const row={distanceM:def.distanceM,clockS:t,etS:t-l.departedAtS,trapMph};
    l.checkpoints[e.name]=row;
    if(e.name==='finish'){l.finish=row;record(s,{kind:'finish',laneId:e.laneId,timeS:t,etS:row.etS,trapMph});}
   }
   break;
  case 'violation':foul(s,e.laneId,e.reason,t);break;
  case 'retire':
   l.retired=true;foul(s,e.laneId,e.reason,t);break;
  default:throw new RangeError('Unknown timing event');
 }
 updateReadiness(spec,s,t);
}
// Trusted coordinator disconnect event at the current shared clock.
// This is not an absent frame or an unverified player claim.
export function disconnectDragTimingLane(spec,previous,laneId){
 if(previous.mode!=='driver'||!Object.hasOwn(previous.lanes,laneId))throw new RangeError('Invalid official disconnected lane');
 const lane=previous.lanes[laneId];
 if(lane.fouls.some(f=>f.reason==='disconnect'))return previous;
 const s={...previous,events:[...previous.events],lanes:{...previous.lanes,[laneId]:{...lane,fouls:[...lane.fouls],retired:true}}};
 foul(s,laneId,'disconnect',s.clockS);updateReadiness(spec,s,s.clockS);
 return s;
}
export function advanceDragTiming(spec,previous,{timeS,samples,retired=[],violations=[]}){
 finite(timeS,'shared race clock',previous.clockS);
 if(timeS===previous.clockS)return previous;
 const s={...previous,clockS:timeS,events:[...previous.events],lanes:Object.fromEntries(Object.entries(previous.lanes).map(([id,l])=>[id,{...l,fouls:[...l.fouls],checkpoints:{...l.checkpoints},trapEntries:{...l.trapEntries}}]))};
 const events=[];
 for(const [id,l] of Object.entries(s.lanes)){
  if(l.retired)continue;
  const a=l.sample,b=validateSample(samples[id]),sampleEnd=finite(b.observedAtS??timeS,'lane observation time',previous.clockS,timeS);
  const duration=sampleEnd-previous.clockS;
  const add=(f,event)=>events.push({...event,laneId:id,timeS:previous.clockS+duration*f});
  const forward=b.frontCenterM>a.frontCenterM+EPS||b.forwardSpeedMps>EPS;
  if(l.startedStagingAtS===null&&s.initialMovementDeadlineS!=null){
   const target=l.spawnCenterM+spec.movementThresholdM;
   if(a.frontCenterM<target&&b.frontCenterM>=target)add((target-a.frontCenterM)/(b.frontCenterM-a.frontCenterM),{kind:'start-staging'});
  }
  if(l.departedAtS===null){
   for(const [kind,beam] of [['pre',spec.preStageM],['stage',spec.stageM]])
    for(const x of beamTransitions(a,b,beam))add(x.fraction,{kind,blocked:x.blocked,forward});
  }
  if(b.noseM>a.noseM&&!l.finish){
   const cross=(m,e)=>{if(a.noseM<m&&b.noseM>=m)add((m-a.noseM)/(b.noseM-a.noseM),e);};
   for(const p of spec.checkpoints){
    if(p.trapStartM!==null)cross(p.trapStartM,{kind:'trap-entry',name:p.name});
    cross(p.distanceM,{kind:'split',name:p.name});
   }
  }
  l.sample=b;
 }
 for(const r of violations){
  if(!Object.hasOwn(s.lanes,r.laneId)||typeof r.reason!=='string'||!r.reason)throw new RangeError('Invalid violation');
  events.push({kind:'violation',laneId:r.laneId,reason:r.reason,timeS:finite(r.timeS??timeS,'violation time',previous.clockS,timeS)});
 }
 for(const r of retired){
  if(!Object.hasOwn(s.lanes,r.laneId)||typeof r.reason!=='string'||!r.reason)throw new RangeError('Invalid retirement');
  events.push({kind:'retire',laneId:r.laneId,reason:r.reason,timeS:finite(r.timeS??timeS,'retirement time',previous.clockS,timeS)});
 }
 const order={'start-staging':-1,pre:0,stage:1,'trap-entry':2,split:3,violation:4,retire:5};
 events.sort((a,b)=>a.timeS-b.timeS||order[a.kind]-order[b.kind]||a.laneId.localeCompare(b.laneId));
 for(const e of events){processScheduled(spec,s,e.timeS,false);handleEvent(spec,s,e);}
 processScheduled(spec,s,timeS,true);
 return s;
}
export function dragTreeView(spec,state,laneId){
 const l=state.lanes[laneId];if(!l)throw new RangeError('Unknown lane');
 const t=state.clockS,green=l.greenAtS,amberStart=green===null?null:green-spec.treeDurationS;
 const red=l.fouls.some(f=>['red-light','unstaged','staging-timeout','staging-inactivity','deep-stage','invalid-stage'].includes(f.reason));
 const amber=[false,false,false];
 if(!red&&green!==null&&t>=amberStart-EPS&&t<green-EPS){
  if(spec.treeType==='pro')amber.fill(true);
  else amber[Math.min(2,Math.max(0,Math.floor((t-amberStart+EPS)/.5)))]=true;
 }
 return {preStage:l.departedAtS===null&&l.preStaged,stage:l.departedAtS===null&&l.staged,deepStage:l.departedAtS===null&&l.staged&&!l.preStaged,
  amber,green:!red&&green!==null&&t>=green-EPS,red,overshotStage:l.overshotStage===true,
  startStagingSeconds:state.initialMovementDeadlineS!=null&&l.startedStagingAtS===null?Math.max(0,state.initialMovementDeadlineS-t):null,stagingSeconds:state.stagingDeadline?.waitingFor!=null&&(state.stagingDeadline.waitingFor===laneId||spec.allowPreTreeRestage&&!ready(l))?Math.max(0,state.stagingDeadline.expiresAtS-t):null};
}
export function timingSlip(state,laneId){
 const l=state.lanes[laneId];if(!l)throw new RangeError('Unknown lane');
 return {laneId,plate:l.plate,driverName:l.driverName,dialInS:l.dialInS,rtS:l.rtS,etS:l.finish?.etS??null,trapMph:l.finish?.trapMph??null,
  intervals:Object.fromEntries(Object.entries(l.checkpoints).filter(([k])=>k!=='finish')),fouls:[...l.fouls],finished:l.finish!==null};
}
