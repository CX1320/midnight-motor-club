import assert from 'node:assert/strict';
import {floodlightOffset,raceCamera,projectGround,projectRaceCar,trackSurface,renderOfflineRace,stableSpriteTransform,visibleTyreContacts,timingLines,drawTyreSmoke} from './offline-race-renderer-v1.11.4.mjs';
import {racePoseGeometry} from './race-car-art-v1.11.4.mjs';
const track={timedLengthM:402.336,shutdownLengthM:400,endM:857.336};
const lane=(laneId,modelId,distanceM)=>({laneId,modelId,distanceM,lateralM:laneId==='left'?-2:2,driverName:laneId,rpm:3200,gear:2,speedMps:15,engineRunning:true,tree:{},slip:{rtS:null},wheelRotation:{rearRight:1,frontRight:2,rearLeft:3,frontLeft:4}});
const w=1200,h=625;
for(const id of ['01','02','03'])for(const laneId of ['left','right']){
 const own=lane(laneId,id,0),cam=raceCamera(own,w,h),near=projectRaceCar(cam,own);
 assert.ok(near.y>cam.horizon&&near.y<h);assert.equal(near.pose,'close');assert.equal(near.depth,3.2);
 const other=lane(laneId==='left'?'right':'left',id,34),away=projectRaceCar(cam,other);
 assert.ok(away&&away.y>cam.horizon&&away.y<near.y&&away.sw<near.sw);assert.equal(away.pose,'far');
 assert.equal(projectRaceCar(cam,{...other,distanceM:-7.2}),null);
 assert.equal(projectRaceCar(cam,{...other,distanceM:-4}),null);
 for(const distanceM of [1,100,402.335,402.337,799,803,845]){
  const follow={...own,distanceM},camera=raceCamera(follow,w,h),p=projectRaceCar(camera,follow);
  assert.ok(Math.abs(p.x-near.x)<1e-8&&Math.abs(p.y-near.y)<1e-8&&Math.abs(p.sw-near.sw)<1e-8,'fixed follow geometry through finish and sand');
 }
}
const origin=lane('left','01',0),before=raceCamera(origin,w,h),forward=raceCamera({...origin,distanceM:1},w,h);
// Preserve narrow framing and extend the horizontal field on wider displays.
for(const [width,height] of [[390,844],[600,800],[720,720],[960,720]]){
 const cam=raceCamera(origin,width,height);
 assert.equal(cam.fx,width*.63);assert.equal(cam.focalY,cam.fx);
 assert.equal(cam.horizon,height*.64);
}
for(const laneId of ['left','right'])for(const id of ['01','02','03']){
 const own=lane(laneId,id,268),ref=raceCamera(own,960,720);
 const car=projectRaceCar(ref,own);
 let extent=0;
 for(const width of [960,1152,1280,1560,1680,2240,2560]){
  const cam=raceCamera(own,width,720),p=projectRaceCar(cam,own);
  assert.equal(cam.focalY,ref.focalY);assert.equal(cam.fx,ref.fx);
  assert.equal(p.sw,car.sw);assert.equal(p.y,car.y);
  assert.ok(Math.abs(p.x-cam.x-(car.x-ref.x))<1e-8);
  const side=projectGround(cam,8,282),anchor=projectGround(ref,8,282);
  assert.equal(side.y,anchor.y);
  assert.ok(Math.abs((side.x-cam.x)-(anchor.x-ref.x))<1e-8);
  const visibleWidth=width*side.depth/cam.fx;
  assert.ok(visibleWidth>extent);extent=visibleWidth;
 }
}
assert.ok(projectGround(forward,4,10).y>projectGround(before,4,10).y,'stationary scenery moves towards camera with travel');
assert.ok(projectGround(forward,4,10).x>projectGround(before,4,10).x);
assert.equal(trackSurface(402.335,track),'asphalt');assert.equal(trackSurface(402.337,track),'asphalt');
assert.equal(trackSurface(802.335,track),'asphalt');assert.equal(trackSurface(802.336,track),'sand');
assert.equal(trackSurface(850,track),'sand');
// Record the actual rendering operations without a browser. Distinct
// image identities let us assert that the old full-frame plates are gone,
// and that both rotating wheels are drawn above the opaque body per lane.
const wheelFrames=[];
const fake=(name,width=120,height=120)=>({name,width,height}),asset=(name)=>fake(name),draws=[],fills=[],rotations=[],texts=[],translations=[];
const ctx=new Proxy({fill(){fills.push([this.fillStyle]);},drawImage(im,...args){draws.push([im.name,...args]);assert.ok(args.every(Number.isFinite));},fillRect(...args){fills.push([this.fillStyle,...args]);},fillText(t){texts.push(String(t));},rotate(a){rotations.push(a);},translate(x,y){translations.push([x,y]);},createLinearGradient(){return{addColorStop(){}}},createRadialGradient(){return{addColorStop(){}}}}, {get:(target,key)=>key in target?target[key]:()=>{}});
const canvas={width:w,height:h,getContext:()=>ctx};
const buffer=(name)=>({...asset(name),getContext:()=>ctx});
const pose=(id,p,lane)=>({geometry:racePoseGeometry(id,p,lane),body:asset(id+lane),painted:new Map([['#d1d3d4',asset(id+lane)]]),wheels:racePoseGeometry(id,p,lane).t.map(([wx,wy,wr,wheelId])=>{
 const rim=racePoseGeometry(id,p,lane).r.find(r=>r[4]===wheelId);
 return {wheelId,left:wx-wr,top:wy-wr*2,w:wr*2,h:wr*2,face:rim?{x:rim[0],y:rim[1],rx:rim[2]*1.6,ry:rim[3]*1.6,rimRx:rim[2],rimRy:rim[3]}:null,view:{frame:(phase,speed)=>{wheelFrames.push({wheelId,phase,speed});return asset(id+'steel');}},barrel:asset(id+'tread'),barrelMask:asset('tread-mask'),faceMask:asset('face-mask'),buffer:buffer(id+'whole-wheel'),faceBuffer:buffer('face-buffer')};
})});
const atlas={starter:fake('human-starter',320,480),staging:fake('staging',1400,933),downtrack:fake('downtrack',1400,933),sand:fake('sandPlate',1400,933),trackArt:{sheet:fake('sheet',1536,1024),sky:asset('sky'),asphalt:asset('asphalt'),sand:asset('sandTexture'),verge:asset('verge'),trees:[asset('tree0'),asset('tree1'),asset('tree2')],tower:asset('tower'),stands:asset('stands')},cars:Object.fromEntries(['01','02','03'].map(id=>[id,Object.fromEntries(['close','far'].map(p=>[p,Object.fromEntries(['left','right'].map(l=>[l,pose(id,p,l)]))]))]))};
const frame=(d,other=d)=>({myLane:'left',followLaneId:'left',track,lanes:[lane('left','01',d),lane('right','02',other)]});
function render(f){wheelFrames.length=0;draws.length=0;fills.length=0;rotations.length=0;texts.length=0;translations.length=0;renderOfflineRace(canvas,atlas,f,'automatic');return draws.map(d=>d.slice());}
const building=d=>d[0]==='sheet'&&d[2]<100;
const zero=render(frame(0));assert.equal(zero.filter(building).length,2);
assert.ok(texts.includes('60 ft')&&texts.includes('PRE')&&texts.includes('STAGE'));
render(frame(385));assert.ok(texts.includes('FINISH'));
render(frame(510));assert.ok(!texts.includes('FINISH'));
assert.ok(!zero.some(d=>['staging','downtrack','sandPlate'].includes(d[0])));
const moving=render(frame(135));assert.ok(!moving.some(building));
assert.notDeepEqual(zero.filter(d=>d[0]==='asphalt'),moving.filter(d=>d[0]==='asphalt'));
for(const body of ['01left','02right']){
 const idx=moving.findIndex(d=>d[0]===body);assert.ok(idx>=0);const next=moving.slice(idx+1);
 assert.ok(next.filter(d=>d[0]===body.slice(0,2)+'whole-wheel').length>=3);
 assert.ok(next.filter(d=>d[0]===body.slice(0,2)+'steel').length>=2);
}
// The right view reflects the projected rim, so its object-space angle
// reverses before the final screen-space reflection.
assert.deepEqual(wheelFrames.map(f=>f.phase).sort(),[1,2,3,4]);
const spin=frame(100);
spin.lanes[0].wheelAngularSpeed={rearRight:100,frontRight:-12};
const spinning=render(spin);
assert.equal(wheelFrames.find(f=>f.wheelId==='rearRight').speed,100);
assert.equal(wheelFrames.find(f=>f.wheelId==='frontRight').speed,12);
assert.equal(spinning.filter(d=>d[0]==='01steel').length,2);
const finishFrame=frame(399.91);finishFrame.lanes[0].finishOverlay=true;finishFrame.lanes[0].winLight=true;finishFrame.lanes[0].slip={rtS:.4,etS:16,trapMph:88};
const finish=render(finishFrame);assert.ok(finish.some(d=>d[0]==='asphalt'));assert.ok(texts.includes('WIN')&&texts.includes('1320 ft · SHUTDOWN'));assert.ok(!fills.some(d=>d[0]==='rgba(34,112,84,.18)'));
const transition=render(frame(794));assert.ok(transition.some(d=>d[0]==='asphalt')&&transition.some(d=>d[0]==='sandTexture'));
const sand=render(frame(815));assert.ok(sand.some(d=>d[0]==='sandTexture')&&!sand.some(d=>d[0]==='asphalt'));
const switched=frame(490,520);switched.followLaneId='right';assert.ok(render(switched).some(d=>d[0]==='02right'));
const solo=frame(100);solo.lanes.pop();assert.ok(render(solo).some(d=>d[0]==='01left'));assert.ok(!draws.some(d=>d[0]==='02right'));
const lobby=render(null);assert.ok(lobby.some(d=>d[0]==='asphalt'));
const streetFrame=frame(0);streetFrame.track={...track,id:'cash-days'};const street=render(streetFrame);
assert.ok(street.some(d=>d[0]==='human-starter'));
assert.ok(street.some(d=>d[0]==='sheet'&&d[2]===435),'night eucalyptus atlas');
assert.ok(!street.some(d=>['tower','stands','downtrack','staging'].includes(d[0])||building(d)));
const cityFrame=frame(0);cityFrame.track={...track,id:'maccas'};
const city=render(cityFrame);
assert.ok(city.some(d=>d[0]==='sheet'&&d[1]===10&&d[2]===90),'takeaway near the start');
assert.ok(city.some(d=>d[0]==='sheet'&&d[1]===797&&d[2]===90),'workshop');
assert.ok(city.some(d=>d[0]==='human-starter'));
assert.ok(!texts.includes('LEFT LANE')&&!texts.includes('WIN'));
const {streetObjects}=await import('./night-road-v1.10.7.mjs');
for(const town of [true,false]){
 const list=streetObjects(town,track.timedLengthM);
 assert.ok(list.every((o,i)=>!i||o.z<=list[i-1].z),'back to front');
 assert.ok(list.every(o=>Math.abs(o.x)-o.width/2>=(o.type==='cone'?3.6:4.3)),'clear race lanes');
 assert.equal(list.filter(o=>o.type==='cone').length,6);
 for(const thing of ['lamp','workshop','shop'])assert.equal(list.some(o=>o.type===thing),town);
 assert.equal(list.some(o=>o.type==='post'),!town);
 for(const a of list)for(const b of list){
  if(a===b||Math.abs(a.z-b.z)>4||a.type==='scrub'||b.type==='scrub')continue;
  assert.ok(Math.abs(a.x-b.x)>(a.width+b.width)/2||a.type==='cone'&&b.type==='cone','separate props '+a.type+' '+b.type);
 }
 for(const distance of [0,4,98,202,348,401,410,799,820]){
  const f=frame(distance);f.track=town?cityFrame.track:streetFrame.track;
  const seen=render(f);
  assert.equal(seen.some(d=>d[0]==='human-starter'),distance===0);
  assert.ok(seen.some(d=>d[0]===(distance>=810?'sandTexture':'asphalt')));
  assert.ok(!texts.includes('LEFT LANE')&&!texts.includes('RIGHT LANE')&&!texts.includes('PRE')&&!texts.includes('STAGE'));
  if(distance>60)assert.ok(!seen.some(d=>d[0]==='sheet'&&d[1]===10&&d[2]===90));
 }
}
assert.ok(!texts.includes('PRE')&&!texts.includes('STAGE'),'no Christmas tree in Cash Days');
streetFrame.lanes[0].tree.green=true;streetFrame.lanes[0].finishOverlay=true;streetFrame.lanes[0].winLight=true;streetFrame.lanes[0].slip={rtS:.45,etS:13.456,trapMph:102};render(streetFrame);assert.ok(draws.some(d=>d[0]==='human-starter'));assert.ok(!texts.some(t=>/^RT |13\.456|102\.00|WIN/.test(t)),'street HUD has no timed results');
const past=frame(35);past.track=streetFrame.track;assert.ok(!render(past).some(d=>d[0]==='human-starter'));

