import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const game=read('graphics-overhaul/game-v1.7.2.js'),html=read('index.html'),css=read('pwa/workshop-overlay-v1.7.2.css');
const original=read('graphics-overhaul/game-v1.7.1.js');
const source=game.slice(game.indexOf('// Show the real parked car'),game.indexOf('async function runComponentFlow('));
assert.ok(source.startsWith('// Show the real parked car'));
const listeners={},saved={},nodes=new Map(),selected={id:'01'},bounds={left:40,top:60,width:960,height:640};
let parked=0,diagnosis=0,inspections=0,fail=false,loadFail=false;
const rangeLimits={'timing-input':[-20,20,1],'plug-gap-input':[40,150,5],'plug-heat-input':[1,9,1]};
const node=id=>{
 if(!nodes.has(id)){
  const limits=rangeLimits[id]??[];
  const el={id,hidden:true,disabled:false,open:false,value:'',textContent:'',min:limits[0],max:limits[1],step:limits[2],dataset:{},styles:{},on:{},
    style:{setProperty(k,v){el.styles[k]=v}},getBoundingClientRect:()=>bounds,focus(){el.focused=true},
    addEventListener(t,f){el.on[t]=f},showModal(){el.open=true},close(){el.open=false;el.on.close?.()}};
  nodes.set(id,el);
 }
 return nodes.get(id);
};
const scope={console:{warn(){}},game:node('game'),bg:node('bg'),car:node('car'),$:node,selected,scene:'service',serviceOrigin:'garage',serviceSelection:'vehicle',busy:false,L:'assets/locations/',
 timingDraft:null,timingMessage:'',tuneServiceMessage:'',plugGapDraft:null,plugHeatDraft:null,plugGapMessage:'',componentServiceMessage:'',
 parkGarage(c){assert.equal(c,selected);parked++},
 tuneReady:()=>true,ownedCars:()=>[selected],componentReady:()=>true,componentAllowed:()=>true,
 recordedVehicleInspection:()=>({plugState:'normal'}),serviceReadout:()=>({lines:['Normal']}),
 renderServiceDiagnosis(){diagnosis++},renderServiceInspection(){inspections++},
 window:{addEventListener(t,f){listeners[t]=f},MMCAccount:{
  loadTiming:async()=>{if(loadFail)throw Error('offline');return 7},
  saveTiming:async v=>{if(fail)throw Error('offline');saved.timing=v},
  loadPlugSettings:async()=>({gap:95,heatRange:5}),
  savePlugSettings:async(g,h)=>{if(fail)throw Error('offline');saved.plug=[g,h]},
  performComponentService:async()=>{}
 }},
 document:{addEventListener(t,f){listeners[t]=f}}
};
vm.createContext(scope);vm.runInContext(source,scope);
const run=s=>vm.runInContext(s,scope);
// Use the actual close/input handlers from the game; no replacement implementation.
vm.runInContext(game.slice(game.indexOf("$('timing-close').addEventListener"),game.indexOf("$('oil-choice-close').addEventListener")),scope);
await run('openTiming(selected)');
assert.equal(node('timing-dialog').open,true);assert.equal(scope.game.dataset.workshopOverlay,'garage');assert.equal(scope.bg.hidden,false);assert.equal(scope.car.hidden,false);assert.equal(parked,1);
assert.match(scope.bg.src,/mum-and-dads-garage\/garage.png$/);
assert.equal(node('timing-input').value,'7');assert.equal(node('timing-input').styles['--range-start'],'50%');assert.equal(node('timing-input').styles['--range-end'],'67.5%');
assert.equal(node('timing-dialog').styles['--tune-w'],'700px');assert.equal(node('timing-dialog').styles['--tune-x'],'520px');
Object.assign(bounds,{left:10,top:250,width:370,height:247});
listeners.resize();assert.equal(node('timing-dialog').styles['--tune-w'],'336.7px');assert.equal(node('timing-dialog').styles['--tune-h'],'232.17999999999998px');
run('setTimingDraft(-20)');assert.equal(node('timing-minus').disabled,true);assert.equal(node('timing-input').styles['--range-start'],'0%');assert.equal(node('timing-input').styles['--range-end'],'50%');
run('setTimingDraft(23)');assert.equal(scope.timingDraft,-20);
run('setTimingDraft(13)');
fail=true;await run('applyTiming()');assert.equal(node('timing-dialog').open,true);assert.equal(scope.game.dataset.workshopOverlay,'garage');assert.match(node('timing-status').textContent,/Retry/);assert.equal(saved.timing,undefined);
fail=false;await run('applyTiming()');assert.equal(saved.timing,13);assert.equal(node('timing-dialog').open,false);assert.equal(scope.game.dataset.workshopOverlay,undefined);assert.equal(scope.bg.hidden,true);assert.equal(scope.car.hidden,true);
loadFail=true;await run('openTiming(selected)');assert.equal(node('timing-input').disabled,true);assert.match(node('timing-status').textContent,/unavailable/);run('closeTiming()');assert.equal(scope.game.dataset.workshopOverlay,undefined);loadFail=false;
await run('openTiming(selected)');node('timing-reset').on.click();assert.equal(scope.timingDraft,0);run('closeTiming()');assert.equal(saved.timing,13,'Closing an unsaved draft must not change the account');
scope.serviceSelection='plug';await run('openPlugWorkshop(selected)');assert.equal(scope.game.dataset.workshopOverlay,'garage');
assert.equal(node('plug-gap-display').textContent,'0.95 mm');assert.equal(node('plug-heat-display').textContent,'Standard');run('setPlugGapDraft(97)');assert.equal(scope.plugGapDraft,95);
run('setPlugGapDraft(110)');run('setPlugHeatDraft(9)');await run('refitWorkshopPlug()');assert.deepEqual(saved.plug,[110,9]);assert.equal(scope.game.dataset.workshopOverlay,undefined);
scope.serviceSelection='vehicle';scope.serviceOrigin='track-map';const previous=parked;
await run('openTiming(selected)');assert.equal(scope.game.dataset.workshopOverlay,'pits');assert.equal(parked,previous,'Never put the home garage behind the pits');
node('timing-dialog').close();assert.equal(scope.game.dataset.workshopOverlay,undefined);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(new Set(ids).size,ids.length);
for(const id of ['timing-input','timing-minus','timing-plus','timing-reset','timing-save','plug-gap-input','plug-heat-input','plug-service-refit'])assert.ok(ids.includes(id));
assert.match(html,/id="timing-input"[^>]*min="-20" max="20" step="1"/);assert.match(html,/id="plug-gap-input"[^>]*min="40" max="150" step="5"/);assert.match(html,/id="plug-heat-input"[^>]*min="1" max="9" step="1"/);
assert.match(html,/pwa\/workshop-overlay-v1\.7\.2\.css/);assert.match(css,/background:linear-gradient\(155deg,rgba\(25,29,32,\.80\),rgba\(13,17,21,\.66\)\)/);
assert.match(game,/offline-track-ui-v1\.7\.1\.mjs/);assert.equal(game.slice(game.indexOf('async function runComponentFlow('),game.indexOf('function show(name)')),original.slice(original.indexOf('async function runComponentFlow('),original.indexOf('function show(name)')),'Unrelated service and track operations must be unchanged.');
console.log('Workshop overlay: home garage/car, pit preview, responsive positioning, live slider fills, timing limits, failure/retry, save versus cancel, plug controls, dialog restoration and unchanged race operations passed.');
