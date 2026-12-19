import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const game=readFileSync(new URL('../graphics-overhaul/game-v1.8.0.js',import.meta.url),'utf8');
const code=game.slice(game.indexOf('/* Auto-update:'),game.lastIndexOf('init().then'));
function env({scene='garage',phase='offline-lobby',candidate='1.8.1',htmlVersion=candidate,scriptVersion=candidate,busy=false,trackBusy=false,hidden=false,online=true,failSave=false,raceBusy=false,raceResume=null,raceDuringFetch=false}={}){
 const hits=[],nav=[],saved=new Map(),shell={dataset:{scene:phase}},events={};
 let now=0;
 const context=vm.createContext({URL,AbortController,Date,JSON,console,queueMicrotask,
  $:()=>shell,performance:{now:()=>now},VERSION:'1.8.0',SAVE:'profile',scene,busy,licenceLoading:false,licenceIssueBusy:false,licenceLicensed:true,
  serviceOrigin:'garage',partCategory:'Consumables',state:{id:'01',cash:400,rep:0,transmission:'automatic'},
  offlineTrackUI:{isRaceActive:()=>shell.dataset.scene==='race',isUpdateBusy:()=>raceBusy,getUpdateResume:()=>raceResume??{venue:'strip'}},
  document:{hidden,querySelector:()=>({id:'some-open-dialog'}),addEventListener:(n,f)=>events[n]=f},navigator:{onLine:online},
  window:{MMC_ACCOUNT_UID:'alice',MMCTrack:{isBusy:()=>trackBusy},MMCMenu:{isOpen:()=>true},addEventListener(){}},
  location:{href:'https://cx1320.github.io/midnight-motor-club/',replace:url=>nav.push(url)},
  localStorage:{setItem:(k,v)=>{if(failSave)throw Error('full');saved.set(k,v)}},sessionStorage:{setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k),getItem:k=>saved.get(k)},
  setTimeout:()=>1,clearTimeout(){},setInterval(){},
  DOMParser:class{parseFromString(){return {title:'Midnight Motor Club V'+htmlVersion,querySelectorAll:()=>[],getElementById:()=>({textContent:JSON.stringify('graphics-overhaul/game-v'+htmlVersion+'.js')})}}},
  fetch:async url=>{const path=new URL(url).pathname.split('/').pop();hits.push(path);
   if(path==='release.json')return {ok:true,json:async()=>({version:candidate})};
   if(path==='index.html')return {ok:true,text:async()=>''};
   if(raceDuringFetch){shell.dataset.scene='race';context.scene='offline-track';}
   return {ok:true,text:async()=>"VERSION='"+scriptVersion+"'"};
  }
 });
 vm.runInContext(code,context);return {context,check:()=>vm.runInContext('checkForUpdate()',context),hits,nav,saved,shell,advance:n=>now+=n};
}
for(const scene of ['garage','map','vic-roads','collection','parts','service','shop','track-map','scrutineering','choose','transmission']){
 const e=env({scene});await e.check();assert.equal(e.nav.length,1,scene+' updates even with a dialog and menu open');
}
for(const phase of ['offline-lobby','results']){
 const e=env({scene:'offline-track',phase});await e.check();assert.equal(e.nav.length,1,phase+' may update');
}
let e=env({scene:'offline-track',phase:'race'});await e.check();assert.equal(e.hits.length,0);e.shell.dataset.scene='offline-lobby';await e.check();assert.equal(e.nav.length,1);
e=env({candidate:'1.9.0'});await e.check();assert.equal(e.nav.length,1,'major release refreshes automatically');
for(const opt of [{raceDuringFetch:true},{hidden:true},{online:false},{busy:true},{trackBusy:true},{raceBusy:true},{failSave:true},{htmlVersion:'1.8.0'},{scriptVersion:'1.8.0'}]){
 e=env(opt);await e.check();assert.equal(e.nav.length,0,JSON.stringify(opt));
}
const resume={venue:'cash-days',paid:true,eventId:'test-event-0000001',tournament:{round:1,status:'active'}};
e=env({scene:'offline-track',raceResume:resume});await e.check();assert.deepEqual(JSON.parse(e.saved.get('mmc-update-race:alice')),resume);
e=env({scene:'offline-track',raceResume:{venue:'strip',licenceTest:true}});await e.check();assert.equal(e.saved.get('mmc-update-return-scene:alice'),'vic-roads');
e=env({candidate:'1.8.0'});await e.check();e.advance(4999);await e.check();assert.equal(e.hits.length,1);e.advance(1);await e.check();assert.equal(e.hits.length,2);
console.log('All menus, open dialogs, lobbies, settled rewards, major automatic refresh, active race protection including transition during fetch, safe writes, version consistency and race/lesson restore passed.');