// Keep original camera/proportions in every approved pose. Exact front
// placement aligns real staging beams, and rear shadows use artwork contacts.
const {createOfflineRace,neutral}=await import('./offline-race-v1.11.4.mjs');
const {raceCamera:originalCamera}=await import('./offline-race-renderer-v1.5.7.mjs');
const lines=timingLines(track,[{stageM:1.2,preStageM:1.0222}]);
assert.deepEqual(lines.map(x=>x.worldM),[1.0222,1.2,track.timedLengthM]);
const apply=(a,x,y)=>({x:a[0]*x+a[2]*y+a[4],y:a[1]*x+a[3]*y+a[5]});
for(const modelId of ['01','02','03'])for(const laneChoice of ['left','right']){
 const race=createOfflineRace({player:{modelId,transmission:'automatic',plate:'TST-001',tyreCondition:100},mode:'guest',laneChoice}),initial=race.view(),own=initial.lanes[0],camera=raceCamera(own,w,h);
 assert.deepEqual(raceCamera(own,390,844),originalCamera(own,390,844),'portrait camera preserved');
 assert.equal(camera.cameraM,originalCamera(own,w,h).cameraM,'same low follow offset');
 assert.ok(!own.tractionLoss);assert.equal(Object.keys(own.wheelContacts).length,4);
 for(const k of ['frontLeft','frontRight'])assert.ok(Math.abs(own.wheelContacts[k].distanceM-own.geometry[k].centerM)<1e-9);
 for(const shift of [0,10,40]){
  const l={...own,distanceM:own.distanceM+shift,wheelContacts:Object.fromEntries(Object.entries(own.wheelContacts).map(([k,v])=>[k,{...v,distanceM:v.distanceM+shift}]))};
  const p=projectRaceCar(camera,l),g=racePoseGeometry(modelId,p.pose,laneChoice),m=stableSpriteTransform(camera,l,g,p);
  const [x,y,rx,k]=g.t[2],c=l.wheelContacts[k],q=projectGround(camera,c.lateralM,c.distanceM),front=apply(m,x,y);
  assert.ok(Math.abs(front.x-q.x)<1e-7&&Math.abs(front.y-q.y)<1e-7);
  assert.equal(m[0],m[3]);assert.equal(m[1],0);assert.ok(Math.abs(m[2])<1e-10);
  assert.equal(m[0],p.sw/g.width,'no aspect ratio change');
  const shadows=visibleTyreContacts(camera,l,g,p,m);
  for(const [x,y,rx,k] of g.t){
   const xy=apply(m,x,y);
   assert.ok(Math.abs(xy.x-shadows[k].x)<1e-8&&Math.abs(xy.y-shadows[k].y)<1e-8);
  }
  // Suspension vibration and tiny yaw variation cannot skew or rock the
  // body or shift the camera now. Genuine front lift is a rigid rotation.
  for(const noise of [-.1,-.02,.02,.1]){
   const disturbed={...l,yawRad:noise,rollRad:noise,pitchRad:noise,heaveM:noise};
   assert.deepEqual(stableSpriteTransform(camera,disturbed,g,p),m);
  }
  const lifted={...l,wheelContacts:{...l.wheelContacts,[k]:{...c,liftM:.12}}},lm=stableSpriteTransform(camera,lifted,g,p),point=apply(lm,x,y);
  assert.ok(Math.abs(Math.hypot(lm[0],lm[1])-m[0])<1e-10);
  assert.ok(Math.abs(lm[0]*lm[2]+lm[1]*lm[3])<1e-10,'rigid rotation no shear');
  assert.ok(point.y<front.y);
 }
}
// Actual low-speed run: no perceptible wobble, stable depth / camera and
// invariant sprite scale throughout acceleration. Do not fake steering.
const r=createOfflineRace({player:{modelId:'01',transmission:'automatic',plate:'TST-001',tyreCondition:100},mode:'guest'});
let baseM=null,firstX=null,firstY=null;
for(let i=0;i<48;i++){
 const f=r.advance({...neutral(),footBrake:0,clutchPedal:0,throttle:.12},.05),l=f.lanes[0],cam=raceCamera(l,w,h),p=projectRaceCar(cam,l),g=racePoseGeometry('01',p.pose,'left'),m=stableSpriteTransform(cam,l,g,p);
 if(baseM===null){baseM=m[0];firstX=m[4];firstY=m[5];}
 assert.ok(Math.abs(m[0]-baseM)<1e-9&&Math.abs(m[4]-firstX)<.01&&Math.abs(m[5]-firstY)<.01,'no road/sprite wobble during straight-line creep');
}
const slipFrame=frame(10);slipFrame.clockS=0;slipFrame.lanes[0].wheelContacts={rearRight:{distanceM:9,lateralM:-1.3,slipSpeedMps:8,loadN:2500,slipping:true,liftM:0}};
const smokeCanvas={};fills.length=0;drawTyreSmoke(ctx,raceCamera(slipFrame.lanes[0],w,h),slipFrame,smokeCanvas);assert.equal(fills.length,0);
slipFrame.clockS=.1;drawTyreSmoke(ctx,raceCamera(slipFrame.lanes[0],w,h),slipFrame,smokeCanvas);assert.ok(fills.length>0);
slipFrame.lanes[0].wheelContacts.rearRight.slipping=false;slipFrame.clockS=2;fills.length=0;drawTyreSmoke(ctx,raceCamera(slipFrame.lanes[0],w,h),slipFrame,smokeCanvas);assert.equal(fills.length,0);
const warningFrame=frame(0);render(warningFrame);assert.ok(!fills.some(f=>f[0]==='#ffab2c'));warningFrame.lanes[0].tractionLoss=true;render(warningFrame);assert.ok(texts.includes('SLIP')&&fills.some(f=>f[0]==='#ffab2c'));
console.log('Fixed original camera and per-pose proportional body, front stage contact and grounded shadows, no frame-by-frame shear/wobble in straight line, genuine rigid wheel lift, wheel effects and slip warning passed.');
console.log('Continuous world track, fixed camera, true surface boundary, wheel compositing and rotation, lane projection, overtakes, finish HUD, solo and lobby rendering passed.');

