import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {offlineTiming, OFFLINE_TRACK, CASH_DAYS_TRACK, MACCAS_TRACK} from '../graphics-overhaul/physics/offline-starter-build-v1.16.23.mjs';
import {initialDragTiming,advanceDragTiming,dragTreeView} from '../graphics-overhaul/physics/drag-timing.mjs';
import {createOfflineRace} from '../graphics-overhaul/physics/offline-race-v1.16.25.mjs';
import {trainingPlayer} from '../graphics-overhaul/physics/licence-lesson-v1.16.3.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const game=read('graphics-overhaul/game-v1.16.25.js'),html=read('index.html');
assert.equal(JSON.parse(read('release.json')).version,'1.16.25');
for(const name of ['game','account'])assert(html.includes(name+'-v1.16.25.js'));
assert(html.includes('input-v1.16.20.js')&&html.includes('sound-v1.11.2.js'));
assert(game.includes("VERSION='1.16.25'"));
assert.equal(game.split("import('./physics/offline-track-ui-v1.16.25.mjs')").length,3);
assert.match(html,/#tote-slots\{[^}]*pointer-events:none;z-index:1/);
assert.match(html,/\.shelf-tote\{[^}]*pointer-events:auto/);

// Exercise the live renderer and handlers with all nine categories, then an empty shelf.
const layer={replaceChildren(){this.buttons=[]},append(b){this.buttons.push(b)}};
const ctx={document:{createElement:()=>({style:{},dataset:{},setAttribute(){},append(){}})},$:()=>layer};
const garage=runInNewContext(`
 let licenceLicensed=true,busy=false,buttonTimer=false,state={},scene="garage",stock=[];
 const ownedSpareParts=()=>stock,show=s=>scene=s;
 ${game.slice(game.indexOf('const TOTE_SLOTS='),game.indexOf('function indexOwnedParts('))}
 stock=ACTIVE_TOTES;
 renderGarageTotes();
 ({check:()=>[scene,requestedPartCategory],clear:()=>{stock=[];renderGarageTotes()}});
`,ctx);
assert.equal(layer.buttons.length,9);
for(const b of layer.buttons){
 const x=parseFloat(b.style.left),y=parseFloat(b.style.top);
 assert(x>=72 && x+6.6<=96 && y>=28 && y+6.4<58);
 for(const other of layer.buttons)if(other!==b){
  assert(Math.abs(x-parseFloat(other.style.left))>6.6*1.06 || Math.abs(y-parseFloat(other.style.top))>6.4*1.44);
 }
 runInNewContext('scene="garage"',ctx);
 b.onclick();
 assert.deepEqual([...garage.check()],['parts',b.dataset.category]);
}
garage.clear();assert.equal(layer.buttons.length,0);

function sample(edge){
 const tyre={leadingM:edge,trailingM:edge-.30};
 return {frontCenterM:edge-.15,noseM:edge+.4,forwardSpeedMps:0,front:{frontLeft:tyre,frontRight:tyre}};
}
for(const track of [OFFLINE_TRACK,CASH_DAYS_TRACK,MACCAS_TRACK]){
 for(const r of [0,.5,.999999]){
  const spec=offlineTiming(r,track),strip=track===OFFLINE_TRACK;
  assert.equal(spec.stageHoldS,2+r*(strip?1:2));
  assert.equal(spec.treeDurationS,strip?1.5:.4);
  assert.equal(spec.stagingTimeoutS,7);
  assert.equal(spec.initialMovementTimeoutS,10);
  for(const mode of strip?['guest','driver']:['driver']){
   const ids=mode==='driver'?['left','right']:['left'];
   let state=initialDragTiming(spec,{mode,participants:ids.map(laneId=>({laneId,sample:sample(-.5)}))});
   function tick(timeS,left=0,right=0){
    state=advanceDragTiming(spec,state,{timeS,samples:{left:sample(left),right:sample(right)}});
    return dragTreeView(spec,state,'left');
   }
   tick(1,0,-.1);
   if(mode==='driver')assert.equal(state.armAtS,null);
   tick(2);
   const start=(mode==='driver'?2:1)+spec.stageHoldS;
   assert.equal(state.armAtS,start);
   assert.deepEqual(tick(start-.001).amber,[false,false,false]);
   assert.deepEqual(tick(start).amber,[true,!strip,!strip]);
   if(strip){
    assert.deepEqual(tick(start+.5).amber,[false,true,false]);
    assert.deepEqual(tick(start+1).amber,[false,false,true]);
   }
   assert.equal(tick(start+spec.treeDurationS-.001).green,false);
   assert.equal(tick(start+spec.treeDurationS).green,true);
   assert.equal(state.lanes.left.departedAtS,null);
  }
 }
}
for(const id of ['01','02','03'])for(const transmission of ['manual','automatic']){
 const race=createOfflineRace({player:trainingPlayer(id,transmission),mode:'guest',licenceTraining:true});
 assert.equal(race.view().phase,'racing');
}
console.log('PASS: 9 unobstructed tote positions and routes, empty shelf, solo and paired staging, 3 venues, amber and green sequence, all 6 starter combinations');
