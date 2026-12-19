import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {createTrackStore} from './scrutineering-v1.8.0.mjs';
import {TRACK_RULES_VERSION,LICENCE_RULES_VERSION} from './track-rules-v1.8.0.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const game=read('graphics-overhaul/game-v1.8.0.js'),html=read('index.html'),account=read('pwa/account-v1.8.0.js');
assert.equal(TRACK_RULES_VERSION,'2');assert.equal(LICENCE_RULES_VERSION,'2');
const uid='test-owner',auth={currentUser:{uid}},docs=new Map([
 ['driverProfiles/'+uid,{name:'Old Racer',key:'old racer',createdAt:1}],
 ['driverRuleAcceptances/'+uid+'/versions/1',{version:'1',acceptedAt:1}]
]);
const snap=key=>({exists:()=>docs.has(key),data:()=>docs.get(key)});
const sdk={doc:(_,...parts)=>parts.join('/'),getDocFromServer:async key=>snap(key),serverTimestamp:()=>2,runTransaction:async(_,action)=>action({get:async key=>snap(key),set:(key,value)=>docs.set(key,value)})};
const track=createTrackStore({sdk,db:{},auth,deadline:p=>p});
assert.equal(await track.loadRulesAcceptance(uid,LICENCE_RULES_VERSION),false,'Old rules are not an MMC licence');
assert.equal((await track.loadDriver(uid)).name,'Old Racer');
assert.equal(await track.acceptRules(uid,LICENCE_RULES_VERSION),true);
assert.equal(await track.loadRulesAcceptance(uid,LICENCE_RULES_VERSION),true);
assert.equal(docs.get('driverProfiles/'+uid).name,'Old Racer','No rename of existing drivers');
auth.currentUser={uid:'someone-else'};await assert.rejects(track.loadRulesAcceptance(uid,LICENCE_RULES_VERSION));auth.currentUser={uid};
assert.match(account,/trackStore\.loadRulesAcceptance\(uid,LICENCE_RULES_VERSION\)/);
assert.match(account,/trackStore\.acceptRules\(uid,LICENCE_RULES_VERSION\)/);
assert.match(game,/if\(state&&!licenceLicensed&&!\['choose','transmission','garage','map','vic-roads'\].includes\(name\)\)name='garage'/);
assert.match(game,/async function enterOfflineTrack\(venue='strip',updateResume=null\)\{\s*if\(!licenceLicensed\)return/);
assert.match(game,/if\(!licenceLicensed\|\|scene!=='scrutineering'\|\|!canSignTrack\(\)\)return/);
const nodes=new Map(),storage=new Map(),session=new Map(),calls=[];let saved=false,driver={name:'Old Racer'};
function node(id){
 if(!nodes.has(id)){
  const n={id,hidden:false,disabled:false,open:false,checked:false,value:'',dataset:{},children:[],classList:{toggle(){},add(){},remove(){}},events:{},textContent:'',style:{setProperty(){}},
   addEventListener(t,f){this.events[t]=f},focus(){},setAttribute(k,v){this[k]=v},append(v){this.children.push(v)},replaceChildren(){this.children=[]},showModal(){this.open=true},close(){this.open=false}};
  nodes.set(id,n);
 }
 return nodes.get(id);
}
const scope={console,state:{id:'01',transmission:'automatic'},scene:'garage',busy:false,selected:{id:'01'},$:node,game:node('game'),keys:node('keys'),sky:node('sky-exit'),localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},document:{createElement:node},
 window:{MMC_ACCOUNT_UID:uid,MMCAccount:{trackRules:['Rule'],cleanDriverName:name=>{if(name.length<2)throw Error('Invalid name');return {name}},loadLicence:async()=>({driver,licensed:saved}),issueLicence:async name=>{calls.push(name);saved=true;return{driver:driver??{name},licensed:true}}}},
 show:name=>{scope.scene=name}
};
vm.createContext(scope);const code=game.slice(game.indexOf('/* Mandatory VicRoads onboarding.'),game.indexOf('function show(name){'));
vm.runInContext(code,scope);const run=s=>vm.runInContext(s,scope);
await run('refreshLicence()');
assert.equal(scope.game.dataset.licence,'locked');assert.equal(node('car-service').disabled,true);assert.equal(node('keys').disabled,true);assert.equal(node('tote-slots').hidden,true);
for(const id of ['budget-shop-map','racetrack-map','cash-days-map','maccas-map','shop-map-rookline','shop-map-vanta','shop-map-overpass'])assert.equal(node(id).disabled,true);
assert.equal(run('remindExistingPlayer()'),true);assert.equal(node('licence-reminder').open,true);
node('licence-reminder-ok').events.click();assert.equal(scope.scene,'vic-roads');assert.equal(node('licence-reminder').open,false);assert.equal(node('licence-dialog').open,true);assert.equal(run('needsLicenceReminder()'),false);
await Promise.resolve();await Promise.resolve();await Promise.resolve();
run('leaveLicenceCentre()');assert.equal(scope.scene,'garage');assert.equal(run('remindExistingPlayer()'),false);
node('licence-go-map').events.click();assert.equal(scope.scene,'vic-roads');assert.equal(node('licence-dialog').open,true);
await Promise.resolve();await Promise.resolve();await Promise.resolve();
node('licence-accept').checked=true;await run('claimLicence()');assert.equal(calls.length,0,'No licence without a practical test');
run('practicalPassed=true;renderLicenceCentre()');node('licence-accept').checked=false;await run('claimLicence()');assert.equal(calls.length,0,'Rules must be accepted');
node('licence-accept').checked=true;await run('claimLicence()');assert.deepEqual(calls,['Old Racer']);
assert.equal(scope.game.dataset.licence,'issued');for(const id of ['budget-shop-map','racetrack-map','cash-days-map','maccas-map'])assert.equal(node(id).disabled,false);
run('leaveLicenceCentre()');assert.equal(scope.scene,'map');run('applyLicenceGate()');assert.equal(node('vic-roads-map').hidden,false);
run('openLicenceCentre(false)');assert.equal(scope.scene,'vic-roads');assert.equal(node('licence-practice').disabled,false);assert.equal(node('licence-earned').hidden,false);assert.equal(node('licence-driver-name').readOnly,true);
run('leaveLicenceCentre()');assert.equal(scope.scene,'map');
assert.ok(!game.includes('openDriverName('));assert.ok(!game.includes('MMCAccount.createDriverName('));assert.match(game,/t.data.driver\?\.name===licenceDriver\?\.name/);
assert.match(game,/if\(!licenceLicensed\)\{openLicenceCentre\(\);return;\}drive/);
scope.scene='garage';run('applyLicenceGate();startWalkthrough()');assert.equal(node('mmc-walkthrough').hidden,false);assert.equal(node('walkthrough-title').textContent,'Your garage');
run('guideIndex++;renderWalkthrough()');assert.equal(node('walkthrough-title').textContent,'Service & repairs');run('closeWalkthrough(true);startWalkthrough()');assert.equal(node('mmc-walkthrough').hidden,true);
run('replayWalkthroughs();startWalkthrough()');assert.equal(node('mmc-walkthrough').hidden,false);run('closeWalkthrough()');
scope.scene='shop';run('startWalkthrough()');assert.equal(node('walkthrough-title').textContent,'Select a part type');
scope.scene='track-map';run('startWalkthrough()');assert.equal(node('walkthrough-title').textContent,'First track day');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids.length,new Set(ids).size);assert.ok(ids.includes('vic-roads-map')&&ids.includes('licence-dialog'));
console.log('Cloud licence version, existing-player requalification, lock gate, no unearned licence, rules acceptance, unlock and replayable walkthroughs passed.');