// Integrate one cue on the player lane even while following the opponent.
const {reactionHudLayout}=await import('./reaction-hud.mjs');
const cue={direction:'right',status:'pending',spawnS:2,targetS:3,expiresS:3.18,hitWindowS:.18,perfectWindowS:.05};
for(const own of ['left','right']){
 const f=frame(20);f.clockS=2.4;f.myLane=own;f.followLaneId=own==='left'?'right':'left';f.lanes[0].qte=cue;f.lanes[1].qte=cue;
 const right=reactionHudLayout(cue,f.clockS,own,w,h),wrong=reactionHudLayout(cue,f.clockS,f.followLaneId,w,h);
 render(f);
 const seen=(l)=>translations.filter(t=>Math.abs(t[0]-l.x)<1e-8&&Math.abs(t[1]-l.y)<1e-8).length;
 assert.equal(seen(right),1,'only the player cue is rendered');assert.equal(seen(wrong),0,'opponent cue is not rendered');
}
console.log('New renderer draws the single QTE in the player lane even when camera follows the opponent.');

const {MACCAS_NPCS}=await import('./maccas.mjs');
for(const npc of MACCAS_NPCS){
 const match=createOfflineRace({player:{modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Player',tyreCondition:100},mode:'driver',opponentId:npc.id,venue:'maccas',laneChoice:'right'});
 const f=match.view();assert.equal(f.track.id,'maccas');assert.equal(f.track.requiresScrutineering,false);assert.equal(f.myLane,'right');assert.equal(f.lanes.find(l=>l.laneId==='left').modelId,npc.modelId);
 render(f);assert.ok(!texts.some(t=>typeof t==='string'&&t.startsWith('RT ')));
}
console.log('Macca’s shares street track and correct physical NPC cars in either lane.');

const {SETBACK_M,boardPosition,boardReadout,canSeeFinishBoards,EIGHTH_M}=await import('./timing-boards-v1.10.7.mjs');
assert.equal(EIGHTH_M,201.168);
const hasConcrete=()=>fills.some(([fill])=>fill==='#b71f2d');
render(frame(160));assert.ok(hasConcrete());
render(frame(EIGHTH_M));assert.ok(!hasConcrete());
render(frame(400));assert.ok(!hasConcrete());assert.ok(texts.includes('LEFT LANE')&&texts.includes('RIGHT LANE'));
assert.ok(!fills.some(([color])=>color==='#ffbc3d'));
render(finishFrame);assert.ok(fills.some(([color])=>color==='#ffbc3d'));
assert.ok(fills.some(([color])=>color==='#ff7041'));
render(frame(500));assert.ok(!hasConcrete()&&!texts.includes('LEFT LANE'));
render(streetFrame);assert.ok(!texts.includes('LEFT LANE'));
const projection=d=>boardPosition(raceCamera({distanceM:d},1200,625),track,1);
const boardsM=track.timedLengthM+SETBACK_M;
for(const [width,height] of [[1280,800],[844,390],[390,844],[1920,1080]]){
 let previous;
 for(let d=-7;d<=425;d+=.5){
  const cam=raceCamera({distanceM:d},width,height);
  const a=boardPosition(cam,track,-1),b=boardPosition(cam,track,1);
  assert.ok(a&&b&&a.k===b.k&&Math.abs(a.x+b.x-width)<1e-6);
  assert.ok(!previous||(b.k>previous.k&&b.opacity>=previous.opacity&&b.opacity-previous.opacity<.003),'continuous approach');
  previous=b;
  for(let z=38;z<boardsM;z+=38){
   if(z<=cam.cameraM||Math.abs(z-boardsM)<12)continue;
   const inner=projectGround(cam,floodlightOffset(z,boardsM)-.77,z);
   if(inner)assert.ok(inner.x>b.x+6.2*b.k,'floodlight stays outside board face');
  }
 }
}
assert.ok(projection(402).k>projection(330).k);
assert.ok(projection(402).x>projection(330).x);
assert.equal(projection(475),null);
assert.equal(boardReadout({slip:{finished:false,etS:1,trapMph:1}}),null);
assert.equal(boardReadout({slip:{finished:true,etS:12.01,trapMph:99,fouls:[{reason:'red-light'}]}}).dq,true);
for(const laneChoice of ['left','right']){
 const player={modelId:'01',transmission:'automatic',plate:'TST-001',driverName:'Test Driver',tyreCondition:85,
  admission:{mode:'driver',plate:'TST-001',inspectedSafety:{cage:'none',parachutes:0,tyreCondition:85}}};
 const race=createOfflineRace({player,opponentId:'01',laneChoice,randomUnit:.5});
 let f=race.view(),first=false;
 for(let i=0;i<1400&&f.phase==='racing';i++){
  const own=f.lanes.find(l=>l.laneId===laneChoice),v=own.speedMps;
  const gas=own.tree.green?Math.min(1,.5+Math.max(0,v)/12):v<.27?.09:0;
  const brake=own.tree.green?0:Math.max(0,Math.min(.35,(v-.24)*.75));
  const hold=own.slip.finished||(own.tree.stage&&!own.tree.green);
  f=race.advance(hold?neutral():{...neutral(),clutchPedal:0,throttle:gas,footBrake:brake},.05);
  const count=f.result.slips.filter(s=>s.finished).length;
  if(count===1){first=true;assert.equal(f.phase,'racing');assert.ok(!canSeeFinishBoards(f));}
  for(const lane of f.lanes){
   const slip=f.result.slips.find(s=>s.laneId===lane.laneId);
   const board=boardReadout(lane);
   if(!slip.finished)assert.equal(board,null);
   else {
    assert.equal(board.et,slip.etS.toFixed(3));assert.equal(board.mph,slip.trapMph.toFixed(2));
    assert.equal(board.win,f.result.winnerLaneId===lane.laneId);
   }
  }
 }
 assert.ok(first);assert.equal(f.phase,'results');assert.ok(canSeeFinishBoards(f));
 console.log(laneChoice,f.lanes.map(l=>[l.laneId,l.distanceM,boardReadout(l)]));
}
