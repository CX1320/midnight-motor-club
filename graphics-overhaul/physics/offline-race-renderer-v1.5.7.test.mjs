import assert from 'node:assert/strict';
import {raceCamera,projectGround,projectRaceCar,trackSurface,renderOfflineRace} from './offline-race-renderer-v1.5.7.mjs';
import {racePoseGeometry} from './race-car-art-v1.5.4.mjs';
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
assert.ok(projectGround(forward,4,10).y>projectGround(before,4,10).y,'stationary scenery moves towards camera with travel');
assert.ok(projectGround(forward,4,10).x>projectGround(before,4,10).x);
assert.equal(trackSurface(402.335,track),'asphalt');assert.equal(trackSurface(402.337,track),'asphalt');
assert.equal(trackSurface(802.335,track),'asphalt');assert.equal(trackSurface(802.336,track),'sand');
assert.equal(trackSurface(850,track),'sand');
// Record the actual rendering operations without a browser. Distinct
// image identities let us assert that the old full-frame plates are gone,
// and that both rotating wheels are drawn above the opaque body per lane.
const fake=(name,width=120,height=120)=>({name,width,height}),asset=(name)=>fake(name),draws=[],fills=[],rotations=[],texts=[];
const ctx=new Proxy({drawImage(im,...args){draws.push([im.name,...args]);assert.ok(args.every(Number.isFinite));},fillRect(...args){fills.push([this.fillStyle,...args]);},fillText(t){texts.push(String(t));},rotate(a){rotations.push(a);},createLinearGradient(){return{addColorStop(){}}},createRadialGradient(){return{addColorStop(){}}}}, {get:(target,key)=>key in target?target[key]:()=>{}});
const canvas={width:w,height:h,getContext:()=>ctx};
const pose=(id,p,lane)=>({geometry:racePoseGeometry(id,p,lane),body:asset(id+lane),tyre:asset(id+lane+'tyre'),rims:racePoseGeometry(id,p,lane).r.map(([x,y,rx,ry,wheelId])=>({x,y,rx,ry,wheelId,image:asset(id+'wheel')}))});
const atlas={staging:fake('staging',1400,933),downtrack:fake('downtrack',1400,933),sand:fake('sandPlate',1400,933),trackArt:{sky:asset('sky'),asphalt:asset('asphalt'),sand:asset('sandTexture'),verge:asset('verge'),trees:[asset('tree0'),asset('tree1'),asset('tree2')],tower:asset('tower'),stands:asset('stands')},cars:Object.fromEntries(['01','02','03'].map(id=>[id,Object.fromEntries(['close','far'].map(p=>[p,Object.fromEntries(['left','right'].map(l=>[l,pose(id,p,l)]))]))]))};
const frame=(d,other=d)=>({myLane:'left',followLaneId:'left',track,lanes:[lane('left','01',d),lane('right','02',other)]});
function render(f){draws.length=0;fills.length=0;rotations.length=0;texts.length=0;renderOfflineRace(canvas,atlas,f,'automatic');return draws.map(d=>d.slice());}
const zero=render(frame(0));assert.ok(zero.some(d=>d[0]==='tower'));assert.ok(!zero.some(d=>['staging','downtrack','sandPlate'].includes(d[0])));
const moving=render(frame(135));assert.ok(!moving.some(d=>d[0]==='tower'||d[0]==='stands'));
assert.notDeepEqual(zero.filter(d=>d[0]==='asphalt'),moving.filter(d=>d[0]==='asphalt'));
for(const [body,wheel] of [['01left','01wheel'],['02right','02wheel']]){
 const idx=moving.findIndex(d=>d[0]===body);assert.equal(moving[idx+1][0],body+'tyre');assert.equal(moving[idx+2][0],wheel);assert.equal(moving[idx+3][0],wheel);
}
assert.ok(rotations.includes(1)&&rotations.includes(2)&&rotations.includes(-3)&&rotations.includes(-4));
const finishFrame=frame(402.34);finishFrame.lanes[0].finishOverlay=true;finishFrame.lanes[0].winLight=true;finishFrame.lanes[0].slip={rtS:.4,etS:16,trapMph:88};
const finish=render(finishFrame);assert.ok(finish.some(d=>d[0]==='asphalt'));assert.ok(texts.includes('WIN')&&texts.some(t=>t.includes('SHUTDOWN')));assert.ok(!fills.some(d=>d[0]==='rgba(34,112,84,.18)'));
const transition=render(frame(794));assert.ok(transition.some(d=>d[0]==='asphalt')&&transition.some(d=>d[0]==='sandTexture'));
const sand=render(frame(815));assert.ok(sand.some(d=>d[0]==='sandTexture')&&!sand.some(d=>d[0]==='asphalt'));
const switched=frame(490,520);switched.followLaneId='right';assert.ok(render(switched).some(d=>d[0]==='02right'));
const solo=frame(100);solo.lanes.pop();assert.ok(render(solo).some(d=>d[0]==='01left'));assert.ok(!draws.some(d=>d[0]==='02right'));
const lobby=render(null);assert.equal(lobby[0][0],'staging');
console.log('Continuous world track, fixed camera, true surface boundary, wheel compositing and rotation, lane projection, overtakes, finish HUD, solo and lobby rendering passed.');
