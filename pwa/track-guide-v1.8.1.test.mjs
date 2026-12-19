import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {inspectTrackVehicleAutomatic,starterTrackSafety} from './scrutineering-v1.8.0.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const game=read('graphics-overhaul/game-v1.8.1.js'),html=read('index.html'),css=read('pwa/track-guide-v1.8.1.css'),input=read('pwa/input-v1.8.1.js');
const nodes=new Map(),storage=new Map(),visits=[];let starts=0;
function node(id){if(!nodes.has(id))nodes.set(id,{id,textContent:'',open:false,hidden:false,disabled:false,dataset:{},events:{},attrs:{},setAttribute(k,v){this.attrs[k]=v},focus(){},showModal(){this.open=true},close(){this.open=false},addEventListener(t,f){this.events[t]=f}});return nodes.get(id);}
const driver={name:'Test Driver'},plate='ABC-123';
let safety={...starterTrackSafety(plate),tyreCondition:90};
const context={console,$:node,scene:'track-map',state:{id:'01'},cars:[{id:'01',name:'Holden VX'}],selected:{id:'01'},busy:false,buttonTimer:0,licenceLicensed:true,licenceDriver:driver,serviceOrigin:'garage',
 localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
 window:{MMC_ACCOUNT_UID:'track-test',MMCAccount:{trackRulesVersion:'2',trackRules:['Rule'],inspectTrackVehicleAutomatic,loadTrackInspection:async()=>({vehicle:{modelId:'01',plate},safety:{...safety},driver,rulesAccepted:true})}},
 show:n=>{context.scene=n;visits.push(n);},enterOfflineTrack:()=>{assert.ok(context.window.MMCTrack.getCheckIn(),'No start without actual check-in');starts++},setTimeout:fn=>{fn();return 0;}
};
vm.createContext(context);
const run=s=>vm.runInContext(s,context);
run(game.slice(game.indexOf('const inspectionItems='),game.indexOf('/* Mandatory VicRoads onboarding.')));
run(game.slice(game.indexOf('// Track day guide.'),game.indexOf("$('licence-go-map').addEventListener")));
run(game.slice(game.indexOf('for(const [key,destination] of Object.entries(trackDestinations))'),game.indexOf("$('scrut-rules-open').addEventListener")).replace('for(const [key,destination] of Object.entries(trackDestinations))',"for(const [key,destination] of Object.entries({staging:{title:'Staging'},timing:{title:'Timing'}}))"));
run('updateTrackBadge();maybeTrackGuide()');
assert.equal(node('track-guide-dialog').open,true);assert.equal(node('track-checkin-status').textContent,'SIGN-IN REQUIRED');assert.equal(node('track-next-action').textContent,'Sign in at Scrutineering →');
assert.equal(context.window.MMCTrack.getCheckIn(),null);
node('track-guide-start').events.click();assert.equal(context.scene,'scrutineering');assert.equal(node('track-guide-dialog').open,false);assert.equal(starts,0);
await run('loadScrutineering()');assert.equal(node('scrut-sign').disabled,false);assert.equal(node('scrut-stage').hidden,true);
assert.match(node('scrut-status').textContent,/press Sign in/);
await run('signTrack()');assert.equal(context.window.MMCTrack.getCheckIn().signature,driver.name);
assert.equal(node('scrut-stage').hidden,false);assert.equal(node('scrut-sign').hidden,true);
assert.equal(node('track-checkin-status').textContent,'DRIVER SIGNED IN');assert.equal(node('track-next-action').textContent,'Go to Staging →');
node('scrut-stage').events.click();assert.equal(starts,1);assert.equal(context.scene,'track-map');
run('maybeTrackGuide()');assert.equal(node('track-guide-dialog').open,false,'only automatic on first visit');
node('track-guide-help').events.click();assert.equal(node('track-guide-dialog').open,true,'always replayable');assert.equal(node('track-guide-start').textContent,'Go to Staging');
node('track-guide-close').events.click();
run('resetTrackVisit()');assert.equal(node('track-checkin-status').textContent,'SIGN-IN REQUIRED');
node('track-staging').events.click();assert.equal(context.scene,'scrutineering');assert.equal(starts,1,'clicking Staging before signing in must only open Scrutineering');
safety={...safety,tyreCondition:25};await run('loadScrutineering()');await run('signTrack()');
assert.equal(context.window.MMCTrack.getCheckIn(),null);assert.equal(node('scrut-stage').hidden,true);assert.equal(node('scrut-pits').hidden,false);
node('scrut-stage').events.click();assert.equal(starts,1,'failed inspection must not bypass gate');
node('scrut-pits').events.click();assert.equal(context.scene,'service');assert.equal(context.serviceOrigin,'track-map');
context.scene='scrutineering';safety={...safety,tyreCondition:88};run('chooseTrackMode("guest")');await run('loadScrutineering()');await run('signTrack()');
assert.equal(context.window.MMCTrack.getCheckIn().mode,'guest');assert.equal(node('track-checkin-status').textContent,'GUEST SIGNED IN');node('scrut-stage').events.click();assert.equal(starts,2);
run('resetTrackVisit()');context.licenceLicensed=false;run('maybeTrackGuide();nextTrackAction()');assert.equal(starts,2);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]);assert.equal(ids.length,new Set(ids).size);
for(const id of ['track-guide-dialog','track-guide-start','track-guide-help','track-checkin-card','track-next-action','scrut-stage','scrut-pits'])assert.ok(ids.includes(id));
assert.match(html,/class="scrut-footer"[\s\S]*id="scrut-sign"[\s\S]*id="scrut-stage"/);
assert.match(css,/#scrutineering .scrut-footer\{flex:none/);assert.match(input,/dialog\?\.id==='track-guide-dialog'/);assert.match(game,/if\(\(!street&&!admission\)\|\|!selected\|\|busy\|\|scene!==origin\)return/);
assert.equal(JSON.parse(read('release.json')).version,'1.8.1');
console.log('First-visit guide, replay, direct sign-in, actual named-driver/guest inspection, permanent check-in indicator, direct race entry, failure-to-pits, gate enforcement, visit reset and fixed sign-in footer passed.');
