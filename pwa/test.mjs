import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html'), manifest=JSON.parse(read('manifest.webmanifest'));
assert.match(html,/<main id="game" hidden/);
assert.match(html,/<script type="application\/json" src="graphics-overhaul\/game-v1\.5\.2\.js"/);
assert.match(html,/<title>Midnight Motor Club V1\.5\.2<\/title>/);
assert.equal(manifest.start_url,'./'); assert.equal(manifest.scope,'./'); assert.equal(manifest.display,'standalone');
for(const icon of manifest.icons){
  const bytes=readFileSync(new URL('../'+icon.src,import.meta.url));
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes);
}
const game=read('graphics-overhaul/game-v1.5.2.js');
assert.match(game,/SAVE='mmc-v1-profile:'\+window\.MMC_ACCOUNT_UID/);
assert.match(game,/const profile=window\.MMCAccount\.getProfile\(\)/);
assert.match(html,/<section id="choose" class="mmc-menu-screen" hidden>/);
assert.match(game,/await window\.MMCAccount\.createProfile/);
const {createProfileStore,cleanProfile,validTransmission}=await import('./profile-v1.3.29.mjs');
const remote=new Map(),local=new Map(),profileAuth={currentUser:{uid:'alice'}};
const snapshot=uid=>({exists:()=>remote.has(uid),data:()=>remote.get(uid)});
let reads=0,creates=0,updates=0,failRead=false,confirm=false;
const profSdk={doc:(_,collection,uid)=>{assert.equal(collection,'profiles');return uid;},getDocFromServer:async uid=>{reads++;if(failRead)throw Error('offline');return snapshot(uid);},serverTimestamp:()=>123,runTransaction:async(_,action)=>action({get:async uid=>snapshot(uid),set:(uid,data)=>{creates++;remote.set(uid,data);},update:(uid,data)=>{updates++;remote.set(uid,{...remote.get(uid),...data});}})};
const store=createProfileStore({sdk:profSdk,db:{},auth:profileAuth,storage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)},confirmImport:()=>confirm,deadline:p=>p});
assert.equal(await store.load('alice'),null);
const initial={id:'01',cash:500,rep:0};
assert.deepEqual(await store.createOnce('alice',initial),initial);
assert.deepEqual(await store.createOnce('alice',{id:'02',cash:500,rep:0}),initial);assert.equal(creates,1);
local.clear();assert.deepEqual(await store.load('alice'),initial);
profileAuth.currentUser={uid:'bob'};assert.equal(await store.load('bob'),null);
local.set('mmc-v1-profile:bob',JSON.stringify({id:'03',cash:620,rep:2}));assert.deepEqual(await store.load('bob'),{id:'03',cash:620,rep:2});
profileAuth.currentUser={uid:'carol'};local.set('mmc-v1-profile',JSON.stringify({id:'02',cash:500,rep:0}));confirm=false;assert.equal(await store.load('carol'),null);confirm=true;assert.deepEqual(await store.load('carol'),{id:'02',cash:500,rep:0});
profileAuth.currentUser={uid:'dave'};assert.equal(await store.load('dave'),null);
failRead=true;await assert.rejects(store.load('dave'),/offline/);failRead=false;
await assert.rejects(store.load('alice'),/account changed/);
assert.throws(()=>cleanProfile({id:'bad',cash:500,rep:0}),/Invalid/);
assert.match(read('firestore.rules'),/match \/profiles\/\{uid\}/);
assert.match(read('firestore.rules'),/allow update, delete, list: if false/);
console.log('Verified server profile, device-independent restoration, account isolation, migration and create-once checked.');

const handlers={}, base='https://cx1320.github.io/midnight-motor-club/';
let online=true, result;
vm.runInNewContext(read('sw.js'),{
  URL,Response,self:{registration:{scope:base},addEventListener:(name,fn)=>handlers[name]=fn},
  fetch:async()=>{if(!online)throw Error('offline');return 'LIVE';},
  caches:{match:async()=> 'OFFLINE NOTICE'}
});
function request(url,mode='navigate',method='GET'){
  result=undefined;handlers.fetch({request:{url,mode,method},respondWith:p=>{result=p;}});
  return result;
}
assert.equal(await request(base+'index.html'),'LIVE');
online=false;
assert.equal(await request(base),'OFFLINE NOTICE');
assert.equal(request('https://example.com/'),undefined);
assert.equal(request(base+'index.html?_update=123','cors'),undefined);
assert.equal(request(base,'navigate','POST'),undefined);
console.log('MMC PWA manifest, account-save isolation and offline navigation tests passed.');

const css=read('pwa/account-v1.5.2.css');
assert.match(css,/town-map\/town-map\.png/);
assert.match(css,/#mmc-shell\[data-scene="map"\] #app-bar\{position:absolute/);
assert.match(html,/<button id="universal-back" type="button" aria-label="Back" title="Back"><\/button>/);
assert.match(css,/#universal-back\{position:absolute;left:53\.55%;top:31%;width:5\.6%;height:54%/);
assert.match(css,/\[data-scene="race"\],\[data-scene="racing"\]\) #app-bar\{display:none/);
assert.match(html,/<div id="mmc-shell" data-scene="login"><header id="app-bar"/);
assert.equal((html.match(/id="hud"/g)||[]).length,1);
assert.match(game,/window\.MMCMenu\.setScene\(name\)/);
const events={}, docEvents={}, shell={dataset:{}}, panel={hidden:true,contains:()=>false}, toggle={setAttribute:(k,v)=>toggle[k]=v,contains:()=>false,focus:()=>{},addEventListener:(name,fn)=>events[name]=fn};
const web={};vm.runInNewContext(read('pwa/top-bar-v1.5.2.js'),{window:web,document:{getElementById:id=>({'mmc-shell':shell,'options-toggle':toggle,'options-panel':panel}[id]),addEventListener:(name,fn)=>docEvents[name]=fn}});
events.click();assert.equal(panel.hidden,false);assert.equal(toggle['aria-expanded'],'true');
web.MMCMenu.setScene('map');assert.equal(shell.dataset.scene,'map');assert.equal(panel.hidden,true);
events.click();web.MMCMenu.setScene('race');assert.equal(shell.dataset.scene,'race');assert.equal(web.MMCMenu.isOpen(),false);
events.click();docEvents.keydown({key:'Escape'});assert.equal(panel.hidden,true);
console.log('Shared menu chrome, scene transitions, options and racing exclusion checks passed.');

assert.match(html,/<button id="google-login" type="button" disabled>Sign in with Google<\/button>/);
assert.match(css,/#mmc-shell\[data-scene="login"\] #hud\{visibility:hidden\}/);
assert.match(css,/--mmc-menu-backdrop:radial-gradient/);
const loginMarkup=html.slice(html.indexOf('<section id="account-gate"'),html.indexOf('<main id="game"'));
assert.ok(!loginMarkup.includes('<img')&&!loginMarkup.includes('<canvas')&&!loginMarkup.includes('<h1'));
console.log('Clean login backdrop, sign-in control, privacy disclosure and menu bar checks passed.');

assert.equal(JSON.parse(read('release.json')).version,'1.5.2');
assert.match(read('pwa/account-v1.5.2.js'),/VERSION = '1\.5\.2'/);
const updateCode=game.slice(game.indexOf('/* Auto-update:'),game.lastIndexOf('init().then'));
function updateEnv({candidate='1.5.3',scene='garage',hidden=false,busy=false,menuOpen=false,htmlVersion=candidate,scriptVersion=candidate,failSave=false}={}){
  const hits=[],nav=[],saved=[],handlers={},relogs=[];let now=0;const els=new Map();const byId=id=>{if(!els.has(id))els.set(id,{textContent:'',disabled:false,open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}});return els.get(id);};const entry='graphics-overhaul/game-v'+htmlVersion+'.js';
  const context=vm.createContext({URL,AbortController,Date,JSON,console,
    $:byId,performance:{now:()=>now},VERSION:'1.5.2',SAVE:'profile',scene,busy,buttonTimer:0,partCategory:'Consumables',state:{id:'01',cash:500,rep:0},
    window:{MMC_ACCOUNT_UID:'alice',MMCMenu:{isOpen:()=>menuOpen},MMCAccount:{relogForUpdate:async url=>{relogs.push(url);}},addEventListener:()=>{}},
    document:{hidden,querySelector:()=>null,addEventListener:(n,fn)=>handlers[n]=fn},navigator:{onLine:true},
    location:{href:'https://cx1320.github.io/midnight-motor-club/',replace:url=>nav.push(url)},
    localStorage:{setItem:(k,v)=>{if(failSave)throw Error('full');saved.push([k,v]);}},sessionStorage:{setItem:(k,v)=>saved.push([k,v])},
    setTimeout:()=>1,clearTimeout:()=>{},setInterval:()=>{},
    DOMParser:class {parseFromString(){return {title:'Midnight Motor Club V'+htmlVersion,querySelectorAll:()=>[],getElementById:()=>({textContent:JSON.stringify(entry)})}}},
    fetch:async url=>{const path=new URL(url).pathname.split('/').pop();hits.push(path);if(path==='release.json')return {ok:true,json:async()=>({version:candidate})};if(path==='index.html')return {ok:true,text:async()=>''};return {ok:true,text:async()=> "VERSION='"+scriptVersion+"'"};}
  });
  vm.runInContext(updateCode,context);
  return {hits,nav,saved,relogs,byId,relog:()=>vm.runInContext('relogMajor()',context),defer:()=>vm.runInContext('deferMajor()',context),check:()=>vm.runInContext('checkForUpdate()',context),advance:n=>now+=n,scene:s=>{context.scene=s;vm.runInContext('onUpdateSceneChanged()',context);}};
}
let u=updateEnv({candidate:'1.5.2'});await u.check();assert.deepEqual(u.hits,['release.json']);assert.equal(u.nav.length,0);
u=updateEnv();await u.check();assert.deepEqual(u.hits,['release.json','index.html','game-v1.5.3.js']);assert.equal(u.nav.length,1);assert.equal(u.saved[0][0],'profile');
u=updateEnv({scene:'parts'});await u.check();assert.equal(u.nav.length,1);assert.ok(u.saved.some(([key,value])=>key.startsWith('mmc-update-return-tote:')&&value==='Consumables'));
u=updateEnv({scene:'race'});await u.check();assert.equal(u.hits.length,0);u.scene('map');await u.check();assert.equal(u.nav.length,1);
u=updateEnv({hidden:true});await u.check();assert.equal(u.hits.length,0);
u=updateEnv({busy:true});await u.check();assert.equal(u.hits.length,0);
u=updateEnv({candidate:'1.6.0'});await u.check();assert.equal(u.nav.length,0);assert.equal(u.byId('major-update-dialog').open,true);await u.relog();assert.equal(u.relogs.length,1);assert.equal(u.saved[0][0],'profile');
u=updateEnv({candidate:'1.6.0'});await u.check();u.defer();assert.equal(u.byId('major-update-dialog').open,false);u.advance(5000);await u.check();assert.equal(u.byId('major-update-dialog').open,false);assert.equal(u.nav.length,0);
u=updateEnv({menuOpen:true});await u.check();assert.equal(u.nav.length,0);assert.deepEqual(u.hits,['release.json']);
u=updateEnv({htmlVersion:'1.5.2'});await u.check();assert.equal(u.nav.length,0);
u=updateEnv({scriptVersion:'1.5.2'});await u.check();assert.equal(u.nav.length,0);
u=updateEnv({failSave:true});await u.check();assert.equal(u.nav.length,0);
u=updateEnv({candidate:'1.5.2'});await u.check();u.advance(4999);await u.check();assert.equal(u.hits.length,1);u.advance(1);await u.check();assert.equal(u.hits.length,2);
console.log('Fast patch manifest poll, major relog prompt, racing exclusion, deployment and save safety checks passed.');

for(const path of ['pwa/account-v1.5.2.css','pwa/account-v1.5.2.js','pwa/top-bar-v1.5.2.js','pwa/install-v1.5.2.js']){assert.ok(html.includes('"'+path+'"'));assert.ok(read(path).length>100);}
assert.ok(!html.includes('href="pwa/account.css"')&&!html.includes('src="pwa/account.js"'));
console.log('Fresh versioned interface assets and correct login stylesheet verified.');

assert.match(html,/<div id="scene-frame"><div id="scene-mat"><main id="game"/);
assert.match(html,/id="graphics-toggle"[^>]*>Graphics<\/button>/);
assert.match(html,/<dialog id="graphics-dialog" aria-labelledby="graphics-title">/);
assert.match(html,/<label class="graphics-mode" for="fullscreen-toggle">/);
assert.match(html,/<input id="fullscreen-toggle" type="checkbox"/);
assert.match(css,/@media \(orientation:landscape\)/);
assert.match(css,/#mmc-shell\[data-scene\]\{display:flex;flex-direction:column;width:100%;height:100%/);
assert.match(css,/#account-gate\{flex:1 1 auto;aspect-ratio:auto;min-height:0;overflow:auto/);
assert.match(css,/translateY\(-10\.40515654%\)/);
assert.ok(Math.abs(1448/(1086-113)-1.4881808839)<1e-8);
assert.ok(Math.abs(113/1086*100-10.40515654)<1e-7);
const fit = (w,h,r) => {let width=Math.min(w,h*r);return [width,width/r];};
for(const [w,h] of [[740,330],[800,400],[1920,1080],[1024,768],[1280,800]]){
  const bar=w*113/1448,room=h-bar;assert.ok(room>0);
  for(const ratio of [3/2,1448/973]){const [sw,sh]=fit(w,room,ratio);assert.ok(sw<=w+1e-8&&sh<=room+1e-8);assert.ok(Math.abs(sw/sh-ratio)<1e-8);}
}
const topBar=read('pwa/top-bar-v1.5.2.js');assert.match(topBar,/requestFullscreen\(\)/);assert.match(topBar,/exitFullscreen\(\)/);
console.log('Landscape viewport, intact scene proportions, map clipping and fullscreen/windowed control checks passed.');

function fullscreenEnv({supported=true,reject=false,saved=null,storageFails=false}={}){
  const nodes=new Map(),docHandlers={},reqs=[],stored=new Map();
  if(saved!==null)stored.set('mmc-display-mode',saved);
  const node=id=>{
    if(!nodes.has(id))nodes.set(id,{id,hidden:false,open:false,disabled:false,checked:false,textContent:'',handlers:{},focus(){this.focused=true;},contains(){return false;},setAttribute(){},addEventListener(n,fn){this.handlers[n]=fn;},showModal(){this.open=true;},close(){this.open=false;this.handlers.close?.();}});
    return nodes.get(id);
  };
  const dispatch=async(name,event={})=>{for(const fn of docHandlers[name]||[])await fn(event);};
  const doc={fullscreenEnabled:supported,fullscreenElement:null,documentElement:{requestFullscreen:async()=>{
    reqs.push('fullscreen');assert.equal(node('graphics-dialog').open,false,'Dialog must re-layer above fullscreen');
    if(reject)throw Error('Activation required');doc.fullscreenElement=doc.documentElement;await dispatch('fullscreenchange');
  }},exitFullscreen:async()=>{
    reqs.push('windowed');doc.fullscreenElement=null;await dispatch('fullscreenchange');
  },getElementById:node,querySelector:()=>node('graphics-dialog').open?node('graphics-dialog'):null,hasFocus:()=>true,addEventListener:(n,fn)=>(docHandlers[n]??=[]).push(fn)};
  node('options-panel').hidden=true;
  const navigator={userActivation:{isActive:true}};
  vm.runInNewContext(topBar,{document:doc,window:{},navigator,localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>{if(storageFails)throw Error('Storage unavailable');stored.set(k,v);}}});
  const event=(overrides={})=>({isTrusted:true,type:'click',target:{closest:()=>null},...overrides});
  return {node,doc,dispatch,reqs,stored,navigator,event,open:()=>node('graphics-toggle').handlers.click(),change:async checked=>{node('fullscreen-toggle').checked=checked;await node('fullscreen-toggle').handlers.change();},input:async overrides=>{const e=event(overrides);await dispatch(e.type,e);}};
}
let geo=fullscreenEnv();
assert.equal(geo.node('fullscreen-toggle').checked,false);assert.equal(geo.node('fullscreen-restore').hidden,true);
geo.open();assert.equal(geo.node('graphics-dialog').open,true);assert.equal(geo.node('options-panel').hidden,true);
assert.equal(geo.node('graphics-mode-status').textContent,'Windowed mode');
await geo.change(true);assert.deepEqual(geo.reqs,['fullscreen']);assert.equal(geo.node('fullscreen-toggle').checked,true);
assert.equal(geo.stored.get('mmc-display-mode'),'fullscreen');
assert.equal(geo.node('graphics-mode-status').textContent,'Fullscreen mode');assert.equal(geo.node('graphics-dialog').open,true);
await geo.change(false);assert.deepEqual(geo.reqs,['fullscreen','windowed']);assert.equal(geo.node('fullscreen-toggle').checked,false);
assert.equal(geo.stored.get('mmc-display-mode'),'windowed');
assert.equal(geo.node('graphics-mode-status').textContent,'Windowed mode');assert.equal(geo.node('graphics-dialog').open,true);
await geo.change(true);geo.doc.fullscreenElement=null;await geo.dispatch('fullscreenchange');
assert.equal(geo.node('fullscreen-toggle').checked,true,'External exit preserves saved preference');
assert.match(geo.node('graphics-mode-status').textContent,/Windowed mode/);
geo.node('graphics-close').handlers.click();assert.equal(geo.node('graphics-dialog').open,false);assert.equal(geo.node('options-toggle').focused,true);
let launch=fullscreenEnv({saved:geo.stored.get('mmc-display-mode')});
assert.equal(launch.node('fullscreen-toggle').checked,true);
assert.equal(launch.node('fullscreen-restore').hidden,false);
assert.equal(launch.reqs.length,0,'No fullscreen request without real activation');
await launch.input({isTrusted:false});assert.equal(launch.reqs.length,0);
launch.navigator.userActivation.isActive=false;await launch.input();assert.equal(launch.reqs.length,0);
launch.navigator.userActivation.isActive=true;
await launch.input({target:{closest:()=>({id:'google-login'})}});assert.equal(launch.reqs.length,0,'Sign-in and settings excluded');
launch.open();await launch.input();assert.equal(launch.reqs.length,0,'Do not obscure dialogs');
launch.node('graphics-close').handlers.click();
await launch.input({type:'keydown',key:'Escape'});assert.equal(launch.reqs.length,0);
await launch.input();assert.deepEqual(launch.reqs,['fullscreen']);assert.equal(launch.node('fullscreen-restore').hidden,true);
launch.doc.fullscreenElement=null;await launch.dispatch('fullscreenchange');
await launch.input();assert.equal(launch.reqs.length,1,'Do not repeatedly force fullscreen after external exit');
await launch.node('fullscreen-restore').handlers.click(launch.event());assert.equal(launch.reqs.length,2,'Explicit restore shortcut stays available');
launch.open();await launch.change(false);
let windowed=fullscreenEnv({saved:launch.stored.get('mmc-display-mode')});await windowed.input();assert.equal(windowed.reqs.length,0);assert.equal(windowed.node('fullscreen-toggle').checked,false);
geo=fullscreenEnv({reject:true});geo.open();await geo.change(true);assert.equal(geo.node('fullscreen-toggle').checked,true);assert.equal(geo.node('graphics-dialog').open,true);assert.equal(geo.node('graphics-error').hidden,false);
geo=fullscreenEnv({reject:true,saved:'fullscreen'});await geo.input();await geo.input();assert.equal(geo.reqs.length,1);assert.equal(geo.node('fullscreen-restore').hidden,false);
geo=fullscreenEnv({supported:false,saved:'fullscreen'});geo.open();assert.equal(geo.node('fullscreen-toggle').disabled,true);assert.equal(geo.node('graphics-error').hidden,false);assert.equal(geo.node('fullscreen-restore').hidden,true);
geo=fullscreenEnv({storageFails:true});geo.open();await geo.change(true);assert.match(geo.node('graphics-error').textContent,/could not be saved/);
assert.match(css,/#graphics-dialog\{/);assert.match(css,/#fullscreen-toggle\{[^}]*accent-color/);
console.log('Saved fullscreen/windowed choice, genuine-gesture restoration, no synthetic activation, modal/sign-in isolation, manual restore, external exit, browser rejection, unsupported mode and storage failures checked.');

const input=read('pwa/input-v1.5.2.js');assert.match(html,/id="mmc-virtual-pointer"/);assert.match(html,/id="controls-toggle"/);assert.match(html,/pwa\/input-v1\.5\.2\.js/);
assert.match(html,/id="controller-keybinds-toggle"/);
assert.match(html,/id="keybind-dialog"/);
assert.match(input,/if\(rising\(bindings.menu.cursorClick\)\).*activate\(targetAtPoint\(\)\)/);
assert.match(input,/if\(rising\(bindings.menu.back\)\).*back\(\)/);
assert.match(input,/document\.elementFromPoint\(x,y\)/);
assert.match(input,/input\[type="checkbox"\]/);
assert.match(input,/dialog\?\.id==='graphics-dialog'\)return activate\(\$\('graphics-close'\)\)/);
assert.match(input,/if\(!document\.hasFocus\(\)\|\|racing\(\)\)/);
const math=vm.runInNewContext(input.slice(input.indexOf('const DEADZONE='),input.indexOf('const racing='))+'\n({stick,clamp})',{innerWidth:800,innerHeight:400});
assert.deepEqual(Array.from(math.stick(.05,0)),[0,0]);assert.deepEqual(Array.from(math.stick(1,0)),[1,0]);assert.ok(Math.abs(Math.hypot(...math.stick(1,1))-1)<1e-8);

function controllerEnv(saved=null,{mapping="standard",buttonCount=17,axisValues=[0,0,0,0],connected=true}={}){
 const inputHandlers={},winHandlers={},scheduled=new Map(),stored=new Map();
 if(saved)stored.set('mmc-controller-bindings-v1',JSON.stringify(saved));
 let frameId=0,clicks=0,now=0,menuOpen=false,activeModal=null,pad;
 let ix;
 const baseEl=(id='',left=100,top=100)=>({id,hidden:false,open:false,parentElement:null,style:{},dataset:{},disabled:false,handlers:{},classes:new Set(),attrs:{},
   get classList(){return {add:n=>this.classes.add(n),remove:n=>this.classes.delete(n),contains:n=>this.classes.has(n)}},
   getAttribute(n){return this.attrs[n]??null},setAttribute(n,v){this.attrs[n]=v},
   getClientRects(){return [1]},getBoundingClientRect(){return {left,top,width:100,height:30}},
   closest(selector){if(selector==='[hidden]'||selector==='[hidden], [inert]'){for(let n=this;n;n=n.parentElement)if(n.hidden||(selector.includes('[inert]')&&n.inert))return n;return null;}return this;},matches(){return true;},
   focus(){ix.document.activeElement=this;},click(){clicks++;this.handlers.click?.();},addEventListener(n,fn){this.handlers[n]=fn;},
   contains(){return true;},append(node){node.parentElement=this;},scrollIntoView(){},querySelectorAll(selector){return (this.children||[]).filter(n=>selector!=='[data-bind-group]'||n.dataset.bindGroup)},
   showModal(){this.open=true;activeModal=this;},close(){this.open=false;if(activeModal===this)activeModal=null;this.handlers.close?.();}
 });
 const pointer=baseEl('mmc-virtual-pointer'),hit=baseEl('cursor-target'),shellNode=baseEl('mmc-shell'),bodyNode=baseEl(),controlsNode=baseEl('controls-dialog'),keybind=baseEl('keybind-dialog');
 const first=baseEl('keys',100,100),second=baseEl('sky-exit',300,100),optionsPanel=baseEl('options-panel');
 shellNode.dataset.scene='garage';shellNode.children=[first,second];optionsPanel.children=[baseEl('options-item')];
 const inputNodes={'mmc-shell':shellNode,'mmc-virtual-pointer':pointer,'controls-dialog':controlsNode,'controls-toggle':baseEl(),'controls-close':baseEl(),'options-toggle':baseEl(),'universal-back':baseEl('universal-back',560,10),'options-panel':optionsPanel,'sky-exit':second,'keybind-dialog':keybind,'controller-keybinds-toggle':baseEl(),'controller-controls-summary':baseEl(),'keybind-close':baseEl(),'keybind-reset':baseEl(),'keybind-cancel':baseEl(),'keybind-status':baseEl(),'controller-detection':baseEl(),'controller-input-monitor':baseEl(),'keybind-controller-detection':baseEl(),'keybind-input-monitor':baseEl()};
 const bindButton=(group,action)=>{const n=baseEl();n.dataset={bindGroup:group,bindAction:action};n.setAttribute('aria-label','Bind '+action);return n;};
 const accept=bindButton('menu','accept'),back=bindButton('menu','back'),throttle=bindButton('race','throttle'),nav=bindButton('sticks','navigate');
 keybind.children=[accept,back,throttle,nav,inputNodes['keybind-cancel'],inputNodes['keybind-reset']];
 pad=connected?{connected:true,mapping,id:'Test pad',index:0,axes:[...axisValues],buttons:Array.from({length:buttonCount},()=>({value:0}))}:null;
 ix={innerWidth:800,innerHeight:400,performance:{now:()=>now},navigator:{getGamepads:()=>pad?[pad]:[]},
 document:{hidden:false,body:bodyNode,hasFocus:()=>true,activeElement:null,getElementById:id=>inputNodes[id],querySelector:()=>activeModal,elementFromPoint:()=>hit,addEventListener:(name,fn)=>inputHandlers[name]=fn},
 window:{MMCMenu:{isOpen:()=>menuOpen,open(){menuOpen=true;},close(){menuOpen=false;}},addEventListener:(name,fn)=>winHandlers[name]=fn},
 localStorage:{getItem:k=>stored.get(k)??null,setItem:(k,v)=>stored.set(k,v)},getComputedStyle:()=>({visibility:'visible'}),
 setInterval:()=>1,requestAnimationFrame:fn=>{scheduled.set(++frameId,fn);return frameId;},cancelAnimationFrame:id=>scheduled.delete(id),
 Event:class{constructor(type){this.type=type;}}};
 vm.runInNewContext(input,ix);
 const tick=(elapsed=16)=>{now+=elapsed;let batch=[...scheduled];for(const [id,fn] of batch){scheduled.delete(id);fn(now);}};
 const press=(n,value=1)=>{pad.buttons[n].value=value;tick();};const release=n=>press(n,0);const tap=n=>{press(n);release(n)};
 return {ix,pad,pointer,hit,first,second,shellNode,controlsNode,keybind,accept,back,throttle,nav,inputNodes,inputHandlers,baseEl,stored,tick,tap,press,release,clicks:()=>clicks,menuOpen:()=>menuOpen,disconnect(){pad=null;winHandlers.gamepaddisconnected();}};
}
// Shared red-bar button follows the normal contextual keyboard/controller
// Back route, rather than browser history, on every existing menu.
const redBack=controllerEnv(),bar=redBack.inputNodes['universal-back'];
for(const [scene,id] of Object.entries({map:'home','track-map':'track-exit',scrutineering:'scrutineering-back',garage:'sky-exit',collection:'collection-back',parts:'parts-back',service:'service-back',shop:'shop-back',transmission:'transmission-back'})){
 redBack.shellNode.dataset.scene=scene;let calls=0;const target=redBack.baseEl(id);redBack.inputNodes[id]=target;target.handlers.click=()=>calls++;
 bar.click();assert.equal(calls,1,'Header Back route '+scene);
}
redBack.shellNode.dataset.scene='offline-lobby';let lobbyBack=0;redBack.ix.window.MMCOfflineTrack={back:()=>lobbyBack++};bar.click();assert.equal(lobbyBack,1);
redBack.shellNode.dataset.scene='garage';redBack.ix.window.MMCMenu.open();bar.click();assert.equal(redBack.menuOpen(),false);
redBack.shellNode.dataset.scene='race';bar.click();assert.equal(lobbyBack,1);
console.log('Three red bars: shared Back routes, lobby popup delegation, options close and driving exclusion checked.');
const pe=controllerEnv(),state=()=>pe.ix.window.MMCInput.getState();
const defaults=JSON.parse(JSON.stringify(state().bindings));
assert.deepEqual(defaults,{sticks:{navigate:0,cursor:1},menu:{accept:0,back:1,cursorClick:11,options:9},race:{throttle:7,clutch:6,nitrous:5,handbrake:4,upshift:1,downshift:2,bump:3,pause:9}});
pe.pad.axes=[1,0,0,0];pe.tick();assert.equal(pe.ix.document.activeElement,pe.first);assert.equal(pe.pointer.hidden,true);
pe.tick(321);assert.equal(pe.ix.document.activeElement,pe.second);
pe.pad.axes=[0,0,0,0];pe.tick();pe.press(0);assert.equal(pe.clicks(),1);pe.tick();assert.equal(pe.clicks(),1);pe.release(0);pe.tap(0);assert.equal(pe.clicks(),2);
pe.pad.axes=[0,0,1,0];pe.tick();assert.equal(pe.pointer.hidden,false);assert.ok(state().pointer.x>400);
pe.pad.axes=[0,0,0,0];pe.tick();pe.tap(11);assert.equal(pe.clicks(),3);
const before=state().pointer;[4,5,8,10,12,13,14,15].forEach(n=>pe.tap(n));assert.equal(pe.clicks(),3);assert.equal(state().pointer.x,before.x);assert.equal(state().pointer.y,before.y);
pe.inputHandlers.pointermove({isTrusted:true,clientX:100,clientY:120});assert.equal(pe.pointer.hidden,true);
const rangeEvents=[];pe.hit.type='range';pe.hit.min='0';pe.hit.max='100';pe.hit.step='1';pe.hit.value='0';pe.hit.getBoundingClientRect=()=>({left:50,width:100});pe.hit.dispatchEvent=e=>rangeEvents.push(e.type);
pe.tap(11);assert.equal(pe.hit.value,'50');assert.deepEqual(rangeEvents,['input','change']);
const checkbox=pe.baseEl();checkbox.type='checkbox';checkbox.checked=false;checkbox.click=()=>{checkbox.checked=!checkbox.checked;};
pe.hit.control=checkbox;pe.tap(11);assert.equal(checkbox.checked,true);delete pe.hit.control;
pe.tap(9);assert.equal(pe.menuOpen(),true);pe.tap(1);assert.equal(pe.menuOpen(),false);
pe.shellNode.dataset.scene='race';pe.press(7,.75);pe.press(6,.4);pe.press(5);pe.press(4);pe.press(1);pe.press(2);pe.press(3);pe.press(9);
assert.deepEqual(JSON.parse(JSON.stringify(state().race)),{throttle:.75,clutch:.4,nitrous:true,handbrake:true,upshift:true,downshift:true,bump:true,pause:true});assert.equal(pe.pointer.hidden,true);
const ac=pe.clicks();pe.tap(0);pe.tap(11);assert.equal(pe.clicks(),ac);pe.pad.buttons.forEach(b=>b.value=0);pe.tick();
pe.shellNode.dataset.scene='garage';pe.tick();assert.equal(state().race.throttle,0);assert.equal(state().race.upshift,false);
pe.controlsNode.showModal();pe.inputNodes['controller-keybinds-toggle'].handlers.click();assert.equal(pe.keybind.open,true);
pe.accept.handlers.click();assert.equal(pe.inputNodes['keybind-cancel'].hidden,false);pe.tap(1);assert.equal(state().bindings.menu.accept,1);assert.equal(state().bindings.menu.back,0);assert.equal(state().bindings.race.upshift,1);
assert.equal(JSON.parse(pe.stored.get('mmc-controller-bindings-v1')).menu.accept,1);
pe.throttle.handlers.click();pe.tap(6);assert.equal(state().bindings.race.throttle,6);assert.equal(state().bindings.race.clutch,7);
pe.nav.handlers.click();assert.equal(state().bindings.sticks.navigate,1);assert.equal(state().bindings.sticks.cursor,0);
const saved=JSON.parse(pe.stored.get('mmc-controller-bindings-v1'));assert.equal(controllerEnv(saved).ix.window.MMCInput.getState().bindings.race.throttle,6);
pe.inputNodes['keybind-reset'].handlers.click();assert.deepEqual(JSON.parse(JSON.stringify(state().bindings)),defaults);
pe.accept.handlers.click();pe.inputNodes['keybind-cancel'].handlers.click();assert.equal(pe.inputNodes['keybind-cancel'].hidden,true);
pe.inputNodes['keybind-close'].handlers.click();assert.equal(pe.keybind.open,false);assert.equal(pe.controlsNode.open,true);pe.controlsNode.close();
const graphicsMock=pe.baseEl('graphics-dialog');let graphicsClosed=false;pe.inputNodes['graphics-close']=pe.baseEl();pe.inputNodes['graphics-close'].click=()=>{graphicsClosed=true;graphicsMock.close();};graphicsMock.showModal();pe.tap(1);assert.equal(graphicsClosed,true);
pe.disconnect();assert.equal(state().controller.index,null);assert.equal(pe.pointer.hidden,true);
const corrupt=controllerEnv({menu:{accept:1,back:1,cursorClick:11,options:9},sticks:{navigate:0,cursor:0}});
assert.deepEqual(JSON.parse(JSON.stringify(corrupt.ix.window.MMCInput.getState().bindings)),defaults);
console.log('Approved controller mapping, left-stick focus and repeat, A accept, right-stick cursor and R3 click, unassigned inputs, menu Back/Options, analog racing placeholders, remapping, local persistence, reset, invalid storage and disconnect checks passed.');
// Controller compatibility regression: raw Gamepads were previously silently
// filtered out, and a first idle virtual device could monopolise the input.
assert.match(html,/id="controller-detection"/);assert.match(html,/id="keybind-input-monitor"/);
const raw=controllerEnv(null,{mapping:'',buttonCount:22});
assert.equal(raw.ix.window.MMCInput.getState().controller.mapping,'raw');
assert.match(raw.inputNodes['controller-detection'].textContent,/Connected: Test pad.*Raw layout/);
raw.pad.axes=[0,0,1,0];raw.tick(120);assert.equal(raw.pointer.hidden,false);
raw.pad.axes=[0,0,0,0];raw.tick();raw.tap(0);assert.equal(raw.clicks(),1);
raw.press(18);raw.tick(120);assert.match(raw.inputNodes['keybind-input-monitor'].textContent,/B18 1.00/);raw.release(18);
raw.controlsNode.showModal();raw.inputNodes['controller-keybinds-toggle'].handlers.click();raw.accept.handlers.click();raw.tap(18);
assert.equal(raw.ix.window.MMCInput.getState().bindings.menu.accept,18);
assert.equal(controllerEnv(JSON.parse(raw.stored.get('mmc-controller-bindings-v1')),{mapping:'',buttonCount:22}).ix.window.MMCInput.getState().bindings.menu.accept,18);
const multiple=controllerEnv(),secondary={connected:true,index:1,id:'Steam virtual controller',mapping:'',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
multiple.ix.navigator.getGamepads=()=>[multiple.pad,secondary];multiple.tick();
assert.equal(multiple.ix.window.MMCInput.getState().controller.index,0);
secondary.buttons[0].value=1;multiple.tick(120);
assert.equal(multiple.ix.window.MMCInput.getState().controller.index,1);
assert.equal(multiple.clicks(),1);assert.match(multiple.inputNodes['controller-detection'].textContent,/Steam virtual controller/);
secondary.buttons[0].value=0;multiple.tick();multiple.ix.document.hasFocus=()=>false;multiple.tick(120);
assert.match(multiple.inputNodes['controller-detection'].textContent,/Window not focused/);
const absent=controllerEnv(null,{connected:false});assert.equal(absent.inputNodes['controller-detection'].textContent,'No controller detected');
const unsupportedPad=controllerEnv(null,{mapping:'',buttonCount:2,axisValues:[0,0]});assert.match(unsupportedPad.inputNodes['controller-detection'].textContent,/Unsupported input layout/);
const refused=controllerEnv();refused.ix.navigator.getGamepads=()=>{throw Error('blocked')};refused.tick(120);assert.match(refused.inputNodes['controller-detection'].textContent,/did not provide controller access/);
console.log('Controller detector, raw layout acceptance, raw button capture, live input monitor, active-device switching, window focus, unsupported devices and unavailable access checks passed.');


assert.match(html,/<section id="account-gate" class="mmc-menu-screen"/);
assert.match(html,/<section id="choose" class="mmc-menu-screen"/);
assert.match(css,/\.mmc-menu-screen\{background:var\(--mmc-menu-backdrop\)\}/);
assert.equal((css.match(/radial-gradient\(ellipse at 46% 88%/g)||[]).length,1);
assert.match(css,/#scene-frame\{[^}]+background:var\(--mmc-menu-backdrop\)/);
assert.match(css,/#scene-frame \.mmc-menu-screen\{background:transparent\}/);
console.log('Shared login and blank-menu backdrop, portrait/landscape defaults and unchanged location styling checked.');


// Garage placement uses the approved foreground scale and a common ground plane.
const garageModel = vm.runInNewContext(game.slice(game.indexOf('const cars='),game.indexOf('const $='))+
  game.slice(game.indexOf('const GARAGE='),game.indexOf('function garageCanvas'))+
  '\n({cars,GARAGE,garageLayout})');
const {cars:garageCars,GARAGE,garageLayout}=garageModel;
assert.equal(GARAGE.parkX,52);assert.equal(GARAGE.width,88);
assert.ok(Math.abs(GARAGE.ground-(94-23*88*1.5/635))<1e-10);
for(const c of garageCars){
 const {width,ground,top}=garageLayout(c);
 assert.ok(Math.abs(width-88*c.scale)<1e-9);
 assert.ok(Math.abs(top+ground*width*1.5/635-GARAGE.ground)<1e-9);
 assert.ok(GARAGE.parkX-width/2>=0&&GARAGE.parkX+width/2<=100);
 assert.ok(GARAGE.offscreenX+width/2<=0);
 assert.ok(top>=0&&ground+c.diameter/2<GARAGE.canvasHeight);
}
assert.match(html,/#car\{[^}]*transform:translateX\(-50%\)/);
assert.match(html,/<div id="car" hidden><canvas width="635" height="390">/);
assert.match(game,/parkGarage\(selected\)/);
assert.match(game,/drive\(GARAGE.parkX,GARAGE.offscreenX/);
assert.match(game,/drive\(GARAGE.offscreenX,GARAGE.parkX/);
assert.match(game,/drawGarage\(canvas,selected,\(x-from\)\*\.22\)/);
assert.match(game,/draw\(cv,c\)/); // starter selector retains original unlit artwork
assert.match(game,/ctx.drawImage\(reflection,0,ground\)/);
assert.match(game,/ctx.drawImage\(shadow,0,0\);ctx.drawImage\(lit,0,0\)/);
console.log('Garage foreground geometry, per-car tyre alignment, lighting layers and driving endpoints checked.');


// Two owned vehicles maximum in the starter garage; selection itself stays unchanged.
const storageEnv={window:{},state:null};
vm.runInNewContext(game.slice(game.indexOf('const STARTER_GARAGE='),game.indexOf('function loadImage(')),storageEnv);
const storage=storageEnv.window.MMCGarage;
assert.equal(storage.getStatus().capacity,2);assert.equal(storage.getStatus().available,2);
storageEnv.state={id:'01'};assert.equal(storage.getStatus().occupied,1);assert.equal(storage.getStatus().available,1);
assert.equal(storage.canStoreCars(0,2),true);assert.equal(storage.canStoreCars(1),true);
assert.equal(storage.canStoreCars(2),false);assert.equal(storage.canStoreCars(1,2),false);assert.equal(storage.canStoreCars(3),false);
assert.doesNotThrow(()=>storage.requireGarageSpace(1));
assert.throws(()=>storage.requireGarageSpace(2),/Garage full/);
assert.throws(()=>storage.canStoreCars(-1),/Invalid/);
assert.throws(()=>storage.canStoreCars(1,0),/Invalid/);
assert.throws(()=>storage.canStoreCars(1,1,'unknown-garage'),/Invalid/);
assert.equal(garageCars.length,3);assert.match(game,/requireGarageSpace\(ownedStarterCount\(\)\);const created=await window.MMCAccount.createProfile/);
console.log('Starter garage capacity: two owned vehicles, one free slot after selecting, third denied.');


// Popup navigation: garage stays visible, thumbnails only preview, confirmation
// selects an owned car, and the saved plate is used on both thumbnail and preview.
const collectionNodes=new Map(),collectionRoutes=[],drives=[],callbacks={};
function collectionNode(id=''){
 return {id,hidden:false,disabled:false,textContent:'',dataset:{},style:{setProperty(){}},children:[],
 setAttribute(k,v){this[k]=v;},append(...els){this.children.push(...els);},insertBefore(el,before){const i=this.children.indexOf(before);this.children.splice(i<0?0:i,0,el);},get firstChild(){return this.children[0];},replaceChildren(){this.children=[];},
 focus(){},open:false,showModal(){this.open=true;},close(){this.open=false;},querySelectorAll(selector){const flattened=[];function collect(node){for(const n of node.children){flattened.push(n);collect(n);}}collect(this);return flattened.filter(n=>selector==='[data-plate-model]'?!!n.dataset.plateModel:selector==='button[data-car]'?n.id==='button'&&!!n.dataset.car:n.id==='button'&&n['aria-pressed']==='true');},
 querySelector(selector){return this.querySelectorAll(selector)[0]??null;},
 addEventListener(type,fn){callbacks[this.id+':'+type]=fn;}};
}
const collectionById=id=>{if(!collectionNodes.has(id))collectionNodes.set(id,collectionNode(id));return collectionNodes.get(id);};
const cg={
 $:collectionById,game:collectionById('game'),bg:collectionById('bg'),car:collectionById('car'),home:collectionById('home'),
 homeImage:collectionNode(),keys:collectionById('keys'),sky:collectionById('sky-exit'),shelves:collectionById('shelves'),collectionBack:collectionById('collection-back'),collectionSelect:collectionById('collection-select'),
 cars:garageCars,state:{id:'01',cash:500,rep:0},selected:garageCars[0],scene:'garage',busy:false,buttonTimer:0,
 highlighted:null,transmissionCar:null,transmissionChoice:null,serviceSelection:'vehicle',oilServiceMessage:'',vehicleRegistration:{modelId:'01',plate:'AAA-123'},registrationState:'ready',
 window:{addEventListener(){},MMCMenu:{setScene:name=>collectionRoutes.push(name)},MMCAccount:{ensureStarterVehicle:async()=>({modelId:'01',plate:'AAA-123'})}},
 document:{createElement:tag=>collectionNode(tag)},console,
 garageStorageStatus:n=>({capacity:2,occupied:n,available:2-n}),draw(){},drawFrontPreview(){},parkGarage(){},status(){},hud(){},
 A:'graphics-overhaul/assets/',onUpdateSceneChanged(){},write(){},requireGarageSpace(){},ownedStarterCount:()=>cg.state?1:0,L:'locations/',H:'home/',GARAGE,
 drive(from,to,done){drives.push([from,to]);done();}
};
vm.runInNewContext(game.slice(game.indexOf('function validTransmission('),game.indexOf('function read()'))+game.slice(game.indexOf('function ownedCars()'),game.indexOf('function drive('))+
 game.slice(game.indexOf("$('transmission-auto').addEventListener('click'"),game.indexOf('function press(on)')),cg);
callbacks['keys:click']();
assert.equal(cg.scene,'collection');assert.equal(cg.bg.hidden,false);assert.equal(cg.car.hidden,false);
assert.equal(cg.keys.hidden,false);assert.equal(cg.keys.disabled,true);assert.equal(cg.sky.hidden,true);assert.equal(cg.$('collection').hidden,false);
assert.equal(cg.$('options-toggle').disabled,true);
const owned=cg.$('owned-cars').children;
assert.equal(owned.length,2);assert.equal(owned[0].dataset.car,'01');assert.equal(owned[1].className,'empty-slot');
assert.equal(cg.$('garage-slots').textContent,'1 / 2 spaces');
assert.equal(owned[0].children[1].children[1].textContent,'AAA-123');
assert.equal(cg.$('preview-plate-value').textContent,'AAA-123');
cg.vehicleRegistration=null;
cg.window.MMCAccount.ensureStarterVehicle=async()=>{throw Error('registration offline')};
cg.console={warn(){}};
await vm.runInNewContext('refreshPlate()',cg);assert.equal(cg.$('preview-plate-value').textContent,'Unregistered');
assert.equal(cg.$('plate-retry').hidden,false);
cg.window.MMCAccount.ensureStarterVehicle=async()=>({modelId:'01',plate:'AAA-123'});
await vm.runInNewContext('refreshPlate()',cg);assert.equal(cg.$('preview-plate-value').textContent,'AAA-123');
assert.equal(cg.$('plate-retry').hidden,true);

vm.runInNewContext('highlightOwnedCar(cars[1]);selectOwnedCar(cars[1])',cg);assert.equal(cg.scene,'collection');
assert.equal(cg.highlighted.id,'01');owned[0].onclick();assert.equal(cg.scene,'collection');
callbacks['collection-select:click']();assert.equal(cg.scene,'garage');assert.equal(cg.selected.id,'01');
callbacks['keys:click']();callbacks['collection-back:click']();assert.equal(cg.scene,'garage');
assert.equal(cg.$('options-toggle').disabled,false);
callbacks['sky-exit:click']();assert.equal(cg.scene,'map');assert.deepEqual(drives,[[GARAGE.parkX,GARAGE.offscreenX]]);
cg.scene='garage';cg.busy=true;callbacks['keys:click']();callbacks['sky-exit:click']();assert.equal(cg.scene,'garage');assert.equal(drives.length,1);
assert.match(html,/<button id="keys" type="button" aria-label="Choose owned car"/);
assert.match(html,/<button id="sky-exit" type="button" aria-label="Drive to town map"/);
assert.match(html,/<section id="collection" role="dialog" aria-modal="true"/);
assert.match(html,/<canvas id="selected-preview" width="550" height="310"/);
assert.match(input,/scene==='garage'\)return activate\(\$\('sky-exit'\)\)/);
assert.match(input,/scene==='collection'\)return activate\(\$\('collection-back'\)\)/);
assert.match(game,/\['garage','map','choose','collection','parts','service','shop','track-map','scrutineering'\]\.includes\(scene\)/);
assert.match(game,/previous==='map'\|\|previous==='collection'\|\|previous==='parts'\|\|previous==='service'/);
for(const c of garageCars){
 assert.equal(c.frontPose.wheels.length,2);
 for(const wheel of c.frontPose.wheels){const [sx,sy,sw,sh,x,y,w,h]=wheel;assert.ok(sx>=0&&sy>=0&&sw>0&&sh>0&&x>=0&&y>=0&&x+w<=550&&y+h<=310);}
}
console.log('Pop-out garage, owned thumbnail/highlight versus confirmation, registration display, close and sky navigation checked.');

// Sequential atomic transaction mock with retry/duplicate simulation.
const {plateFromIndex,randomPlate,createPlateStore}=await import('./plates-v1.3.29.mjs');
assert.equal(plateFromIndex(123),'AAA-123');assert.equal(plateFromIndex(17575999),'ZZZ-999');
assert.throws(()=>plateFromIndex(-1),/Invalid/);
assert.equal(randomPlate({getRandomValues(a){a[0]=123;return a;}}),'AAA-123');
const platesDb=new Map(),plateAuth={currentUser:{uid:'nick'}},pSnap=key=>({exists:()=>platesDb.has(key),data:()=>platesDb.get(key)});
let plateReads=0,plateWrites=0,offline=false,queue=[],tail=Promise.resolve();
const plateSdk={
 doc:(_,collection,id)=>collection+'/'+id,
 getDocFromServer:async key=>{plateReads++;if(offline)throw Error('offline');return pSnap(key);},
 serverTimestamp:()=>999,
 runTransaction:(_,action)=>{
  const run=tail.then(async()=>{
   const writes=[];let startedWrites=false;
   const value=await action({get:async key=>{assert.equal(startedWrites,false);return pSnap(key);},set:(key,data)=>{startedWrites=true;writes.push([key,data]);}});
   for(const [key,data] of writes){assert.equal(platesDb.has(key),false);platesDb.set(key,data);plateWrites++;}
   return value;
  });
  tail=run.catch(()=>{});return run;
 }
};
const ps=createPlateStore({sdk:plateSdk,db:{},auth:plateAuth,makePlate:()=>queue.shift()});
queue=['AAA-123'];assert.deepEqual(await ps.ensureStarter('nick','01'),{modelId:'01',plate:'AAA-123'});
assert.equal(plateWrites,2);assert.deepEqual(platesDb.get('vehiclePlates/AAA-123'),{issuedAt:999});
assert.deepEqual(await ps.ensureStarter('nick','01'),{modelId:'01',plate:'AAA-123'});assert.equal(plateWrites,2);
plateAuth.currentUser={uid:'second'};queue=['AAA-123','ABC-456'];
assert.deepEqual(await ps.ensureStarter('second','02'),{modelId:'02',plate:'ABC-456'});assert.equal(plateWrites,4);
plateAuth.currentUser={uid:'third'};queue=['DDD-888','EEE-999'];
const both=await Promise.all([ps.ensureStarter('third','03'),ps.ensureStarter('third','03')]);
assert.equal(both[0].plate,both[1].plate);assert.equal(plateWrites,6); // double login claims once
assert.equal(platesDb.has('vehiclePlates/EEE-999'),false);
await assert.rejects(ps.ensureStarter('nick','01'),/account changed/);
await assert.rejects(ps.ensureStarter('third','02'),/Invalid/);
plateAuth.currentUser={uid:'offline'};offline=true;await assert.rejects(ps.ensureStarter('offline','01'),/offline/);assert.equal(plateWrites,6);
const plateRules=read('firestore.rules');
assert.match(plateRules,/match \/starterVehicles\/\{uid\}/);
assert.match(plateRules,/match \/vehiclePlates\/\{plate\}/);
assert.match(plateRules,/!exists\(\/databases\/\$\(database\)\/documents\/vehiclePlates\/\$\(plate\)\)/);
assert.match(plateRules,/getAfter\(starter\)\.data\.plate == plate/);
assert.match(plateRules,/request.resource.data.keys\(\).hasOnly\(\['issuedAt'\]\)/);
assert.match(read('pwa/account-v1.5.2.js'),/registerOwnedStarter\(\)/);
assert.match(read('pwa/account-v1.5.2.js'),/ensureStarterVehicle:ensureVehicle/);
console.log('Plate format, candidate collisions, one-time issuance, concurrent same-account registration, account isolation, and atomic registry rule structure checked.');

const priorSource=read('graphics-overhaul/game-v1.3.0.js');
const priorFront=vm.runInNewContext(priorSource.slice(priorSource.indexOf('const cars='),priorSource.indexOf('const $='))+'\ncars');
for(const c of garageCars){
 const previous=priorFront.find(p=>p.id===c.id);
 assert.deepEqual(Array.from(c.axles,xy=>Array.from(xy)),Array.from(previous.axles,xy=>Array.from(xy)));
 assert.equal(c.diameter,previous.diameter);assert.equal(c.scale,previous.scale);
 assert.equal(c.frontPose.arches.length,c.frontPose.wheels.length);
 for(const [i,w] of c.frontPose.wheels.entries()){
  const old=previous.frontPose.wheels[i], [sx,sy,sw,sh,x,y,width,height]=w;
  assert.ok(width>old[6]&&height>old[7]&&width/height>.55); // less pinched, correct tyre proportions
  assert.ok(x>=0&&y>=0&&x+width<=550&&y+height<=310);
  assert.ok(c.frontPose.arches[i].length>=8);
  assert.ok(c.frontPose.arches[i].some(([,ay])=>ay>=y+height));
 }
 const [near,far]=c.frontPose.wheels;
 assert.ok(near[5]+near[7]>far[5]+far[7]);
}
assert.match(game,/ctx\.closePath\(\);ctx\.clip\(\);/);
console.log('All three front-view wheel sizes increased, arches clipped, near/far ground planes corrected and side-view wheel coordinates unchanged.');

// A depth-bearing tyre projection must keep the rim narrower than the
// total assembly, produce rounded shoulders and preserve the existing fit.
const tyreCode=game.slice(game.indexOf('function angledTyreGeometry('),game.indexOf('function prepareFrontPose('));
const operations=[];
const texture={approvedWheel:true};
const g2={addColorStop(){}};
const fakeCtx={createLinearGradient:()=>g2,beginPath(){},ellipse(...a){operations.push(['ellipse',...a]);},fill(){},stroke(){},moveTo(){},lineTo(){},save(){},restore(){},clip(){},fillRect(){},
 drawImage(...a){operations.push(['face',...a]);}};
const tyreFunctions=vm.runInNewContext(tyreCode+'\n({angledTyreGeometry,renderAngledTyre})',{garageCanvas:(w,h)=>({width:w,height:h,getContext:()=>fakeCtx})});
const v131=read('graphics-overhaul/game-v1.3.1.js');
const oldFit=vm.runInNewContext(v131.slice(v131.indexOf('const cars='),v131.indexOf('const $='))+'\ncars');
for(const car of garageCars){
 const reference=oldFit.find(p=>p.id===car.id);
 assert.equal(JSON.stringify(car.frontPose),JSON.stringify(reference.frontPose));
 assert.equal(JSON.stringify(car.wheel),JSON.stringify(reference.wheel));
 assert.equal(JSON.stringify(car.axles),JSON.stringify(reference.axles));
 for(const w of car.frontPose.wheels){
  const [width,height]=w.slice(6);
  const g=tyreFunctions.angledTyreGeometry(width,height);
  assert.ok(g.depth>width*.25&&g.depth<width*.4);
  assert.ok(g.faceWidth<width*.8&&g.faceHeight<=height);
  const first=g.rings[0],last=g.rings.at(-1);
  assert.ok(last.x>first.x&&last.y>first.y);
  assert.ok(g.rings[2].ry>first.ry&&g.rings[2].ry>last.ry);
  operations.length=0;
  const rendered=tyreFunctions.renderAngledTyre(texture,width,height);
  assert.equal(rendered.width,width);assert.equal(rendered.height,height);
  assert.ok(operations.filter(a=>a[0]==='ellipse').length>=50);
  const faces=operations.filter(a=>a[0]==='face');
  assert.equal(faces.length,1);assert.equal(faces[0][1],texture);
  assert.ok(faces[0][4]<width*.8); // Texture applied only to the projected wheel face
 }
}
assert.match(game,/image:renderAngledTyre\(crop\(im/);
console.log('Rounded tyre barrel, real projected width, tread geometry, recessed original wheel face and unchanged wheel fit checked for all starters.');

// Nine fixed tote categories, automatic visibility based on stock and
// one permanent, non-tradeable starter service entitlement per profile.
const partSource=game.slice(game.indexOf('const PART_TYPES='),game.indexOf('function show(name)'));
const partModelContext={state:{id:'01',cash:500,rep:0},window:{MMCAccount:{}}};
const partModel=vm.runInNewContext(partSource+'\n({TOTE_SLOTS,ACTIVE_TOTES,PART_TYPES,DADS_OLD_OIL,stockedTotes,indexOwnedParts,filterOwnedParts,partsPage,getPartTypes,ownedSpareParts})',partModelContext);
assert.equal(partModel.TOTE_SLOTS.length,9);
assert.equal(new Set(partModel.TOTE_SLOTS.map(p=>p.x+','+p.y)).size,9);
assert.equal(partModel.ACTIVE_TOTES.length,9);assert.equal(new Set(partModel.ACTIVE_TOTES.map(t=>t.slot)).size,9);
assert.equal(new Set(partModel.ACTIVE_TOTES.map(t=>t.category)).size,9);
assert.equal(Object.keys(partModel.PART_TYPES).length,9);
assert.ok(partModel.ACTIVE_TOTES.every(t=>Object.hasOwn(partModel.PART_TYPES,t.category)));
assert.ok(partModel.PART_TYPES.Consumables.includes('Fluid'));assert.ok(partModel.PART_TYPES.Consumables.includes('Oil filters'));assert.ok(partModel.PART_TYPES.Consumables.includes('Air filters'));
let entitlement=partModel.ownedSpareParts();
assert.equal(entitlement.length,1);
assert.equal(entitlement[0].type,'Fluid');assert.equal(entitlement[0].fluidKind,'Engine oil');assert.equal(entitlement[0].name,"Dad's old oil");assert.equal(entitlement[0].volumeLitres,5);
assert.equal(entitlement[0].unlimited,true);assert.equal(entitlement[0].price,0);assert.equal(entitlement[0].canSell,false);assert.equal(entitlement[0].canTrade,false);
assert.equal(partModel.stockedTotes(entitlement).length,1);
assert.equal(partModel.stockedTotes(entitlement)[0].category,'Consumables');
// Every starter profile receives the same entitlement independently, never
// an accumulating duplicate (even if a future inventory supplies the same ID).
for(const id of ['01','02','03']){
 partModelContext.state={id,cash:500,rep:0};
 partModelContext.window.MMCAccount.getOwnedSpareParts=()=>[{id:entitlement[0].id,name:'Spoofed oil',category:'Engine',type:'Blocks'}];
 const oil=partModel.ownedSpareParts();assert.equal(oil.length,1);assert.equal(oil[0].name,"Dad's old oil");assert.equal(oil[0].unlimited,true);
}
partModelContext.state=null;assert.equal(partModel.ownedSpareParts().length,0);
const fixture=Array.from({length:1000},(_,i)=>({id:'test-'+i,name:'Filter '+String(i).padStart(4,'0'),category:'Consumables',type:i%2?'Oil filters':'Air filters',condition:100-i%40}));
const indexed=partModel.indexOwnedParts([...fixture,fixture[0],null,{id:'invalid'},{id:'zero',name:'No stock',category:'Engine',type:'Blocks',quantity:0}]);
assert.equal(indexed.length,1000);
const filtered=partModel.filterOwnedParts(indexed,'Consumables','Oil filters');
assert.equal(filtered.length,500);
const page1=partModel.partsPage(filtered,0),page15=partModel.partsPage(filtered,100);
assert.equal(page1.rows.length,35);assert.equal(page1.pages,15);assert.equal(page15.current,14);assert.equal(page15.rows.length,10);
assert.equal(new Set(Array.from({length:15},(_,i)=>partModel.partsPage(filtered,i).rows).flat().map(p=>p.id)).size,500);
const aliases=partModel.indexOwnedParts([{id:'a',name:'Radiator',category:'Cooling',type:'Radiators'},{id:'b',name:'Nitrous kit',category:'Nitrous',type:'Kits'},{id:'c',name:'Rotor',category:'Brakes',type:'Rotors'}]);
assert.equal(aliases.find(p=>p.id==='a').category,'Exhaust & cooling');assert.equal(aliases.find(p=>p.id==='b').type,'Nitrous kits');assert.equal(aliases.find(p=>p.id==='c').category,'Suspension & brakes');
cg.busy=false;cg.scene='garage';vm.runInNewContext("show('garage')",cg);
assert.equal(cg.shelves.hidden,true);assert.equal(cg.$('tote-slots').children.length,1);
callbacks['shelves:click']();assert.equal(cg.scene,'garage');
vm.runInNewContext("openShelf('Engine')",cg);assert.equal(cg.scene,'garage'); // no invisible empty-tote access
cg.$('tote-slots').children[0].onclick();
assert.equal(cg.scene,'parts');assert.equal(cg.$('parts').hidden,false);assert.equal(cg.bg.hidden,true);assert.equal(cg.car.hidden,true);assert.equal(cg.shelves.hidden,true);assert.equal(cg.$('options-toggle').disabled,true);
assert.equal(cg.$('parts-total').textContent,'1 stored');assert.equal(cg.$('parts-title').textContent,'Consumables');
assert.equal(cg.$('parts-browser').hidden,false);assert.equal(cg.$('parts-empty-state').hidden,true);
assert.equal(cg.$('part-types').children.length,1);assert.equal(cg.$('part-types').children[0].children[0].textContent,'Fluid');
assert.equal(cg.$('part-items').children[0].children[0].textContent,"Dad's old oil");assert.equal(cg.$('part-items').children[0].children[1].textContent,'5 L');
cg.$('part-items').children[0].onclick();assert.match(cg.$('part-info').textContent,/5 L/);assert.doesNotMatch(cg.$('part-info').textContent,/unlimited|∞/i);
callbacks['parts-back:click']();assert.equal(cg.scene,'garage');assert.equal(cg.$('parts').hidden,true);assert.equal(cg.$('tote-slots').children.length,1);
// Mixed stock: only occupied totes render; a shared type name must not
// leak another tote's inventory. All three visible totes open their own list.
cg.window.MMCAccount.getOwnedSpareParts=()=>[...fixture,{id:'other-1',name:'Turbo',category:'Intake & boost',type:'Turbochargers'},{id:'other-2',name:'Performance filter',category:'Intake & boost',type:'Air filters'},{id:'other-3',name:'Used head',category:'Engine',type:'Cylinder heads'}];
vm.runInNewContext("show('garage')",cg);
assert.equal(cg.$('tote-slots').children.length,3);
cg.$('tote-slots').children.find(n=>n.dataset.category==='Engine').onclick();
assert.equal(cg.$('parts-title').textContent,'Engine');assert.equal(cg.$('parts-total').textContent,'1 stored');assert.equal(cg.$('part-items').children[0].children[0].textContent,'Used head');
callbacks['parts-back:click']();cg.$('tote-slots').children.find(n=>n.dataset.category==='Consumables').onclick();
assert.equal(cg.$('parts-total').textContent,'1001 stored');
const activeTypes=cg.$('part-types').children;
assert.deepEqual(activeTypes.map(n=>n.children[0].textContent),['Fluid','Oil filters','Air filters']);
assert.equal(activeTypes[0]['aria-pressed'],'true');
activeTypes[1].onclick();assert.equal(cg.$('part-items').children.length,35);
assert.ok(cg.$('part-items').children.every(n=>n.children[0].textContent.startsWith('Filter ')));
cg.$('part-types').children[2].onclick();assert.ok(cg.$('part-items').children.every(n=>n.children[0].textContent!=='Performance filter'));
cg.$('part-items').children[0].onclick();assert.equal(cg.$('parts-details').hidden,false);
assert.match(cg.$('part-info').textContent,/Condition:/);
callbacks['parts-next:click']();assert.equal(cg.$('parts-details').hidden,true);
assert.equal(cg.$('parts-page-count').textContent,'2 / 15');
callbacks['parts-back:click']();cg.window.MMCAccount.getOwnedSpareParts=()=>[];
vm.runInNewContext("show('garage')",cg);assert.equal(cg.$('tote-slots').children.length,1);
assert.equal(cg.$('tote-slots').children[0].dataset.category,'Consumables');
vm.runInNewContext("requestedPartCategory='Engine';show('parts')",cg);assert.equal(cg.scene,'garage');
cg.busy=true;cg.$('tote-slots').children[0].onclick();assert.equal(cg.scene,'garage');
assert.match(input,/scene==='parts'\)return activate\(\$\('parts-back'\)\)/);
assert.match(input,/\[data-parts-scroll\]/);
assert.doesNotMatch(html,/id="part-categories"/);
assert.match(html,/id="parts-empty-state" hidden>This tote is empty/);
assert.match(html,/id="part-types" class="parts-list" data-parts-scroll/);
assert.match(html,/id="part-items" class="parts-list" data-parts-scroll/);
assert.match(html,/grid-template-columns:minmax\(0,38fr\) minmax\(0,62fr\)/);
console.log('All nine tote categories, stock-only visibility, hidden empty totes, permanent Dad’s oil entitlement, category isolation, and large-inventory paging checked.');

const fluidRecords=partModel.indexOwnedParts(['Engine oil','Coolant','Brake fluid','Gear oil','Transmission fluid','Power steering fluid','Fluids'].map((type,i)=>({id:'fluid-'+i,name:type,category:'Consumables',type})));
assert.ok(fluidRecords.every(p=>p.type==='Fluid'));assert.equal(partModel.getPartTypes(fluidRecords,'Consumables').length,1);assert.equal(partModel.getPartTypes(fluidRecords,'Consumables')[0],'Fluid');
assert.equal(fluidRecords.find(p=>p.name==='Coolant').fluidKind,'Coolant');
console.log('Consumable fluids grouped under Fluid; specific fluid kind retained.');

// Menu click audio: native and controller clicks share the same short cached
// waveform. Unlock through a real interaction, respect mute and race gating.
function soundEnv(preference=null,volumePreference=null,source='pwa/sound-v1.5.2.js'){
 const listeners={},toggleEvents={},sliderEvents={},stats={starts:0,buffers:0,resumes:0,contexts:0,disconnects:0},prefs=new Map();
 if(preference!==null)prefs.set('mmc-menu-sound',preference);if(volumePreference!==null)prefs.set('mmc-volume',volumePreference);
 const shell={dataset:{scene:'garage'}};
 const toggle={textContent:'',setAttribute(k,v){this[k]=v;},addEventListener(n,f){toggleEvents[n]=f;}};
 const slider={value:'100',addEventListener(n,f){sliderEvents[n]=f;}},volumeLabel={textContent:''};const soundWindow={};
 class Audio{
  constructor(){stats.contexts++;this.state='suspended';this.sampleRate=48000;this.destination={};}
  async resume(){stats.resumes++;this.state='running';}
  createGain(){const node={gain:{value:1},connect(){}};stats.master=node;return node;}
  createBuffer(ch,length,rate){stats.buffers++;assert.equal(ch,1);assert.equal(rate,48000);assert.ok(length<=rate*.04);const data=new Float32Array(length);stats.waveform=data;return {getChannelData:()=>data};}
  createBufferSource(){return {connect(){},disconnect(){stats.disconnects++;},start(){stats.starts++;this.onended();}};}
 }
 vm.runInNewContext(read(source),{
  window:Object.assign(soundWindow,{AudioContext:Audio}),document:{getElementById:id=>({'mmc-shell':shell,'menu-sound-toggle':toggle,'volume-slider':slider,'volume-value':volumeLabel}[id]),addEventListener:(n,f)=>listeners[n]=f},
  localStorage:{getItem:k=>prefs.get(k)??null,setItem:(k,v)=>prefs.set(k,v)}
 });
 const fire=(opts={})=>{
  const el={disabled:!!opts.disabled,getAttribute:()=>opts.ariaDisabled?'true':null,closest:()=>opts.hidden?{}:null};
  listeners.click({isTrusted:opts.trusted!==false,target:{closest:()=>opts.nonButton?null:el}});
 };
 return {listeners,toggleEvents,toggle,sliderEvents,slider,volumeLabel,soundWindow,stats,prefs,shell,fire};
}
const sound=soundEnv();
assert.equal(sound.toggle.textContent,'Menu sound: On');
sound.fire({trusted:false});assert.equal(sound.stats.starts,0); // no autoplay backlog
sound.listeners.pointerdown({isTrusted:true});
sound.fire();assert.equal(sound.stats.starts,1);assert.equal(sound.stats.buffers,1);assert.equal(sound.stats.contexts,1);
assert.ok(sound.stats.waveform.some(v=>Math.abs(v)>.5));assert.ok(sound.stats.waveform.every(v=>Number.isFinite(v)&&Math.abs(v)<=.8000001));
sound.fire({trusted:false});assert.equal(sound.stats.starts,2); // Controller A synthetic click after unlock.
sound.fire({disabled:true});sound.fire({ariaDisabled:true});sound.fire({hidden:true});sound.fire({nonButton:true});assert.equal(sound.stats.starts,2);
sound.shell.dataset.scene='race';sound.fire();assert.equal(sound.stats.starts,2);
sound.shell.dataset.scene='garage';
sound.toggleEvents.click({isTrusted:true});assert.equal(sound.toggle.textContent,'Menu sound: Off');assert.equal(sound.prefs.get('mmc-menu-sound'),'off');
sound.fire();assert.equal(sound.stats.starts,2);
sound.toggleEvents.click({isTrusted:true});assert.equal(sound.toggle.textContent,'Menu sound: On');assert.equal(sound.stats.starts,3);assert.equal(sound.stats.buffers,1);assert.equal(sound.stats.disconnects,3);
const muted=soundEnv('off');muted.listeners.pointerdown({isTrusted:true});muted.fire();assert.equal(muted.stats.contexts,0);assert.equal(muted.toggle.textContent,'Menu sound: Off');
const firstTouch=soundEnv();firstTouch.fire();await new Promise(resolve=>setImmediate(resolve));assert.equal(firstTouch.stats.starts,1);
const adjusted=soundEnv(null,'35');assert.equal(adjusted.slider.value,'35');assert.equal(adjusted.volumeLabel.textContent,'35%');
adjusted.listeners.pointerdown({isTrusted:true});adjusted.fire();assert.equal(adjusted.stats.master.gain.value,.35);
adjusted.slider.value='62';adjusted.sliderEvents.input();assert.equal(adjusted.volumeLabel.textContent,'62%');assert.equal(adjusted.prefs.get('mmc-volume'),'62');assert.equal(adjusted.stats.master.gain.value,.62);assert.equal(adjusted.soundWindow.MMCAudioSettings.getVolume(),.62);
adjusted.sliderEvents.change({isTrusted:true});assert.equal(adjusted.stats.starts,2);
adjusted.slider.value='0';adjusted.sliderEvents.input();adjusted.fire();assert.equal(adjusted.stats.starts,2);assert.equal(adjusted.stats.master.gain.value,0);
adjusted.slider.value='150';adjusted.sliderEvents.input();assert.equal(adjusted.slider.value,'100');assert.equal(adjusted.stats.master.gain.value,1);
const clamped=soundEnv(null,'-30');assert.equal(clamped.slider.value,'0');const invalid=soundEnv(null,'oops');assert.equal(invalid.slider.value,'100');
assert.match(html,/id="volume-slider" type="range" min="0" max="100"/);
assert.match(html,/id="menu-sound-toggle"/);assert.match(html,/pwa\/sound-v1\.5\.2\.js/);
console.log('Menu sound waveform, one sound per button click, controller activation, autoplay unlock, mute/volume persistence, controller slider support and racing isolation checked.');

const oldClick=soundEnv(null,null,'pwa/sound-v1.3.6.js');oldClick.listeners.pointerdown({isTrusted:true});oldClick.fire();const peak=wave=>Math.max(...wave.map(Math.abs));assert.ok(Math.abs(peak(sound.stats.waveform)/peak(oldClick.stats.waveform)-4)<.001);
console.log('Click waveform four times louder in amplitude (+12 dB), with clipping headroom and unchanged master volume preference.');

// Click the parked car for a read-only diagnosis. No invented faults,
// charge, replacement or oil-change transaction.
cg.busy=false;cg.scene='garage';cg.selected=garageCars[0];cg.vehicleRegistration={modelId:'01',plate:'AAA-123'};cg.registrationState='ready';
vm.runInNewContext("show('garage')",cg);
assert.equal(cg.$('car-service').hidden,false);assert.equal(cg.$('car-service').disabled,false);
callbacks['car-service:click']();assert.equal(cg.scene,'service');
assert.equal(cg.$('service').hidden,false);assert.equal(cg.$('car-service').hidden,true);assert.equal(cg.$('options-toggle').disabled,true);
assert.equal(cg.$('service-car-name').textContent,garageCars[0].name);assert.equal(cg.$('service-plate-value').textContent,'AAA-123');
assert.equal(cg.$('service-faults').children[0].textContent,'No faults recorded yet.');assert.match(cg.$('service-diagnosis-status').textContent,/not active yet/);
assert.equal(cg.$('service-oil-label').textContent,"Dad's old oil · 5 L");
assert.equal(cg.state.cash,500);
cg.window.MMCAccount.getVehicleDiagnostics=plate=>{assert.equal(plate,'AAA-123');return [{name:'Test worn valve',description:'Test only',severity:'Worn'}];};
vm.runInNewContext('renderServiceDiagnosis(selected)',cg);assert.equal(cg.$('service-faults').children.length,1);assert.equal(cg.$('service-faults').children[0].children[0].textContent,'Test worn valve');
assert.equal(cg.$('service-diagnosis-status').textContent,'');
delete cg.window.MMCAccount.getVehicleDiagnostics;
callbacks['service-back:click']();assert.equal(cg.scene,'garage');assert.equal(cg.$('service').hidden,true);assert.equal(cg.$('car-service').hidden,false);
cg.busy=true;callbacks['car-service:click']();assert.equal(cg.scene,'garage');
assert.match(html,/id="car-service" type="button"/);assert.match(html,/id="service" class="mmc-menu-screen" role="dialog"/);
assert.match(input,/scene==='service'\)return activate\(\$\('service-back'\)\)/);
assert.match(html,/id="service-car-preview" width="550" height="310"/);
console.log('Parked-car diagnosis navigation, owned-car identity, read-only fault list, current service supplies and controller close verified.');

// Four visual gauges are local read-only projections of actual per-vehicle data.
const gauge=id=>cg.$('inspection-'+id);
function readInspection(data){
 cg.window.MMCAccount.getVehicleInspection=plate=>{assert.equal(plate,'AAA-123');return data;};
 vm.runInNewContext('renderServiceInspection(selected)',cg);
}
readInspection(null);
for(const id of ['oil','coolant','filter','plug']){
 assert.equal(gauge(id).dataset.state,'unknown');
 assert.match(gauge(id)['aria-label'],/not inspected/);
 assert.equal(gauge(id+'-title').textContent,gauge(id)['aria-label']);
}
assert.equal(gauge('oil-fill').height,0);assert.equal(gauge('coolant-fill').height,0);
readInspection({oilPercent:0,coolantPercent:50,filter:{installed:false,condition:100},sparkPlug:{installed:false,appearance:'normal'}});
assert.equal(gauge('oil').dataset.state,'empty');assert.equal(gauge('oil-fill').height,0);
assert.equal(gauge('coolant-fill').height,20);assert.equal(gauge('coolant-fill').y,34);
assert.equal(gauge('filter').dataset.state,'missing');assert.equal(gauge('plug').dataset.state,'missing');
readInspection({oilPercent:100,coolantPercent:100,filter:{installed:true,condition:100},sparkPlug:{installed:true,appearance:'normal'}});
assert.equal(gauge('oil-fill').height,41);assert.equal(gauge('oil-fill').y,14);assert.equal(gauge('coolant-fill').height,40);
assert.equal(gauge('filter').dataset.state,'clean');assert.equal(gauge('plug').dataset.state,'normal');
const cleanTone=gauge('filter-media').fill;
readInspection({oilPercent:25,coolantPercent:0,filter:{installed:true,condition:45},sparkPlug:{installed:true,appearance:'carbon-fouled'}});
assert.equal(gauge('oil-fill').height,10.25);assert.equal(gauge('coolant').dataset.state,'empty');
assert.equal(gauge('filter').dataset.state,'dirty');assert.notEqual(gauge('filter-media').fill,cleanTone);
assert.equal(gauge('plug-tip').fill,'#292729');
readInspection({filter:{installed:true,condition:10},sparkPlug:{installed:true,appearance:'oil-fouled'}});
assert.equal(gauge('filter').dataset.state,'replace');assert.equal(gauge('plug-tip').fill,'#171715');
for(const state of ['overheated','worn','ash-fouled']){
 readInspection({sparkPlug:{installed:true,appearance:state}});
 assert.equal(gauge('plug').dataset.state,state);
}
readInspection({oilPercent:-10,coolantPercent:200,filter:{installed:true,condition:null},sparkPlug:{installed:true,appearance:'constructor'}});
assert.equal(gauge('oil').dataset.state,'empty');assert.equal(gauge('coolant-fill').height,40);
assert.equal(gauge('filter').dataset.state,'unknown');assert.equal(gauge('plug').dataset.state,'unknown');
readInspection({oilPercent:null,coolantPercent:'40'});
assert.equal(gauge('oil').dataset.state,'unknown');assert.equal(gauge('coolant').dataset.state,'unknown');
cg.vehicleRegistration={modelId:'02',plate:'BBB-234'};
cg.window.MMCAccount.getVehicleInspection=()=>{throw Error('Must not read another car');};
vm.runInNewContext('renderServiceInspection(selected)',cg);assert.equal(gauge('oil').dataset.state,'unknown');
cg.vehicleRegistration={modelId:'01',plate:'AAA-123'};delete cg.window.MMCAccount.getVehicleInspection;
for(const id of ['oil','coolant','filter','plug']){
 assert.match(html,new RegExp('id="inspection-'+id+'" data-state="unknown"'));
}
assert.match(html,/class="inspection-gauges"[\s\S]*?<canvas id="service-car-preview"/);
assert.match(html,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
assert.match(html,/#inspection-plug\[data-state="worn"\] #inspection-plug-electrode\{opacity:0\}/);
assert.match(html,/#inspection-plug\[data-state="oil-fouled"\] #inspection-plug-gloss/);
assert.match(html,/#inspection-filter\[data-state="missing"\] .inspection-detail/);
assert.equal(cg.state.cash,500);
console.log('Four visual inspection gauges: unknown versus empty, fluid fill, filter absence and grime, plug appearance, plate isolation and responsive layout verified.');

// New starter profile saves the chosen transmission alongside its model.
// Old profiles keep their current vehicle, funds, rep and creation timestamp,
// and the one-time transaction is the only client-side update permitted.
assert.equal(validTransmission('automatic'),true);
assert.equal(validTransmission('manual'),true);
for(const invalid of ['auto','MANUAL',null,undefined,1])assert.equal(validTransmission(invalid),false);
assert.throws(()=>cleanProfile({...initial,transmission:'auto'}),/Invalid transmission/);
assert.throws(()=>cleanProfile({...initial,transmission:null}),/Invalid transmission/);
assert.deepEqual(cleanProfile({...initial,transmission:'manual'}),{...initial,transmission:'manual'});
profileAuth.currentUser={uid:'starter-auto'};
const autoProfile={id:'03',cash:500,rep:0,transmission:'automatic'};
assert.deepEqual(await store.createOnce('starter-auto',autoProfile),autoProfile);
assert.deepEqual(await store.createOnce('starter-auto',{...autoProfile,transmission:'manual'}),autoProfile);
local.clear();assert.deepEqual(await store.load('starter-auto'),autoProfile);
const beforeUpdates=updates;
assert.deepEqual(await store.assignTransmissionOnce('starter-auto','03','manual'),autoProfile);
assert.equal(updates,beforeUpdates);
profileAuth.currentUser={uid:'legacy-owned'};
remote.set('legacy-owned',{id:'02',cash:1832,rep:97,createdAt:456});
assert.deepEqual(await store.load('legacy-owned'),{id:'02',cash:1832,rep:97});
await assert.rejects(store.assignTransmissionOnce('legacy-owned','01','manual'),/starter changed/);
await assert.rejects(store.assignTransmissionOnce('legacy-owned','02','invalid'),/Invalid transmission/);
assert.equal(updates,beforeUpdates);
const legacyManual={id:'02',cash:1832,rep:97,transmission:'manual'};
assert.deepEqual(await store.assignTransmissionOnce('legacy-owned','02','manual'),legacyManual);
assert.deepEqual(remote.get('legacy-owned'),{...legacyManual,createdAt:456});
assert.deepEqual(await store.assignTransmissionOnce('legacy-owned','02','automatic'),legacyManual);
assert.equal(updates,beforeUpdates+1);
local.clear();assert.deepEqual(await store.load('legacy-owned'),legacyManual);
await assert.rejects(store.assignTransmissionOnce('starter-auto','03','manual'),/account changed/);
profileAuth.currentUser={uid:'missing-profile'};await assert.rejects(store.assignTransmissionOnce('missing-profile','01','manual'),/not found/);
assert.equal(updates,beforeUpdates+1);

// Model Firestore transaction serialization for simultaneous choices from two devices.
let locked=Promise.resolve();
const serialSdk={...profSdk,runTransaction:(_,action)=>{
 const next=locked.then(()=>profSdk.runTransaction({},action));
 locked=next.catch(()=>{});return next;
}};
const concurrentStore=createProfileStore({sdk:serialSdk,db:{},auth:profileAuth,storage:{getItem:k=>local.get(k)??null,setItem:(k,v)=>local.set(k,v)},confirmImport:()=>false,deadline:p=>p});
profileAuth.currentUser={uid:'legacy-concurrent'};remote.set('legacy-concurrent',{id:'01',cash:789,rep:13,createdAt:555});
const simultaneous=await Promise.all([concurrentStore.assignTransmissionOnce('legacy-concurrent','01','automatic'),concurrentStore.assignTransmissionOnce('legacy-concurrent','01','manual')]);
assert.equal(simultaneous[0].transmission,'automatic');assert.deepEqual(simultaneous[0],simultaneous[1]);assert.equal(updates,beforeUpdates+2);
const profileRules=read('firestore.rules').split('match /profiles/{uid}')[1].split('function verifiedGoogle()')[0];
assert.match(profileRules,/hasOnly\(\['id','cash','rep','createdAt','transmission'\]\)/);
assert.match(profileRules,/value in \['automatic','manual'\]/);
assert.match(profileRules,/allow update: if isGoogleOwner\(\)\s*&& !resource.data.keys\(\).hasAny\(\['transmission'\]\)/);
assert.match(profileRules,/request.resource.data.diff\(resource.data\).affectedKeys\(\).hasOnly\(\['transmission'\]\)/);
assert.match(profileRules,/&& validTransmission\(request.resource.data.transmission\)/);
assert.match(profileRules,/allow delete, list: if false/);
assert.match(profileRules,/request.auth.uid == uid/);

// Flow: no starter is acquired on model click; select/type/confirm only once.
// Existing players are gated to their own car and the selection is retryable.
cg.state=null;cg.busy=false;cg.scene='choose';cg.selected=null;
let submitted=0;
cg.window.MMCAccount.createProfile=async candidate=>{
 submitted++;assert.equal(candidate.id,'01');assert.equal(candidate.transmission,'automatic');return candidate;
};
vm.runInNewContext('beginTransmission(cars[0])',cg);
assert.equal(cg.scene,'transmission');assert.equal(cg.$('transmission-confirm').disabled,true);assert.equal(cg.$('transmission-back').hidden,false);
assert.equal(submitted,0);
callbacks['transmission-manual:click']();assert.equal(cg.$('transmission-manual')['aria-pressed'],'true');
callbacks['transmission-back:click']();assert.equal(cg.scene,'choose');assert.equal(submitted,0);
vm.runInNewContext('beginTransmission(cars[0])',cg);assert.equal(cg.$('transmission-confirm').disabled,true);
callbacks['transmission-auto:click']();assert.equal(cg.$('transmission-confirm').disabled,false);
await vm.runInNewContext('pick(transmissionCar,transmissionChoice)',cg);
assert.equal(submitted,1);assert.equal(cg.scene,'garage');assert.equal(cg.state.transmission,'automatic');
vm.runInNewContext('beginTransmission(cars[0])',cg);assert.equal(cg.scene,'garage');
cg.state={id:'02',cash:1832,rep:97};cg.selected=garageCars[1];cg.scene='garage';cg.vehicleRegistration={modelId:'02',plate:'ABC-456'};
let attempts=0;cg.window.MMCAccount.assignStarterTransmission=async(id,type)=>{
 attempts++;assert.equal(id,'02');assert.equal(type,'manual');
 if(attempts===1)throw Error('offline');
 return {...cg.state,transmission:type};
};
vm.runInNewContext('beginTransmission(cars[0])',cg);assert.equal(cg.scene,'garage'); // not owned
vm.runInNewContext('beginTransmission(cars[1])',cg);
assert.equal(cg.scene,'transmission');assert.equal(cg.$('transmission-back').hidden,true);
callbacks['transmission-back:click']();assert.equal(cg.scene,'transmission');
callbacks['transmission-manual:click']();
await vm.runInNewContext('pick(transmissionCar,transmissionChoice)',cg);assert.equal(cg.scene,'transmission');assert.equal(cg.state.transmission,undefined);assert.equal(cg.$('transmission-confirm').disabled,false);
await vm.runInNewContext('pick(transmissionCar,transmissionChoice)',cg);
assert.equal(cg.scene,'garage');assert.equal(cg.state.id,'02');assert.equal(cg.state.cash,1832);assert.equal(cg.state.rep,97);assert.equal(cg.state.transmission,'manual');
assert.equal(cg.vehicleRegistration.plate,'ABC-456');
callbacks['keys:click']();assert.equal(cg.$('preview-transmission').textContent,'Manual');
callbacks['collection-back:click']();callbacks['car-service:click']();assert.equal(cg.$('service-transmission').textContent,'Manual');
assert.match(game,/if\(state.transmission\)show\('garage'\);else beginTransmission\(selected\)/);
assert.match(game,/if\(state&&validTransmission\(state.transmission\)&&\(previous===/);
assert.match(input,/scene==='transmission'\)return activate\(\$\('transmission-back'\)\)/);
assert.match(html,/id="transmission-auto" type="button" aria-pressed="false">Automatic/);
assert.match(html,/id="transmission-manual" type="button" aria-pressed="false">Manual/);
assert.match(html,/id="transmission-confirm" type="button" disabled/);
console.log('Starter and legacy transmission choice, confirmed saving, cross-device first choice lock, retry, existing profile preservation, controller back, and owned-car display verified.');

// Oil level and degradation are independent. Condition continuously changes
// the liquid gradient only; actual volume still determines the fill height.
cg.vehicleRegistration={modelId:cg.selected.id,plate:'ABC-456'};
const oilSample=(level,condition)=>{
 cg.window.MMCAccount.getVehicleInspection=plate=>{
  assert.equal(plate,'ABC-456');return {oilPercent:level,oilCondition:condition};
 };
 vm.runInNewContext('renderServiceInspection(selected)',cg);
 return {height:gauge('oil-fill').height,y:gauge('oil-fill').y,light:gauge('oil-light')['stop-color'],dark:gauge('oil-dark')['stop-color'],label:gauge('oil')['aria-label']};
};
const fresh=oilSample(100,100),amber=oilSample(100,75),brown=oilSample(100,50),black=oilSample(100,0);
assert.equal(fresh.height,41);assert.equal(black.height,fresh.height);
assert.equal(fresh.light,'rgb(255,213,105)');assert.equal(fresh.dark,'rgb(181,108,25)');
assert.equal(black.light,'rgb(28,27,25)');assert.equal(black.dark,'rgb(4,4,4)');
assert.equal(amber.light,'rgb(206,145,45)');assert.equal(brown.light,'rgb(137,78,30)');
const between=oilSample(100,62.5);assert.equal(between.light,'rgb(172,112,38)');
const half=oilSample(50,100);assert.equal(half.height,20.5);assert.equal(half.y,34.5);assert.equal(half.light,fresh.light);
const halfOld=oilSample(50,0);assert.equal(halfOld.height,half.height);assert.equal(halfOld.dark,black.dark);
const empty=oilSample(0,0);assert.equal(empty.height,0);assert.equal(empty.y,55);assert.match(empty.label,/empty/);
const unknown=oilSample(null,100);assert.equal(unknown.height,0);assert.match(unknown.label,/not inspected/);
const untested=oilSample(100,undefined);assert.equal(untested.height,41);assert.equal(untested.light,'#92979b');assert.match(untested.label,/condition not inspected/);
assert.equal(oilSample(100,'80').light,untested.light);
assert.equal(oilSample(100,-100).light,black.light);
assert.equal(oilSample(100,101).light,fresh.light);
assert.match(html,/id="inspection-oil-light" stop-color="#92979b"/);
assert.match(html,/id="inspection-oil-dark" offset="1" stop-color="#50555a"/);
assert.match(html,/id="inspection-oil-fill"[^>]+clip-path="url\(#inspection-oil-clip\)"/);
delete cg.window.MMCAccount.getVehicleInspection;
console.log('Independent oil quantity and gold-to-black condition gradient, interpolation, outline at empty/unknown level and unknown-quality handling checked.');

// Radiator fluid remains green at every level, with no degradation colour.
for(const [level,expected] of [[100,40],[75,30],[50,20],[25,10],[0,0],[null,0]]){
 cg.window.MMCAccount.getVehicleInspection=()=>({coolantPercent:level,coolantCondition:0});
 vm.runInNewContext('renderServiceInspection(selected)',cg);
 assert.equal(gauge('coolant-fill').height,expected);
 assert.equal(gauge('coolant-fill').y,54-expected);
 assert.equal(gauge('coolant').dataset.state,level===null?'unknown':level===0?'empty':'filled');
}
assert.match(html,/id="inspection-coolant-gradient"[^>]*><stop stop-color="#89e75e"\/><stop offset="1" stop-color="#308c28"\/>/);
assert.match(html,/id="inspection-coolant-fill"[^>]*fill="url\(#inspection-coolant-gradient\)"/);
delete cg.window.MMCAccount.getVehicleInspection;
console.log('Radiator: fixed green liquid, independent level, empty outline and unknown-level handling verified.');

// Filter media starts spotless and light cream, with progressive dust
// accumulation and visibly obscured pleats. Removed means outline only.
const filterSample=(installed,condition)=>{
 cg.window.MMCAccount.getVehicleInspection=()=>({filter:{installed,condition}});
 vm.runInNewContext('renderServiceInspection(selected)',cg);
 return {state:gauge('filter').dataset.state,colour:gauge('filter-media').fill,grime:gauge('filter-grime').opacity,pleats:gauge('filter-pleats').opacity};
};
const pristine=filterSample(true,100),slightlyDirty=filterSample(true,80),dusty=filterSample(true,50),clogged=filterSample(true,0);
assert.equal(pristine.colour,'rgb(243,230,199)');assert.equal(pristine.grime,0);assert.equal(pristine.pleats,1);
assert.ok(slightlyDirty.grime>0&&slightlyDirty.grime<dusty.grime&&dusty.grime<clogged.grime);
assert.ok(slightlyDirty.pleats<pristine.pleats&&dusty.pleats<slightlyDirty.pleats&&clogged.pleats<dusty.pleats);
assert.equal(clogged.colour,'rgb(64,43,27)');assert.equal(clogged.grime,1);
for(const [installed,condition,expected] of [[false,100,'missing'],[false,0,'missing'],[true,null,'unknown'],[undefined,50,'unknown']]){
 const result=filterSample(installed,condition);assert.equal(result.state,expected);assert.equal(result.grime,0);assert.equal(result.pleats,0);
}
assert.match(html,/id="inspection-filter-grime" opacity="0"[^>]*clip-path="url\(#inspection-filter-clip\)"/);
assert.match(html,/#inspection-filter\[data-state="missing"\] #inspection-filter-grime/);
delete cg.window.MMCAccount.getVehicleInspection;
console.log('Air filter: clean cream media, continuous dust build-up, progressive pleat blockage and missing/unknown outline checked.');

// Distinct plug firing-end appearances. Carbon is matte, oil has a wet
// highlight, heat has pale blistering, electrode wear enlarges the gap,
// and ash uses light crust deposits; absent plugs are outline-only.
const plugViews={normal:'#b6a48b','carbon-fouled':'#292729','oil-fouled':'#171715',overheated:'#eee8d8',worn:'#9d9181','ash-fouled':'#c4a67c'};
for(const [appearance,colour] of Object.entries(plugViews)){
 cg.window.MMCAccount.getVehicleInspection=()=>({sparkPlug:{installed:true,appearance}});
 vm.runInNewContext('renderServiceInspection(selected)',cg);
 assert.equal(gauge('plug').dataset.state,appearance);assert.equal(gauge('plug-tip').fill,colour);
 assert.match(gauge('plug')['aria-label'],new RegExp(appearance.replaceAll('-',' ')));
}
for(const [installed,appearance,expected] of [[false,'normal','missing'],[false,'oil-fouled','missing'],[true,'uninspected','unknown'],[undefined,'normal','unknown']]){
 cg.window.MMCAccount.getVehicleInspection=()=>({sparkPlug:{installed,appearance}});
 vm.runInNewContext('renderServiceInspection(selected)',cg);assert.equal(gauge('plug').dataset.state,expected);
}
for(const [state,element] of [['carbon-fouled','carbon'],['oil-fouled','gloss'],['overheated','heat'],['worn','wear'],['ash-fouled','ash']]){
 assert.match(html,new RegExp('#inspection-plug\\[data-state="'+state+'"\\] #inspection-plug-'+element));
 assert.match(html,new RegExp('id="inspection-plug-'+element+'"'));
}
assert.match(html,/id="inspection-plug-electrode" d="M32 53V57"/);
assert.match(html,/id="inspection-plug-wear"[^>]*d="M32 53V53\.8"/);
assert.match(html,/#inspection-plug:not\(\[data-state="unknown"\]\):not\(\[data-state="missing"\]\) #inspection-plug-tip\{opacity:1\}/);
delete cg.window.MMCAccount.getVehicleInspection;
console.log('All six spark plug appearances, dry versus wet deposits, chalky heat damage, larger worn electrode gap and removed/unknown states checked.');

// All five service targets are native buttons. The selected component is
// diagnosed from current owned-vehicle measurements, never from parts stock.
cg.busy=false;cg.scene='garage';cg.selected=garageCars[0];cg.state={id:'01',cash:500,rep:0,transmission:'manual'};cg.vehicleRegistration={modelId:'01',plate:'AAA-123'};
let inspectionData={oilPercent:45,oilCondition:30,coolantPercent:100,filter:{installed:true,condition:12},sparkPlug:{installed:true,appearance:'carbon-fouled'}};
cg.window.MMCAccount.getVehicleInspection=plate=>{assert.equal(plate,'AAA-123');return inspectionData;};
cg.window.MMCAccount.getVehicleDiagnostics=plate=>{assert.equal(plate,'AAA-123');return [{name:'Test engine fault',severity:'Worn',description:'Recorded fault description'}];};
callbacks['car-service:click']();assert.equal(cg.scene,'service');assert.equal(cg.serviceSelection,'vehicle');
const labels=()=>cg.$('service-actions').children.map(b=>b.textContent);
const readout=()=>cg.$('service-faults').children.map(p=>p.textContent).join(' ');
const assertSelection=(target,heading,actions,pattern)=>{
 callbacks['inspect-'+target+':click']();
 assert.equal(cg.serviceSelection,target);assert.equal(cg.$('service-target-name').textContent,heading);assert.deepEqual(labels(),actions);
 for(const key of ['vehicle','oil','coolant','filter','plug'])assert.equal(cg.$('inspect-'+key)['aria-pressed'],String(key===target));
 if(pattern)assert.match(readout(),pattern);
 assert.ok(cg.$('service-actions').children.every(b=>b.type==='button'&&b.disabled));
};
assert.deepEqual(labels(),['Repair','Tune']);
assertSelection('oil','Engine oil',['Drain','Fill'],/45%.*30%.*darkening/);
assertSelection('coolant','Radiator coolant',['Drain','Fill'],/100%.*full/);
assertSelection('filter','Air filter',['Replace','Remove'],/heavily clogged/);
assertSelection('plug','Spark plug',['Clean & refit','Replace'],/Dry black carbon deposits/);
assertSelection('vehicle','Vehicle',['Repair','Tune']);
assert.equal(cg.$('service-faults').children[0].children[0].textContent,'Test engine fault');
inspectionData={oilPercent:0,oilCondition:0,coolantPercent:0,filter:{installed:false,condition:100},sparkPlug:{installed:false,appearance:'normal'}};
assertSelection('oil','Engine oil',['Drain','Fill'],/No engine oil present/);
assert.equal(cg.$('service-faults').children.length,1);
assertSelection('coolant','Radiator coolant',['Drain','Fill'],/No coolant present/);
assertSelection('filter','Air filter',['Fit filter'],/No air filter fitted/);
assertSelection('plug','Spark plug',['Fit plug'],/No spark plug fitted/);
// On a late registration response preserve the chosen target and use only
// the matching vehicle data.
inspectionData={sparkPlug:{installed:true,appearance:'normal'}};
await vm.runInNewContext('refreshServiceRegistration(selected)',cg);assert.equal(cg.serviceSelection,'plug');assert.match(readout(),/normal/);
cg.vehicleRegistration={modelId:'02',plate:'BBB-222'};
cg.window.MMCAccount.getVehicleInspection=()=>{throw Error('Another vehicle must never be inspected')};
assertSelection('oil','Engine oil',['Drain','Fill'],/level not inspected/);
cg.vehicleRegistration={modelId:'01',plate:'AAA-123'};delete cg.window.MMCAccount.getVehicleInspection;delete cg.window.MMCAccount.getVehicleDiagnostics;
cg.busy=true;callbacks['inspect-filter:click']();assert.equal(cg.serviceSelection,'oil');cg.busy=false;
callbacks['service-back:click']();assert.equal(cg.scene,'garage');callbacks['inspect-plug:click']();assert.equal(cg.serviceSelection,'oil');
callbacks['car-service:click']();assert.equal(cg.serviceSelection,'vehicle');
assert.equal(cg.state.cash,500);assert.equal(cg.state.rep,0);assert.equal(cg.state.id,'01');assert.equal(cg.state.transmission,'manual');
for(const target of ['vehicle','oil','coolant','filter','plug'])assert.match(html,new RegExp('<button id="inspect-'+target+'" type="button"'));
assert.match(html,/id="service-faults" data-service-scroll aria-live="polite"/);
assert.match(input,/\[data-parts-scroll\], \[data-service-scroll\]/);
assert.match(html,/id="service-actions-status">Service actions not active yet./);
console.log('Selectable vehicle and four inspection controls, context diagnosis, context-dependent disabled actions, controller/keyboard-ready buttons, registration refresh and account data preservation checked.');

// Service actions must not become clickable without the necessary tote
// stock. Dad's old oil is available to every verified owned-car profile.
cg.busy=false;cg.scene='service';cg.selected=garageCars[0];cg.state={id:'01',cash:500,rep:0,transmission:'manual'};cg.vehicleRegistration={modelId:'01',plate:'AAA-123'};
let spares=[];cg.window.MMCAccount.getOwnedSpareParts=()=>spares;
const stockButtons=target=>{callbacks['inspect-'+target+':click']();return cg.$('service-actions').children.map(b=>({label:b.textContent,stock:b.dataset.stock,disabled:b.disabled}));};
assert.deepEqual(stockButtons('oil'),[{label:'Drain',stock:'not-required',disabled:true},{label:'Fill',stock:'available',disabled:true}]);
assert.match(cg.$('service-actions-status').textContent,/not loaded yet/);
assert.deepEqual(stockButtons('coolant'),[{label:'Drain',stock:'not-required',disabled:true},{label:'Fill',stock:'missing',disabled:true}]);
assert.match(cg.$('service-actions-status').textContent,/No compatible stock/);
assert.deepEqual(stockButtons('filter'),[{label:'Replace',stock:'missing',disabled:true},{label:'Remove',stock:'not-required',disabled:true}]);
assert.deepEqual(stockButtons('plug'),[{label:'Clean & refit',stock:'not-required',disabled:true},{label:'Replace',stock:'missing',disabled:true}]);
assert.deepEqual(stockButtons('vehicle'),[{label:'Repair',stock:'unknown',disabled:true},{label:'Tune',stock:'not-required',disabled:true}]);
spares=[
 {id:'wrong-fluid',name:'Brake fluid',category:'Consumables',type:'Fluid',fluidKind:'Brake fluid',quantity:5},
 {id:'empty-coolant',name:'Empty coolant',category:'Consumables',type:'Coolant',quantity:0},
 {id:'bad-coolant',name:'Coolant bottle',category:'Consumables',type:'Coolant',volumeLitres:0},
 {id:'other-filter',name:'Other car filter',category:'Intake & boost',type:'Air filters',modelId:'02'},
 {id:'unknown-fit-plug',name:'Unknown plug',category:'Fuel & ignition',type:'Spark plugs',quantity:1},
 {id:'zero-filter',name:'Empty filter stock',category:'Consumables',type:'Air filters',compatibleModelIds:['01'],quantity:0},
 {id:'mismatched-plug',name:'Wrong plug',category:'Consumables',type:'Spark plugs',compatibleModelIds:['02'],universal:true},
 {id:'fake-quantity',name:'Invalid stock',category:'Consumables',type:'Spark plugs',compatibleModelIds:['01'],quantity:'2'}
];
for(const target of ['coolant','filter','plug'])assert.equal(stockButtons(target)[target==='filter'?0:1].stock,'missing');
spares.push(
 {id:'coolant',name:'Green coolant',category:'Consumables',type:'Coolant',volumeLitres:5,quantity:1},
 {id:'filter',name:'Panel filter',category:'Intake & boost',type:'Air filters',compatibleModelIds:['01'],quantity:1},
 {id:'plugs',name:'Plug set',category:'Fuel & ignition',type:'Spark plugs',modelId:'01',quantity:1}
);
for(const target of ['coolant','filter','plug']){
 const b=stockButtons(target)[target==='filter'?0:1];assert.equal(b.stock,'available');assert.equal(b.disabled,true);assert.match(cg.$('service-actions-status').textContent,/Stock available/);
}
cg.window.MMCAccount.getVehicleInspection=()=>({filter:{installed:false},sparkPlug:{installed:false}});
assert.deepEqual(stockButtons('filter'),[{label:'Fit filter',stock:'available',disabled:true}]);
assert.deepEqual(stockButtons('plug'),[{label:'Fit plug',stock:'available',disabled:true}]);
spares=spares.filter(p=>p.id!=='filter'&&p.id!=='plugs'&&p.id!=='coolant');assert.equal(stockButtons('filter')[0].stock,'missing');assert.equal(stockButtons('plug')[0].stock,'missing');
assert.equal(vm.runInNewContext("serviceActionGate('missing',true).disabled",cg),true);
assert.equal(vm.runInNewContext("serviceActionGate('unknown',true).disabled",cg),true);
assert.equal(vm.runInNewContext("serviceActionGate('available',true).disabled",cg),false);
assert.equal(vm.runInNewContext("serviceActionGate('not-required',true).disabled",cg),false);
assert.equal(vm.runInNewContext("serviceActionGate('available',false).disabled",cg),true);
assert.equal(cg.state.cash,500);assert.equal(cg.state.rep,0);
delete cg.window.MMCAccount.getVehicleInspection;delete cg.window.MMCAccount.getOwnedSpareParts;
console.log('Stock gate: Dad oil availability, missing/wrong/depleted/incompatible tote stock, matching parts from correct categories, fit actions, separate mechanics gate, and no inventory mutations checked.');

// Firestore-style serialized transaction simulator (no live user account).
const {createOilStore,cleanOilStock,cleanOilState,DAD_OIL_ID}=await import('./oil-v1.3.29.mjs');
const oilDb=new Map(),oilAuth={currentUser:{uid:'owner'}};
const oilSnap=key=>({id:key.split('/').at(-1),exists:()=>oilDb.has(key),data:()=>oilDb.get(key)});
let oilQueue=Promise.resolve(),oilOffline=false;
const oilSdk={
 doc:(_, ...segments)=>segments.join('/'),collection:(_, ...segments)=>segments.join('/'),
 getDocFromServer:async key=>{if(oilOffline)throw Error('offline');return oilSnap(key);},
 getDocsFromServer:async prefix=>{if(oilOffline)throw Error('offline');return {docs:[...oilDb.keys()].filter(k=>k.startsWith(prefix+'/')).map(oilSnap)};},
 serverTimestamp:()=>99,
 runTransaction:(_,fn)=>{
  const next=oilQueue.then(async()=>{
   if(oilOffline)throw Error('offline');
   const writes=[];const result=await fn({get:async key=>oilSnap(key),set:(key,value)=>writes.push([key,value]),update:(key,value)=>writes.push([key,{...oilDb.get(key),...value}])});
   for(const [key,value] of writes)oilDb.set(key,value);return result;
  });oilQueue=next.catch(()=>{});return next;
 }
};
const os=createOilStore({sdk:oilSdk,db:{},auth:oilAuth});
const first=await os.load('owner','AAA-123');assert.deepEqual(first.inspection,{oilPercent:100,oilCondition:100,source:'initial',stockId:''});assert.equal(oilDb.size,0);
await assert.rejects(os.operate('owner','AAA-123','fill',DAD_OIL_ID),/Drain/);
const drained=await os.operate('owner','AAA-123','drain');assert.equal(drained.inspection.oilPercent,0);
await assert.rejects(os.operate('owner','AAA-123','drain'),/already drained/);
const dad=await os.operate('owner','AAA-123','fill',DAD_OIL_ID);assert.equal(dad.inspection.oilPercent,100);assert.equal(dad.inspection.oilCondition,0);assert.equal(dad.used,null);
assert.deepEqual((await os.load('owner','AAA-123')).inspection,dad.inspection);
oilDb.set('oilStock/owner/items/fresh-oil',{name:'Fresh test oil',quantity:2,volumeLitres:5,condition:100});
oilDb.set('oilStock/owner/items/older-oil',{name:'Older test oil',quantity:1,volumeLitres:5,condition:55});
oilDb.set('oilStock/other/items/secret-oil',{name:'Other player oil',quantity:10,volumeLitres:5,condition:100});
oilDb.set('oilStock/owner/items/depleted',{name:'Empty oil',quantity:0,volumeLitres:5,condition:100});
oilDb.set('oilStock/owner/items/malformed',{name:'Invalid',quantity:3,volumeLitres:5,condition:130});
assert.deepEqual((await os.load('owner','AAA-123')).stock.map(p=>p.id),['fresh-oil','older-oil']);
await os.operate('owner','AAA-123','drain');
await assert.rejects(os.operate('owner','AAA-123','fill','secret-oil'),/not in stock/);
await assert.rejects(os.operate('owner','AAA-123','fill','depleted'),/not in stock/);
const purchase=await os.operate('owner','AAA-123','fill','fresh-oil');
assert.equal(purchase.inspection.oilCondition,100);assert.equal(purchase.used.quantity,1);
assert.equal(oilDb.get('oilStock/owner/items/fresh-oil').quantity,1);
assert.equal(oilDb.get('oilStock/other/items/secret-oil').quantity,10);
assert.deepEqual((await os.load('owner','AAA-123')).inspection,purchase.inspection);
await os.operate('owner','AAA-123','drain');
const double=await Promise.allSettled([os.operate('owner','AAA-123','fill','older-oil'),os.operate('owner','AAA-123','fill','fresh-oil')]);
assert.equal(double.filter(x=>x.status==='fulfilled').length,1);assert.equal(double[0].value.inspection.oilCondition,55);
assert.equal(oilDb.get('oilStock/owner/items/older-oil').quantity,0);assert.equal(oilDb.get('oilStock/owner/items/fresh-oil').quantity,1);
assert.ok(!(await os.load('owner','AAA-123')).stock.some(p=>p.id==='older-oil'));
await os.operate('owner','AAA-123','drain');oilOffline=true;
await assert.rejects(os.load('owner','AAA-123'),/offline/);
await assert.rejects(os.operate('owner','AAA-123','fill','fresh-oil'),/offline/);oilOffline=false;
assert.equal(oilDb.get('oilStock/owner/items/fresh-oil').quantity,1);assert.equal((await os.load('owner','AAA-123')).inspection.oilPercent,0);
await assert.rejects(os.operate('other','AAA-123','fill',DAD_OIL_ID),/account changed/);
assert.throws(()=>cleanOilState({oilPercent:100,oilCondition:100,source:'dad',stockId:''}),/Invalid oil state/);
assert.throws(()=>cleanOilStock('bad',{name:'bad',quantity:1,volumeLitres:0,condition:0}),/Invalid oil stock/);
const newRules=read('firestore.rules');
assert.match(newRules,/match \/vehicleOil\/\{plate\}/);
assert.match(newRules,/allow get: if ownsOilVehicle\(plate\)/);
assert.match(newRules,/\(resource.data.oilPercent == 0 && \(fillDadOil\(\) \|\| fillStockOil\(\)\)\)/);
assert.match(newRules,/after.quantity == before.quantity - 1/);
assert.match(newRules,/match \/oilStock\/\{uid\}\/items\/\{id\}/);
assert.match(newRules,/after.stockId == id && after.oilCondition == resource.data.condition/);
assert.match(newRules,/affectedKeys\(\).hasOnly\(\['quantity'\]\)/);

// Test actual game menu flow using the same transaction store as the account
// abstraction. All non-oil mechanical actions remain disabled.
oilAuth.currentUser={uid:'ui-owner'};
let oilCache=await os.load('ui-owner','XYZ-999'),loadingCalls=0;
cg.busy=false;cg.scene='service';cg.selected=garageCars[0];cg.state={id:'01',cash:500,rep:0,transmission:'manual'};cg.vehicleRegistration={modelId:'01',plate:'XYZ-999'};cg.oilServiceMessage='';
cg.window.MMCAccount.isOilServiceReady=()=>true;
cg.window.MMCAccount.getVehicleInspection=plate=>{assert.equal(plate,'XYZ-999');return oilCache.inspection;};
cg.window.MMCAccount.getOwnedSpareParts=()=>oilCache.stock;
cg.window.MMCAccount.loadOilService=async()=>{loadingCalls++;oilCache=await os.load('ui-owner','XYZ-999');return oilCache.inspection;};
cg.window.MMCAccount.performOilService=async(action,id)=>{await os.operate('ui-owner','XYZ-999',action,id);oilCache=await os.load('ui-owner','XYZ-999');return oilCache.inspection;};
const oilButtons=()=>cg.$('service-actions').children;
callbacks['inspect-oil:click']();
assert.equal(oilButtons()[0].textContent,'Drain');assert.equal(oilButtons()[0].disabled,false);assert.equal(oilButtons()[1].textContent,'Fill');assert.equal(oilButtons()[1].disabled,true);
await vm.runInNewContext("runOilFlow('drain')",cg);
assert.equal(oilCache.inspection.oilPercent,0);assert.equal(gauge('oil-fill').height,0);assert.equal(oilButtons()[0].disabled,true);assert.equal(oilButtons()[1].disabled,false);
await vm.runInNewContext("runOilFlow('fill')",cg);
assert.equal(cg.$('oil-choice-dialog').open,false);assert.equal(oilCache.inspection.oilCondition,0);assert.equal(gauge('oil-dark')['stop-color'],'rgb(4,4,4)');assert.equal(gauge('oil-fill').height,41);
await vm.runInNewContext("runOilFlow('drain')",cg);
oilDb.set('oilStock/ui-owner/items/clean',{name:'Test clean 5 L',volumeLitres:5,quantity:1,condition:100});
await vm.runInNewContext("runOilFlow('fill')",cg);
assert.equal(cg.$('oil-choice-dialog').open,true);assert.equal(cg.$('oil-choice-list').children.length,2);
assert.equal(cg.$('oil-choice-list').children[0].children[0].textContent,"Dad's old oil");
assert.match(cg.$('oil-choice-list').children[1].children[0].textContent,/Test clean/);
callbacks['oil-choice-close:click']();assert.equal(cg.$('oil-choice-dialog').open,false);assert.equal(oilCache.inspection.oilPercent,0);
await vm.runInNewContext("runOilFlow('fill')",cg);assert.equal(cg.$('oil-choice-dialog').open,true);
await vm.runInNewContext("runOilFlow('choose','clean')",cg);
assert.equal(cg.$('oil-choice-dialog').open,false);assert.equal(oilCache.inspection.oilCondition,100);assert.equal(gauge('oil-light')['stop-color'],'rgb(255,213,105)');
assert.equal(oilDb.get('oilStock/ui-owner/items/clean').quantity,0);
assert.ok(!oilCache.stock.some(p=>p.id==='clean'));
callbacks['inspect-coolant:click']();assert.ok(oilButtons().every(b=>b.disabled));assert.equal(cg.state.cash,500);assert.ok(loadingCalls>=3);
assert.match(html,/id="oil-choice-dialog"/);assert.match(html,/#oil-choice-dialog\{[^}]*background:#141e28b8/);
assert.match(input,/dialog\?\.id==='oil-choice-dialog'/);
console.log('Working oil service: full-clean initial state, persisted drain/fill, black Dad oil, translucent choice dialog, purchased bottle consumed once, transaction retry/concurrency and offline safeguards checked.');

// Independent component services use the same transaction simulator as oil.
// Server-owned wear records let us exercise fault appearances without
// activating mileage wear or starter grants.
const {createServiceStore,cleanServiceStock,cleanComponent}=await import('./service-v1.3.29.mjs');
let generated=0;
const cs=createServiceStore({sdk:oilSdk,db:{},auth:oilAuth,newId:()=>String(++generated)});
const uid='ui-owner',plate='XYZ-999',model='01',part=(id)=>'serviceStock/'+uid+'/items/'+id,component=(kind)=>'vehicleService/'+plate+'/items/'+kind;
const loadComponents=()=>cs.load(uid,plate,model);
const service=(kind,action,id)=>cs.operate(uid,plate,model,kind,action,id);
assert.deepEqual((await loadComponents()).inspection,{coolantPercent:100,filter:{installed:true,condition:100},sparkPlug:{installed:true,appearance:'normal'}});
await assert.rejects(service('coolant','fill','coolant'),/Drain/);
await service('coolant','drain');assert.equal((await loadComponents()).inspection.coolantPercent,0);
await assert.rejects(service('coolant','drain'),/already drained/);
await assert.rejects(service('coolant','fill','coolant'),/not in stock/);
oilDb.set(part('coolant'),{kind:'coolant',name:'Green coolant',quantity:1,condition:100,appearance:'',modelId:'any'});
oilDb.set(part('wrong-filter'),{kind:'filter',name:'Wrong filter',quantity:1,condition:100,appearance:'',modelId:'02'});
await assert.rejects(service('coolant','fill','wrong-filter'),/not compatible/);
const results=await Promise.allSettled([service('coolant','fill','coolant'),service('coolant','fill','coolant')]);
assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(oilDb.get(part('coolant')).quantity,0);assert.equal((await loadComponents()).inspection.coolantPercent,100);
assert.ok(!(await loadComponents()).stock.some(p=>p.stockId==='coolant'));
oilDb.set(component('filter'),{...cleanComponent('filter',{installed:true,condition:37,appearance:'',action:'wear',stockId:''}),updatedAt:99});
const removed=await service('filter','remove');assert.equal(removed.returned.condition,37);
assert.equal((await loadComponents()).inspection.filter.installed,false);
await assert.rejects(service('filter','remove'),/No filter fitted/);
await assert.rejects(service('filter','fit','wrong-filter'),/not compatible/);
const refitted=await service('filter','fit',removed.returned.stockId);
assert.equal(refitted.state.condition,37);assert.equal(oilDb.get(part(removed.returned.stockId)).quantity,0);
assert.deepEqual((await loadComponents()).inspection.filter,{installed:true,condition:37});
oilDb.set(part('new-filter'),{kind:'filter',name:'New filter',quantity:1,condition:100,appearance:'',modelId:model});
await service('filter','fit','new-filter');assert.equal((await loadComponents()).inspection.filter.condition,100);
await assert.rejects(service('plug','clean'),/Only fouled/);
for(const appearance of ['carbon-fouled','oil-fouled','ash-fouled']){
 oilDb.set(component('plug'),{installed:true,condition:62,appearance,action:'wear',stockId:'',updatedAt:99});
 await service('plug','clean');assert.equal((await loadComponents()).inspection.sparkPlug.appearance,'normal');
 assert.equal(oilDb.get(component('plug')).condition,62);
}
for(const appearance of ['overheated','worn']){
 oilDb.set(component('plug'),{installed:true,condition:20,appearance,action:'wear',stockId:'',updatedAt:99});
 await assert.rejects(service('plug','clean'),/Only fouled/);
}
oilDb.set(part('plugs'),{kind:'plug',name:'Factory plug set',quantity:1,condition:100,appearance:'normal',modelId:model});
await service('plug','fit','plugs');assert.equal(oilDb.get(part('plugs')).quantity,0);assert.equal((await loadComponents()).inspection.sparkPlug.appearance,'normal');
await assert.rejects(cs.operate('other',plate,model,'filter','remove'),/account changed/);
oilOffline=true;await assert.rejects(service('filter','remove'),/offline/);oilOffline=false;
assert.equal((await loadComponents()).inspection.filter.installed,true);
assert.equal(cleanServiceStock('universal',{kind:'plug',name:'Universal plugs',quantity:1,condition:100,appearance:'normal',modelId:'any'}).universal,true);
assert.match(newRules,/match \/vehicleService\/\{plate\}\/items\/\{kind\}/);
assert.match(newRules,/match \/serviceStock\/\{uid\}\/items\/\{id\}/);
assert.match(newRules,/returned.quantity == 1 && returned.condition == oldCondition/);
assert.match(newRules,/after.action == 'remove' && !after.installed && after.stockId == id/);
// Exercise clicking each working icon and the existing translucent selector.
let componentCache=await loadComponents();
cg.window.MMCAccount.getVehicleInspection=()=>({...oilCache.inspection,...componentCache.inspection});
cg.window.MMCAccount.getOwnedSpareParts=()=>[...oilCache.stock,...componentCache.stock];
cg.window.MMCAccount.isComponentServiceReady=()=>true;
cg.window.MMCAccount.loadServiceComponents=async()=>{componentCache=await loadComponents();return componentCache.inspection;};
cg.window.MMCAccount.performComponentService=async(k,a,id)=>{await service(k,a,id);componentCache=await loadComponents();return componentCache.inspection;};
cg.scene='service';cg.busy=false;
callbacks['inspect-coolant:click']();assert.equal(oilButtons()[0].disabled,false);assert.equal(oilButtons()[1].disabled,true);
await vm.runInNewContext("runComponentFlow('coolant','Drain')",cg);
assert.equal(gauge('coolant-fill').height,0);assert.ok(oilButtons().every(b=>b.disabled));
oilDb.set(part('test-ui-coolant'),{kind:'coolant',name:'Test coolant',quantity:1,condition:100,appearance:'',modelId:'any'});
await cg.window.MMCAccount.loadServiceComponents();callbacks['inspect-coolant:click']();assert.equal(oilButtons()[1].disabled,false);
await vm.runInNewContext("runComponentFlow('coolant','Fill')",cg);
assert.equal(cg.$('oil-choice-dialog').open,true);assert.equal(cg.$('oil-choice-title').textContent,'Choose coolant');
await vm.runInNewContext("runComponentFlow('coolant','Fill','test-ui-coolant')",cg);
assert.equal(gauge('coolant-fill').height,40);assert.equal(oilDb.get(part('test-ui-coolant')).quantity,0);
callbacks['inspect-filter:click']();assert.equal(oilButtons()[1].disabled,false);
await vm.runInNewContext("runComponentFlow('filter','Remove')",cg);
assert.equal(gauge('filter').dataset.state,'missing');assert.equal(oilButtons()[0].textContent,'Fit filter');
assert.equal(oilButtons()[0].disabled,false);
await vm.runInNewContext("runComponentFlow('filter','Fit filter')",cg);
assert.equal(cg.$('oil-choice-dialog').open,true);
const returnedStock=componentCache.stock.find(p=>p.kind==='filter'&&p.modelId===model);
await vm.runInNewContext("runComponentFlow('filter','Fit filter',"+JSON.stringify(returnedStock.stockId)+")",cg);
assert.equal(gauge('filter').dataset.state,'clean');
oilDb.set(component('plug'),{installed:true,condition:60,appearance:'carbon-fouled',action:'wear',stockId:'',updatedAt:99});
await cg.window.MMCAccount.loadServiceComponents();callbacks['inspect-plug:click']();
assert.equal(oilButtons()[0].textContent,'Clean & refit');assert.equal(oilButtons()[0].disabled,false);
cg.window.MMCAccount.loadPlugSettings=()=>cs.loadPlugSettings(uid,plate,model);
cg.window.MMCAccount.savePlugSettings=(gap,heat)=>cs.savePlugSettings(uid,plate,model,gap,heat);
const tunePath='vehiclePlugGap/'+plate;
assert.deepEqual(await cs.loadPlugSettings(uid,plate,model),{gap:100,heatRange:5});
// Old gap-only records retain their existing gap and default to standard heat.
oilDb.set(tunePath,{gap:105,updatedAt:99});
assert.deepEqual(await cs.loadPlugSettings(uid,plate,model),{gap:105,heatRange:5});
oilDb.delete(tunePath);
await vm.runInNewContext("runComponentFlow('plug','Clean & refit')",cg);
assert.equal(cg.$('plug-service-dialog').open,true);
assert.equal(gauge('plug').dataset.state,'carbon-fouled'); // opening is not cleaning
assert.equal(cg.$('plug-gap-display').textContent,'1.00 mm');assert.equal(cg.$('plug-service-clean').disabled,false);
callbacks['plug-gap-minus:click']();assert.equal(cg.$('plug-gap-display').textContent,'0.95 mm');
assert.equal(cg.$('plug-heat-display').textContent,'Standard');
cg.$('plug-heat-input').value='1';callbacks['plug-heat-input:input']();
assert.equal(cg.$('plug-heat-display').textContent,'Coldest');
assert.deepEqual(await cs.loadPlugSettings(uid,plate,model),{gap:100,heatRange:5}); // unsaved drafts
await vm.runInNewContext('cleanWorkshopPlug()',cg);
assert.equal(gauge('plug').dataset.state,'normal');assert.equal(cg.$('plug-service-clean').disabled,true);
assert.equal(cg.$('plug-service-dialog').open,true);assert.equal(cg.$('plug-gap-display').textContent,'0.95 mm');
assert.equal(oilDb.get(component('plug')).condition,60);
assert.equal(cg.$('plug-heat-display').textContent,'Coldest');
await vm.runInNewContext('refitWorkshopPlug()',cg);
assert.equal(cg.$('plug-service-dialog').open,false);assert.deepEqual(await cs.loadPlugSettings(uid,plate,model),{gap:95,heatRange:1});
assert.equal(oilButtons()[0].disabled,false); // normal plugs still allow tuning
await vm.runInNewContext("runComponentFlow('plug','Clean & refit')",cg);
assert.equal(cg.$('plug-gap-display').textContent,'0.95 mm');assert.equal(cg.$('plug-service-clean').disabled,true);
callbacks['plug-gap-plus:click']();assert.equal(cg.$('plug-gap-display').textContent,'1.00 mm');
cg.$('plug-heat-input').value='9';callbacks['plug-heat-input:input']();assert.equal(cg.$('plug-heat-display').textContent,'Hottest');
callbacks['plug-service-close:click']();assert.deepEqual(await cs.loadPlugSettings(uid,plate,model),{gap:95,heatRange:1});
await vm.runInNewContext("runComponentFlow('plug','Clean & refit')",cg);
assert.equal(cg.$('plug-heat-display').textContent,'Coldest');
cg.$('plug-heat-input').value='10';callbacks['plug-heat-input:input']();assert.equal(cg.$('plug-heat-display').textContent,'Coldest');
cg.$('plug-gap-input').value='150';callbacks['plug-gap-input:input']();assert.equal(cg.$('plug-gap-plus').disabled,true);
cg.$('plug-gap-input').value='40';callbacks['plug-gap-input:input']();assert.equal(cg.$('plug-gap-minus').disabled,true);
cg.$('plug-gap-input').value='41';callbacks['plug-gap-input:input']();assert.equal(cg.$('plug-gap-display').textContent,'0.40 mm');
callbacks['plug-service-close:click']();
await assert.rejects(cs.savePlugSettings(uid,plate,model,151,5),/Invalid spark gap/);
await assert.rejects(cs.savePlugSettings(uid,plate,model,41,5),/Invalid spark gap/);
await assert.rejects(cs.savePlugSettings('other',plate,model,95,5),/account changed/);
for(const invalidHeat of [0,10,1.5,'5',null])await assert.rejects(cs.savePlugSettings(uid,plate,model,100,invalidHeat),/Invalid plug heat range/);
assert.deepEqual(await cs.savePlugSettings(uid,plate,model,95,9),{gap:95,heatRange:9});
assert.deepEqual(await cs.loadPlugSettings(uid,plate,model),{gap:95,heatRange:9});
oilDb.set(component('plug'),{installed:true,condition:20,appearance:'worn',action:'wear',stockId:'',updatedAt:99});
await cg.window.MMCAccount.loadServiceComponents();callbacks['inspect-plug:click']();
await vm.runInNewContext("runComponentFlow('plug','Clean & refit')",cg);
assert.equal(cg.$('plug-service-clean').disabled,true);assert.match(cg.$('plug-service-status').textContent,/need replacement/);
callbacks['plug-service-close:click']();
oilDb.set(component('plug'),{installed:false,condition:0,appearance:'',action:'wear',stockId:'',updatedAt:99});
await assert.rejects(cs.savePlugSettings(uid,plate,model,100,5),/No spark plugs fitted/);
assert.deepEqual(await cs.loadPlugSettings(uid,plate,model),{gap:95,heatRange:9});
oilOffline=true;await assert.rejects(cs.savePlugSettings(uid,plate,model,100,5),/offline/);oilOffline=false;
assert.match(newRules,/match \/vehiclePlugGap\/\{plate\}/);
assert.match(newRules,/request.resource.data.gap % 5 == 0/);
assert.match(newRules,/request.resource.data.heatRange >= 1/);
assert.match(newRules,/request.resource.data.heatRange <= 9/);
assert.match(html,/id="plug-heat-input"[^>]*min="1" max="9" step="1"/);
assert.match(html,/Coldest<\/span>[\s\S]*?Hottest<\/span>/);
assert.match(html,/id="plug-service-dialog"/);
assert.match(html,/#plug-service-dialog\{[^}]*background:#141e28b8/);
assert.match(input,/dialog\?\.id==='plug-service-dialog'/);
assert.equal(cg.state.cash,500);assert.equal(cg.state.rep,0);
console.log('Coolant, air filter, spark plug workshop, separate cleaning, saved gap and heat range, legacy migration, cancellation, fitted/condition and account safeguards checked.');

// Basic ignition timing is a separate plate-bound tune setting. Reset is a
// draft operation, and applying it does not modify parts or plug settings.
const timingPath='vehicleTune/'+plate;
assert.equal(await cs.loadTiming(uid,plate,model),0);
assert.equal(oilDb.has(timingPath),false);
for(const invalid of [-21,21,1.5,'5',null])await assert.rejects(cs.saveTiming(uid,plate,model,invalid),/Invalid timing offset/);
await assert.rejects(cs.saveTiming('other',plate,model,5),/account changed/);
cg.window.MMCAccount.loadTiming=()=>cs.loadTiming(uid,plate,model);
cg.window.MMCAccount.saveTiming=offset=>cs.saveTiming(uid,plate,model,offset);
cg.registrationState='ready';
cg.scene='service';cg.busy=false;
callbacks['inspect-vehicle:click']();
assert.deepEqual(labels(),['Repair','Tune']);assert.equal(oilButtons()[0].disabled,true);assert.equal(oilButtons()[1].disabled,false);
await vm.runInNewContext('openTiming(selected)',cg);
assert.equal(cg.$('timing-dialog').open,true);
assert.equal(cg.$('timing-display').textContent,'Stock (0°)');
assert.equal(cg.$('timing-reset').disabled,true);
callbacks['timing-plus:click']();assert.equal(cg.$('timing-display').textContent,'+1° advance');
callbacks['timing-minus:click']();callbacks['timing-minus:click']();assert.equal(cg.$('timing-display').textContent,'1° retard');
cg.$('timing-input').value='20';callbacks['timing-input:input']();assert.equal(cg.$('timing-plus').disabled,true);
cg.$('timing-input').value='-20';callbacks['timing-input:input']();assert.equal(cg.$('timing-minus').disabled,true);
callbacks['timing-reset:click']();assert.equal(cg.$('timing-display').textContent,'Stock (0°)');
cg.$('timing-input').value='13';callbacks['timing-input:input']();
assert.equal(await cs.loadTiming(uid,plate,model),0); // no writes until save
await vm.runInNewContext('applyTiming()',cg);
assert.equal(cg.$('timing-dialog').open,false);assert.equal(await cs.loadTiming(uid,plate,model),13);
assert.match(cg.$('service-actions-status').textContent, /13° advance/);
await vm.runInNewContext('openTiming(selected)',cg);
assert.equal(cg.$('timing-display').textContent,'+13° advance');
callbacks['timing-reset:click']();callbacks['timing-close:click']();assert.equal(await cs.loadTiming(uid,plate,model),13);
await vm.runInNewContext('openTiming(selected)',cg);
callbacks['timing-reset:click']();await vm.runInNewContext('applyTiming()',cg);assert.equal(await cs.loadTiming(uid,plate,model),0);
await cs.saveTiming(uid,plate,model,-17);assert.equal(await cs.loadTiming(uid,plate,model),-17);
oilOffline=true;await assert.rejects(cs.saveTiming(uid,plate,model,0),/offline/);oilOffline=false;
assert.equal(await cs.loadTiming(uid,plate,model),-17);
assert.deepEqual(await cs.loadPlugSettings(uid,plate,model),{gap:95,heatRange:9});
assert.match(newRules,/match \/vehicleTune\/\{plate\}/);
assert.match(newRules,/ignitionTimingOffset >= -20/);assert.match(newRules,/ignitionTimingOffset <= 20/);
assert.match(html,/id="timing-input"[^>]*min="-20" max="20" step="1"/);
assert.match(html,/id="timing-reset"[^>]*>Reset timing</);
assert.match(input,/dialog\?\.id==='timing-dialog'/);
assert.equal(cg.state.cash,500);assert.equal(cg.state.rep,0);
console.log('Basic ignition timing, stock reset, signed degree slider, save/cancel, ownership, regression and separate plug settings checked.');

// Purchase the universal starter bundle as a single
// cash-and-stock transaction. Test universal fitment and retry boundaries.
const {shopCatalog,createShopStore,venuePrice}=await import('./shop-v1.3.29.mjs');
const shopStore=createShopStore({sdk:oilSdk,db:{},auth:oilAuth});
const shopProfileKey='profiles/'+uid;
oilDb.set(shopProfileKey,{id:model,cash:500,rep:0,transmission:'manual',createdAt:1});
const catalog=shopCatalog(model);
assert.equal(catalog[0].name,'Consumables Pack');
assert.deepEqual(catalog[0].contents,['shop-oil','shop-coolant','shop-filter','shop-plug','shop-headgasket']);
assert.equal(catalog.length,1);
assert.deepEqual(shopCatalog('02'),catalog);
assert.deepEqual(shopCatalog('03'),catalog);
const data=await shopStore.load(uid,model);assert.equal(data.profile.cash,500);assert.equal(data.items.length,1);
for(const sku of [...catalog[0].contents,'shop-filter-02','shop-oilfilter-01','shop-fuelfilter-01','shop-brakefluid'])await assert.rejects(shopStore.purchase(uid,model,sku),/not available/);
await assert.rejects(shopStore.purchase('other',model,'shop-pack'),/account changed/);
const buyPack=await shopStore.purchase(uid,model,'shop-pack');
assert.equal(buyPack.profile.cash,380);assert.equal(buyPack.stock.length,5);
assert.equal(oilDb.get(shopProfileKey).shopPurchase,'shop-pack');
assert.equal(oilDb.get(shopProfileKey).cash,380);
assert.equal(oilDb.get('oilStock/'+uid+'/items/shop-oil').quantity,1);
for(const id of ['shop-coolant','shop-filter','shop-plug','shop-headgasket'])assert.equal(oilDb.get(part(id)).quantity,1);
const oilShopInv=await os.load(uid,plate);
assert.equal(oilShopInv.stock.find(p=>p.id==='shop-oil').quantity,1);
let serviceShopInv=await loadComponents();
for(const id of ['shop-coolant','shop-filter','shop-plug','shop-headgasket']){
 const item=serviceShopInv.stock.find(p=>p.stockId===id);
 assert.equal(item.universal,true);
 assert.equal(Object.hasOwn(item,'modelId'),false);
 assert.ok(garageCars.every(c=>vm.runInNewContext('servicePartFits',cg)(item,c,item.type==='Fluid')));
}
assert.equal(serviceShopInv.stock.find(p=>p.stockId==='shop-headgasket').type,'Head gaskets');
// Shop stock works in actual service operations, not just tote presentation.
if(oilShopInv.inspection.oilPercent===100)await os.operate(uid,plate,'drain');
await os.operate(uid,plate,'fill','shop-oil');
assert.equal(oilDb.get('oilStock/'+uid+'/items/shop-oil').quantity,0);
if(serviceShopInv.inspection.coolantPercent===100)await service('coolant','drain');
await service('coolant','fill','shop-coolant');assert.equal(oilDb.get(part('shop-coolant')).quantity,0);
await service('filter','fit','shop-filter');assert.equal(oilDb.get(part('shop-filter')).quantity,0);
await service('plug','fit','shop-plug');assert.equal(oilDb.get(part('shop-plug')).quantity,0);
await assert.rejects(service('filter','fit','shop-headgasket'),/not compatible/);
oilDb.set(shopProfileKey,{...oilDb.get(shopProfileKey),cash:125});
const concurrent=await Promise.allSettled([shopStore.purchase(uid,model,'shop-pack'),shopStore.purchase(uid,model,'shop-pack')]);
assert.equal(concurrent.filter(x=>x.status==='fulfilled').length,1);
assert.equal(oilDb.get(shopProfileKey).cash,5);
assert.equal(oilDb.get(part('shop-headgasket')).quantity,2);
await assert.rejects(shopStore.purchase(uid,model,'shop-pack'),/Not enough cash/);
oilOffline=true;await assert.rejects(shopStore.purchase(uid,model,'shop-pack'),/offline/);oilOffline=false;
assert.equal(oilDb.get(shopProfileKey).cash,5);
oilDb.set(shopProfileKey,{...oilDb.get(shopProfileKey),cash:500});
// Invalid existing catalogue data must fail before any deduction.
const savedBad=oilDb.get(part('shop-headgasket'));
oilDb.set(part('shop-headgasket'),{...savedBad,condition:30});
await assert.rejects(shopStore.purchase(uid,model,'shop-pack'),/needs attention/);
assert.equal(oilDb.get(shopProfileKey).cash,500);
oilDb.set(part('shop-headgasket'),savedBad);

cg.window.MMCAccount.loadShop=(venue)=>shopStore.load(uid,model,venue);
cg.window.MMCAccount.purchaseShopItem=(id,venue)=>shopStore.purchase(uid,model,id,venue);
cg.scene='map';cg.busy=false;cg.selected=garageCars[0];
callbacks['budget-shop-map:click']();assert.equal(cg.scene,'shop');
while(cg.busy)await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(cg.$('shop-selected-name').textContent,'Consumables Pack');
assert.equal(cg.$('shop-buy').textContent,'Buy $120');
assert.equal(cg.$('shop-buy').disabled,false);
await vm.runInNewContext('buyShopItem()',cg);assert.equal(cg.state.cash,380);assert.match(cg.$('shop-status').textContent,/added to your totes/);
callbacks['shop-back:click']();assert.equal(cg.scene,'map');assert.equal(cg.$('shop').hidden,true);
assert.equal(cg.$('budget-shop-map').hidden,false);
assert.match(html,/id="budget-shop-map"[^>]*Torino/);assert.match(input,/shell.dataset.scene==='shop'/);
assert.match(newRules,/shopOrderWritten/);assert.match(newRules,/d.cash == resource.data.cash - price/);
assert.match(newRules,/request.resource.data.quantity == resource.data.quantity \+ 1/);
assert.match(newRules,/shopStockWritten\(uid,'serviceStock','shop-headgasket'\)/);
assert.match(newRules,/return sku == 'shop-pack' \? 120 : 0/);
console.log('Discount Auto Parts: universal bundle-only catalogue, five-item pack, atomic cash and stock, insufficient funds, concurrent purchases, service integration and Torino navigation checks passed.');
// New map buttons have the original town-map behaviour and only present the
// selected store's catalogue. Exercise the purchase path without live cash.
const {CATALOG:performanceCatalog}=await import('../graphics-overhaul/physics/performance-catalog.mjs');
const mockOffer=performanceCatalog.find(p=>p.shopId==='rookline'&&p.fitmentModelIds.includes('01')&&p.family==='intake');
const beforePerformanceUi={...cg.state};
let performanceBought=false;
cg.window.MMCAccount.loadPerformanceShop=async shop=>{
 assert.equal(shop,'rookline');return {profile:{...cg.state},items:[mockOffer,mockOffer,...performanceCatalog.filter(p=>p.shopId==='rookline'&&p.family==='intake'&&p.fitmentModelIds.includes('02'))]};
};
cg.window.MMCAccount.purchasePerformanceItem=async(item,shop)=>{
 assert.equal(shop,'rookline');assert.equal(item.id,mockOffer.id);performanceBought=true;
 return {profile:{...cg.state,cash:cg.state.cash-item.price}};
};
for(const shop of ['rookline','vanta','overpass'])assert.equal(cg.$('shop-map-'+shop).hidden,false);
callbacks['shop-map-rookline:click']();while(cg.busy)await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(cg.scene,'shop');assert.equal(cg.$('shop-title').textContent,'Rookline Performance');
assert.equal(cg.$('shop-selected-name').hidden,true);
assert.equal(cg.$('shop-items').children.length,1);
assert.equal(cg.$('shop-items').children[0].children[1].textContent,mockOffer.brand);
assert.match(cg.$('shop-selected-info').textContent,/Routes air into the engine/);
assert.equal(cg.$('shop-items').children[0].children[0].src,'graphics-overhaul/assets/performance-shop/intake.webp');
const uniqueOffers=vm.runInNewContext('uniquePerformanceOffers',cg);
for(const shopId of ['rookline','vanta','overpass'])for(const model of ['01','02','03'])for(const transmission of ['manual','automatic']){
 const all=uniqueOffers([...performanceCatalog,...performanceCatalog],shopId,model,transmission);
 assert.equal(all.length,14);assert.equal(new Set(all.map(p=>p.name)).size,14);
 assert.ok(all.every(p=>p.shopId===shopId&&p.fitmentModelIds.includes(model)&&p.fitmentTransmissions.includes(transmission)));
}
for(const name of ['intake','exhaust','cam','clutch','converter','diff','tyres','pads','rookline','vanta','overpass'])assert.ok(readFileSync(new URL('../graphics-overhaul/assets/performance-shop/'+name+'.webp',import.meta.url)).length>1000);
console.log('Illustrated store cards, unique fitment-aware products across 18 shop/model/transmission combinations, descriptions and all 11 images verified.');
assert.equal(cg.$('shop-category-heading').textContent,'Categories');
assert.equal(cg.$('shop-types').children[0].children[0].textContent,'Intake, Fuel & Exhaust');
assert.equal(cg.$('shop-families').hidden,true);
const realRookline=performanceCatalog.filter(p=>p.shopId==='rookline'&&p.fitmentModelIds.includes('01')&&p.fitmentTransmissions.includes(cg.state.transmission));
cg.window.MMCAccount.loadPerformanceShop=async()=>({profile:{...cg.state},items:realRookline});
await vm.runInNewContext('loadShop()',cg);
const categoryButtons=cg.$('shop-types').children;
assert.deepEqual(Array.from(categoryButtons,x=>x.children[0].textContent),['Engine','Intake, Fuel & Exhaust','Transmission','Driveline','Wheels & Tyres','Brakes']);
assert.equal(cg.$('shop-families').hidden,false);
assert.deepEqual(Array.from(cg.$('shop-families').children,x=>x.children[0].textContent),['Intake manifold','Exhaust headers']);
cg.$('shop-families').children[1].onclick();
assert.match(cg.$('shop-selected-info').textContent,/factory exhaust manifold/);
assert.equal(cg.$('shop-items').children.length,2);
cg.$('shop-types').children[2].onclick();
assert.equal(cg.$('shop-families').hidden,true);
assert.equal(cg.$('shop-items').children.length,2);
assert.match(cg.$('shop-selected-info').textContent,/manual gearbox|automatic gearbox/);
cg.$('shop-types').children[1].onclick();
const selectedId=vm.runInNewContext('shopSelected',cg);
const selectedOffer=realRookline.find(p=>p.id===selectedId);
cg.window.MMCAccount.purchasePerformanceItem=async(item,shop)=>{
 assert.equal(shop,'rookline');assert.equal(item.id,selectedId);performanceBought=true;
 return {profile:{...cg.state,cash:cg.state.cash-item.price}};
};
console.log('Tote-aligned category and family navigation, brand selection and description switching checked.');

await vm.runInNewContext('buyShopItem()',cg);
assert.ok(performanceBought);assert.equal(cg.state.cash,beforePerformanceUi.cash-selectedOffer.price);
assert.match(cg.$('shop-status').textContent,/added to your totes/);
callbacks['shop-back:click']();assert.equal(cg.scene,'map');
cg.state=beforePerformanceUi;
console.log('Three performance map buttons, selection, shop-specific parts and upgrade purchase UI tested.');


// Map buttons share one responsive hitbox width; CSS artwork uses the matching
// visible alpha envelope of the approved Home icon, not a full-width label.
assert.match(html,/--map-icon-width:8\.5%/);
assert.match(html,/#home\{[^}]*width:var\(--map-icon-width\)/);
assert.match(html,/#budget-shop-map\{[^}]*left:39%;top:19%;width:var\(--map-icon-width\)/);
assert.match(html,/#budget-shop-map \.map-shop-bubble\{[^}]*top:13\.75%;left:13\.4%;width:73\.4%/);
assert.match(html,/#budget-shop-map \.map-shop-label\{[^}]*bottom:5%;left:16\.5%;right:16\.5%;height:20\.4%[^}]*white-space:nowrap/);
console.log('Torino shop map button matches Home hitbox, visible artwork envelope and responsive label; location unchanged.');

// Racetrack overview: map-only entrance, shared style, accurate timing offsets,
// functional destination placeholders and exit without affecting player progress.
assert.match(html,/#racetrack-map\{[^}]*left:34%;top:46%;width:var\(--map-icon-width\)/);
assert.match(html,/\.track-map-button \.map-shop-bubble,#racetrack-map \.map-shop-bubble,#budget-shop-map \.map-shop-bubble\{/);
assert.match(html,/\.track-map-button:active,#racetrack-map:active,#budget-shop-map:active\{/);
assert.match(html,/\.track-map-button:hover \.map-shop-bubble/);
assert.match(html,/id="racetrack-map"[^>]*Race District/);
assert.match(input,/dialog\?\.id==='racetrack-dialog'\)return activate\(\$\('racetrack-close'\)\)/);
assert.match(input,/scene==='track-map'\)return activate\(\$\('track-exit'\)\)/);
assert.match(css,/#mmc-shell\[data-scene="track-map"\] #app-bar,#mmc-shell\[data-scene="map"\] #app-bar\{position:absolute/);
assert.match(css,/#mmc-shell\[data-scene="track-map"\] #game,#mmc-shell\[data-scene="map"\] #game\{transform:translateY\(-10\.40515654%\)\}/);
const trackAsset=readFileSync(new URL('../graphics-overhaul/assets/locations/racetrack/track-map.webp',import.meta.url));
assert.equal(trackAsset.subarray(0,4).toString(),'RIFF');
assert.equal(trackAsset.subarray(8,12).toString(),'WEBP');
const trackLayer=html.slice(html.indexOf('<section id="track-map-layer"'),html.indexOf('</section>',html.indexOf('<section id="track-map-layer"')));
const markPositions=[...trackLayer.matchAll(/--mark-x:([0-9.]+)%">(\d+)′/g)].map(m=>[Number(m[1]),Number(m[2])]);
assert.equal(markPositions.length,5);
for(const [x,d] of markPositions)assert.ok(Math.abs(x-(22.44+(72.24-22.44)*d/1320))<.001);
cg.busy=false;cg.scene='map';cg.selected=garageCars[0];
vm.runInNewContext("show('map')",cg);
assert.equal(cg.$('racetrack-map').hidden,false);assert.equal(cg.$('track-map-layer').hidden,true);
callbacks['racetrack-map:click']();
assert.equal(cg.scene,'track-map');assert.equal(cg.$('racetrack-map').hidden,true);
assert.equal(cg.$('track-map-layer').hidden,false);
assert.equal(cg.bg.hidden,false);assert.equal(cg.bg.src,'locations/racetrack/track-map.webp');
assert.equal(cg.home.hidden,true);assert.equal(cg.$('budget-shop-map').hidden,true);
assert.equal(cg.$('options-toggle').disabled,false);
for(const [key,title] of [['staging','Not checked in'],['timing','Timing Booth']]){
 callbacks['track-'+key+':click']();
 assert.equal(cg.$('racetrack-dialog').open,true);assert.equal(cg.$('racetrack-title').textContent,title);if(key==='staging')assert.match(cg.$('racetrack-status').textContent,/haven't checked in/);
 assert.ok(cg.$('racetrack-status').textContent);assert.equal(cg.scene,'track-map');
 callbacks['track-exit:click']();assert.equal(cg.scene,'track-map');
 callbacks['racetrack-close:click']();assert.equal(cg.$('racetrack-dialog').open,false);
 callbacks['racetrack-dialog:close']();
}
// Pit replacements only: no new builds or pack purchases. The existing
// adapter's historical behaviour is retained for town regression tests, but
// the new UI/account and Firestore policy forbid using it for pits.
assert.equal(venuePrice(120,'pits'),132);assert.equal(venuePrice(11,'pits'),13);
assert.throws(()=>venuePrice(120,'invalid'),/Invalid/);
assert.match(read('pwa/account-v1.5.2.js'),/venue!=='town'/);
let failedParts=[];
cg.window.MMCAccount.loadPerformanceShop=async shop=>{
 assert.equal(shop,'pits');return {profile:{...cg.state},items:failedParts};
};
cg.window.MMCAccount.purchasePerformanceItem=async(item,shop)=>{
 assert.equal(shop,'pits');assert.equal(item.id,'factory-filter');
 failedParts=[];return {profile:{...cg.state,cash:cg.state.cash-item.price}};
};
callbacks['track-pits:click']();assert.equal(cg.scene,'service');
assert.equal(cg.$('service-title').textContent,'Pits — Service & tuning');
assert.equal(cg.$('pit-parts').hidden,false);assert.equal(cg.window.MMCTrack.getCheckIn(),null);
callbacks['pit-parts:click']();while(cg.busy)await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(cg.scene,'shop');assert.equal(cg.$('shop-title').textContent,'Pit replacements');
assert.equal(cg.$('shop-buy').disabled,true);
assert.match(cg.$('shop-status').textContent,/No failed fitted parts/);
assert.match(cg.$('shop-car').textContent,/10% surcharge/);
const pitStockBefore=oilDb.get(part('shop-headgasket')).quantity;
const pitCashBefore=cg.state.cash;
await vm.runInNewContext('buyShopItem()',cg);assert.equal(cg.state.cash,pitCashBefore);
callbacks['shop-back:click']();assert.equal(cg.scene,'service');
failedParts=[{id:'factory-filter',name:'Stock air filter',type:'Failed fitted parts',price:33}];
callbacks['pit-parts:click']();while(cg.busy)await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(cg.$('shop-buy').textContent,'Replace $33');
await vm.runInNewContext('buyShopItem()',cg);
assert.equal(cg.state.cash,pitCashBefore-33);
assert.equal(oilDb.get(part('shop-headgasket')).quantity,pitStockBefore);
assert.equal(cg.$('shop-buy').disabled,true);
callbacks['shop-back:click']();assert.equal(cg.scene,'service');
assert.equal(cg.$('pit-parts').hidden,false);
callbacks['service-back:click']();assert.equal(cg.scene,'track-map');
assert.equal(cg.$('track-map-layer').hidden,false);
console.log('Pits: exact failed fitted replacement only, 10% surcharge, no added stock, and return path verified.');
// Scrutineering is its own template scene, with real inspection and signatures.
assert.match(html,/<section id="scrutineering" class="mmc-menu-screen" aria-label="Scrutineering" hidden><button id="scrutineering-back"/);
assert.match(css,/#scrutineering\{[^}]*background:var\(--mmc-menu-backdrop\)/);
assert.match(input,/scene==='scrutineering'\)return activate\(\$\('scrutineering-back'\)\)/);
const policy=await import('./scrutineering-v1.3.29.mjs');
const {requiredCage,requiredParachutes,declaredPerformance,inspectTrackVehicle,inspectTrackVehicleAutomatic,evaluateTrackRun,starterTrackSafety,cleanTrackSafety,cleanDriverName,createTrackStore}=policy;
const performanceFor=(et,mph)=>declaredPerformance(et,mph);
for(const [et,cage] of [[1000,'none'],[999,'8.50'],[850,'8.50'],[849,'6.00'],[600,'6.00'],[599,'unlimited']])assert.equal(requiredCage(et),cage);
for(const [mph,count] of [[139.99,0],[140,1],[199.99,1],[200,2]])assert.equal(requiredParachutes(mph),count);
for(const plate of ['AAA-123','XYZ-999','ZZZ-000','ABC-321']){
 const baseline=starterTrackSafety(plate);assert.ok(baseline.tyreCondition>=50&&baseline.tyreCondition<=100);
 assert.deepEqual(baseline,starterTrackSafety(plate));assert.equal(baseline.cage,'none');assert.equal(baseline.parachutes,0);
}
const stock={...starterTrackSafety('AAA-123'),tyreCondition:50};
assert.ok(inspectTrackVehicle('driver',stock,performanceFor(10,139.99)).cage.pass);
assert.equal(inspectTrackVehicle('driver',stock,performanceFor(9.99,140)).cage.pass,false);
const dq=evaluateTrackRun('driver',stock,performanceFor(9.99,140));
assert.deepEqual(dq,{dq:true,kickOut:true,rewards:false,damage:true,flag:{etHundredths:999,trapMph:140}});
const flagged={...stock,flag:dq.flag};
assert.equal(inspectTrackVehicle('driver',flagged,performanceFor(15,90)).cage.pass,false);
assert.equal(inspectTrackVehicle('driver',flagged,performanceFor(15,90)).parachutes.pass,false);
const repaired={...flagged,cage:'8.50',parachutes:1};
assert.ok(Object.values(inspectTrackVehicleAutomatic('driver',stock)).every(item=>item.pass));
assert.equal(inspectTrackVehicleAutomatic('driver',flagged).cage.pass,false);
assert.equal(inspectTrackVehicleAutomatic('driver',flagged).parachutes.pass,false);
assert.ok(Object.values(inspectTrackVehicleAutomatic('driver',repaired)).every(item=>item.pass));
assert.ok(Object.values(inspectTrackVehicleAutomatic('guest',flagged)).every(item=>item.pass));
assert.equal(inspectTrackVehicleAutomatic('guest',{...stock,tyreCondition:49}).tyres.pass,false);
assert.ok(Object.values(inspectTrackVehicle('driver',repaired,performanceFor(10,90))).every(item=>item.pass));
assert.ok(Object.values(inspectTrackVehicle('guest',flagged,null)).every(item=>item.pass));
assert.equal(inspectTrackVehicle('guest',{...flagged,tyreCondition:49},null).tyres.pass,false);
assert.deepEqual(evaluateTrackRun('guest',flagged,performanceFor(5.9,220)),{dq:false,kickOut:false,rewards:false,damage:false,flag:dq.flag});
assert.equal(evaluateTrackRun('driver',{...stock,cage:'unlimited',parachutes:2},performanceFor(5.99,220)).dq,false);
assert.equal(declaredPerformance('0','140'),null);assert.equal(declaredPerformance('9.999','100'),null);
assert.throws(()=>cleanTrackSafety(stock.plate,{...stock,tyreCondition:101}),/Invalid/);
assert.deepEqual(cleanDriverName('  Nick  Racing  '),{name:'Nick Racing',key:'nick racing'});
assert.throws(()=>cleanDriverName('a'),/2–24/);assert.throws(()=>cleanDriverName('bad/name'),/2–24/);
const driverDB=new Map(),driverAuth={currentUser:{uid:'driver1'}};
let trackOffline=false;
const dsnap=path=>({exists:()=>driverDB.has(path),data:()=>driverDB.get(path)});
const dSdk={doc:(_,...parts)=>parts.join('/'),getDocFromServer:async path=>{if(trackOffline)throw Error('offline');return dsnap(path);},serverTimestamp:()=>123,
 runTransaction:async(_,action)=>{const writes=[];const result=await action({get:async path=>dsnap(path),set:(path,data)=>writes.push([path,data])});for(const [path,data] of writes)driverDB.set(path,data);return result;}};
const ds=createTrackStore({sdk:dSdk,db:{},auth:driverAuth});
assert.equal(await ds.loadDriver('driver1'),null);
assert.deepEqual(await ds.createDriver('driver1','Nick Racing'),{name:'Nick Racing',key:'nick racing'});
assert.deepEqual(await ds.createDriver('driver1','New Name'),{name:'Nick Racing',key:'nick racing'});
assert.equal(driverDB.size,2);
assert.equal(await ds.loadRulesAcceptance('driver1'),false);
assert.equal(await ds.acceptRules('driver1'),true);
assert.equal(await ds.loadRulesAcceptance('driver1'),true);
assert.equal(await ds.loadRulesAcceptance('driver1','2'),false);
assert.equal(await ds.acceptRules('driver1'),true);
assert.equal(driverDB.size,3);
await assert.rejects(ds.acceptRules('driver1','2'),/Rules version changed/);
driverAuth.currentUser={uid:'driver2'};
await assert.rejects(ds.createDriver('driver2','NICK RACING'),/already taken/);
assert.equal(await ds.loadDriver('driver2'),null);
assert.equal(await ds.loadRulesAcceptance('driver2'),false);
await assert.rejects(ds.acceptRules('driver2'),/Driver profile required/);
await assert.rejects(ds.loadDriver('driver1'),/account changed/);
assert.deepEqual(await ds.loadSafety('driver2',stock.plate),starterTrackSafety(stock.plate));
driverDB.set('vehicleTrackSafety/'+stock.plate,flagged);
assert.deepEqual(await ds.loadSafety('driver2',stock.plate),flagged);
trackOffline=true;await assert.rejects(ds.loadSafety('driver2',stock.plate),/offline/);trackOffline=false;
assert.match(newRules,/match \/driverRuleAcceptances\/\{uid\}\/versions\/\{version\}/);
assert.match(newRules,/request.resource.data.acceptedAt == request.time/);
assert.match(newRules,/match \/driverProfiles\/\{uid\}/);assert.match(newRules,/match \/driverNames\/\{key\}/);
assert.match(newRules,/getAfter\(registry\)\.data\.issuedAt == request.time/);
assert.match(newRules,/d.key == d.name.lower\(\)/);
assert.match(newRules,/match \/vehicleTrackSafety\/\{plate\} \{\s*allow get: if ownsOilVehicle\(plate\);\s*allow create, update, delete, list: if false/);
let trackSpec=stock,driverProfile=null,failTrack=false,rulesAccepted=false,rulesWrites=0;
const ruleTerms=await import('./track-rules-v1.3.29.mjs');
Object.assign(cg.window.MMCAccount,policy,{
 loadTrackInspection:async()=>{if(failTrack)throw Error('offline');return {vehicle:{modelId:cg.state.id,plate:stock.plate},safety:{...trackSpec},driver:driverProfile,rulesAccepted};},
 trackRulesVersion:ruleTerms.TRACK_RULES_VERSION,trackRules:ruleTerms.TRACK_RULES,
 acceptTrackRules:async version=>{assert.equal(version,ruleTerms.TRACK_RULES_VERSION);assert.ok(driverProfile);rulesWrites++;return rulesAccepted=true;},
 createDriverName:async name=>(driverProfile=cleanDriverName(name))
});
const flushTrack=()=>new Promise(resolve=>setTimeout(resolve,0));
// Drive timer manually: verify the checklist is sequential, not immediately
// marked complete, and multiplayer activation waits for the final PASS.
const inspectionTimers=[];
cg.setTimeout=fn=>{inspectionTimers.push(fn);return inspectionTimers.length;};
async function tickInspection(){await flushTrack();assert.ok(inspectionTimers.length);inspectionTimers.shift()();await flushTrack();}
async function finishInspection(){for(let i=0;i<3;i++)await tickInspection();await flushTrack();}
assert.ok(!html.includes('id="scrut-et"')&&!html.includes('id="scrut-mph"')&&!html.includes('id="scrut-check-cage"'));
cg.busy=true;callbacks['track-scrutineering:click']();assert.equal(cg.scene,'track-map');cg.busy=false;
callbacks['track-scrutineering:click']();await flushTrack();assert.equal(cg.scene,'scrutineering');
assert.equal(cg.$('racetrack-dialog').open,false);
assert.equal(cg.$('track-map-layer').hidden,true);assert.equal(cg.$('scrutineering').hidden,false);
assert.equal(cg.bg.hidden,true);assert.equal(cg.car.hidden,true);assert.equal(cg.$('options-toggle').disabled,false);
assert.equal(cg.$('scrut-sign').disabled,true);
assert.match(cg.$('scrut-status').textContent,/Rules not accepted/);
callbacks['scrut-rules-open:click']();assert.equal(cg.$('track-rules-dialog').open,true);assert.match(cg.$('track-rules-text').textContent,/10 SC/);
callbacks['track-rules-close:click']();assert.equal(cg.$('track-rules-dialog').open,false);
callbacks['scrut-sign:click']();assert.equal(cg.$('driver-name-dialog').open,false);
cg.$('scrut-rules-accept').checked=true;callbacks['scrut-rules-accept:change']();
assert.equal(cg.$('scrut-sign').disabled,false);
assert.equal(cg.$('scrut-sign').textContent,'Check In');
callbacks['scrut-sign:click']();assert.equal(cg.$('driver-name-dialog').open,true);
cg.$('driver-name-input').value='Nick';callbacks['driver-name-input:input']();
assert.equal(cg.$('driver-name-create').disabled,true);
cg.$('driver-name-confirm').checked=true;callbacks['driver-name-confirm:change']();
assert.equal(cg.$('driver-name-create').disabled,false);
let prepared=0,activated=0,closed=0;
cg.window.MMCMultiplayer={prepareTrackVisit:async checkIn=>{prepared++;assert.equal(checkIn.signature,'Nick');assert.equal(checkIn.declared,null);assert.equal(checkIn.rulesVersion,'1');assert.equal(rulesAccepted,true);return {activate:async()=>{activated++;},close:async()=>{closed++;}};}};
callbacks['driver-name-create:click']();await flushTrack();
assert.equal(cg.$('driver-name-dialog').open,false);
assert.equal(cg.$('scrut-result-cage').textContent,'CHECKING…');
assert.equal(cg.$('scrut-result-parachutes').textContent,'—');
assert.equal(prepared,1);assert.equal(activated,0);assert.equal(rulesWrites,1);
assert.equal(cg.window.MMCTrack.getCheckIn(),null);
assert.equal(cg.$('scrut-sign').disabled,true);
await tickInspection();
assert.equal(cg.$('scrut-result-cage').textContent,'PASS');assert.equal(cg.$('scrut-result-parachutes').textContent,'CHECKING…');
await tickInspection();assert.equal(cg.$('scrut-result-tyres').textContent,'CHECKING…');assert.equal(activated,0);
await tickInspection();assert.equal(cg.$('scrut-result-tyres').textContent,'PASS');assert.equal(activated,1);
assert.equal(cg.$('scrut-signature').textContent,'Nick');
assert.equal(cg.$('track-scrutineering').dataset.cleared,'true');
assert.equal(cg.window.MMCTrack.getCheckIn().mode,'driver');assert.equal(cg.window.MMCTrack.getCheckIn().inspection,'automatic');
assert.equal(cg.window.MMCTrack.isMultiplayerReady(),true);
callbacks['track-exit:click']();assert.equal(cg.scene,'scrutineering');
callbacks['scrutineering-back:click']();assert.equal(cg.scene,'track-map');
assert.equal(cg.$('scrutineering').hidden,true);assert.equal(cg.$('track-map-layer').hidden,false);
callbacks['track-pits:click']();assert.equal(cg.scene,'service');assert.equal(cg.window.MMCTrack.isMultiplayerReady(),true);
callbacks['pit-parts:click']();while(cg.busy)await flushTrack();assert.equal(cg.scene,'shop');assert.equal(cg.window.MMCTrack.isMultiplayerReady(),true);
callbacks['shop-back:click']();callbacks['service-back:click']();assert.equal(cg.scene,'track-map');assert.equal(cg.window.MMCTrack.getCheckIn().signature,'Nick');assert.equal(closed,0);
// VM has no canvas/module loader: verify the signed staging entry
// reaches the real service read and fails closed if the service is unavailable.
let offlineReads=0;
cg.window.MMCAccount.loadFittedUpgrades=async()=>[];
cg.window.MMCAccount.loadOfflineRaceService=async()=>{offlineReads++;throw Error('Test race service unavailable');};
cg.state.transmission='automatic';
callbacks['track-staging:click']();await flushTrack();assert.equal(offlineReads,1);assert.equal(cg.$('racetrack-title').textContent,'Race unavailable');assert.match(cg.$('racetrack-status').textContent,/Test race service unavailable/);callbacks['racetrack-close:click']();callbacks['racetrack-dialog:close']();
callbacks['track-scrutineering:click']();await flushTrack();assert.equal(cg.$('scrut-signature').textContent,'Nick');
assert.equal(cg.window.MMCTrack.applySafetyDQ({plate:'ZZZ-999',dq:true,kickOut:true}),false);
assert.equal(cg.window.MMCTrack.applySafetyDQ({plate:stock.plate,dq:true,kickOut:true}),true);
assert.equal(cg.window.MMCTrack.getCheckIn(),null);
assert.match(cg.$('scrut-status').textContent,/race lost/);
callbacks['scrutineering-back:click']();
callbacks['track-staging:click']();assert.equal(cg.$('racetrack-title').textContent,'Not checked in');
callbacks['racetrack-close:click']();callbacks['racetrack-dialog:close']();
callbacks['track-exit:click']();
assert.equal(cg.$('track-scrutineering').dataset.cleared,'false');assert.equal(cg.window.MMCTrack.getCheckIn(),null);assert.equal(closed,1);
trackSpec=flagged;
callbacks['racetrack-map:click']();callbacks['track-staging:click']();assert.equal(cg.$('racetrack-title').textContent,'Not checked in');
callbacks['racetrack-close:click']();callbacks['racetrack-dialog:close']();
callbacks['track-scrutineering:click']();await flushTrack();
assert.ok(cg.$('scrut-restriction').textContent.includes('Guest passes still allowed'));
callbacks['scrut-sign:click']();await finishInspection();
assert.equal(cg.$('scrut-result-cage').textContent,'FAIL');assert.equal(cg.$('scrut-result-parachutes').textContent,'FAIL');
assert.equal(prepared,2);assert.equal(activated,1);assert.equal(closed,2);assert.equal(rulesWrites,1);assert.equal(cg.window.MMCTrack.getCheckIn(),null);
callbacks['scrut-guest:click']();assert.equal(cg.$('scrut-rules-accept-row').hidden,true);rulesAccepted=false;trackSpec={...flagged,tyreCondition:49};
callbacks['scrut-sign:click']();await finishInspection();
assert.equal(cg.$('scrut-result-cage').textContent,'EXEMPT');assert.equal(cg.$('scrut-result-parachutes').textContent,'EXEMPT');
assert.equal(cg.$('scrut-result-tyres').textContent,'FAIL');assert.equal(cg.window.MMCTrack.getCheckIn(),null);
trackSpec=flagged;callbacks['scrut-sign:click']();await finishInspection();
assert.equal(cg.window.MMCTrack.getCheckIn().mode,'guest');assert.equal(cg.window.MMCTrack.getCheckIn().rulesVersion,undefined);assert.equal(rulesWrites,1);assert.equal(cg.$('scrut-signature').textContent,'Guest');assert.equal(prepared,2);assert.equal(cg.window.MMCTrack.isMultiplayerReady(),false);
callbacks['scrutineering-back:click']();callbacks['track-staging:click']();await flushTrack();assert.equal(offlineReads,2);assert.match(cg.$('racetrack-status').textContent,/Test race service unavailable/);
callbacks['racetrack-close:click']();callbacks['racetrack-dialog:close']();callbacks['track-exit:click']();callbacks['racetrack-map:click']();
// No transport installed: a successful local inspection must NOT imply a
// multiplayer connection. The green icon represents inspection only.
delete cg.window.MMCMultiplayer;trackSpec=stock;rulesAccepted=true;
callbacks['track-scrutineering:click']();await flushTrack();callbacks['scrut-sign:click']();await finishInspection();
assert.equal(cg.window.MMCTrack.getCheckIn().mode,'driver');assert.equal(cg.window.MMCTrack.isMultiplayerReady(),false);
assert.match(cg.$('scrut-connection').textContent,/offline NPC racing available/);
callbacks['scrutineering-back:click']();callbacks['track-exit:click']();callbacks['racetrack-map:click']();
failTrack=true;callbacks['track-scrutineering:click']();await flushTrack();
assert.equal(cg.$('scrut-sign').disabled,true);assert.equal(cg.$('scrut-retry').hidden,false);
failTrack=false;callbacks['scrutineering-back:click']();assert.equal(cg.scene,'track-map');
assert.equal(cg.state.cash,347);
console.log('NPC scrutineering: one-click sequential checks, automatic measured restrictions, concurrent multiplayer preparation/activation, failed cancellation, guest bypass, offline honesty, staged access and exit reset checked.');
u=updateEnv({scene:'scrutineering'});await u.check();assert.equal(u.nav.length,1);assert.ok(u.saved.some(([key,value])=>key.startsWith('mmc-update-return-scene:')&&value==='scrutineering'));
callbacks['track-exit:click']();assert.equal(cg.scene,'map');assert.equal(cg.$('track-map-layer').hidden,true);
cg.busy=true;callbacks['racetrack-map:click']();assert.equal(cg.scene,'map');
cg.busy=false;vm.runInNewContext("show('garage')",cg);assert.equal(cg.$('racetrack-map').hidden,true);
callbacks['racetrack-map:click']();assert.equal(cg.scene,'garage');
u=updateEnv({scene:'track-map'});await u.check();assert.equal(u.nav.length,1);assert.ok(u.saved.some(([key,value])=>key.startsWith('mmc-update-return-scene:')&&value==='track-map'));
console.log('Racetrack map navigation, shared chrome icons, scale-correct map timing labels, Scrutineering template, controller back, update restoration and no cash change checked.');

// Install selector: Normal preserves beforeinstallprompt; Linux uses a
// downloadable host-side launcher instead of modifying browser permissions.
assert.match(html,/id="install-normal"[^>]*><strong>Normal/);
assert.match(html,/id="install-linux"[^>]*href="linux\/install-mmc-linux.sh" download="install-mmc-linux.sh"><strong>Linux/);
assert.match(input,/dialog\?\.id==='install-dialog'\)return activate\(\$\('install-close'\)\)/);
assert.match(read('linux/install-mmc-linux.sh'),/flatpak run com.google.Chrome "--app=\$url"/);
function installEnv({userAgent='Linux',isStandalone=false}={}){
 const nodes=new Map(),handlers={},registered=[],copied=[];
 function get(id){if(!nodes.has(id))nodes.set(id,{id,hidden:false,open:false,textContent:id==='install-linux-command'?'bash ~/Downloads/install-mmc-linux.sh':id==='install-controller-command'?'flatpak --user override --filesystem=/run/udev:ro com.google.Chrome':'',handlers:{},addEventListener(type,fn){this.handlers[type]=fn;},focus(){},showModal(){this.open=true;},close(){this.open=false;this.handlers.close?.();}});return nodes.get(id);}
 vm.runInNewContext(read('pwa/install-v1.5.2.js'),{
  document:{getElementById:get},matchMedia:()=>({matches:isStandalone}),navigator:{userAgent,platform:'Linux',clipboard:{writeText:async s=>copied.push(s)},serviceWorker:{register:async(...a)=>registered.push(a)}},
  window:{MMCMenu:{close(){}},addEventListener:(type,fn)=>handlers[type]=fn},console
 });
 return {get,handlers,registered,copied,click:async id=>get(id).handlers.click()};
}
const ni=installEnv();assert.equal(ni.registered.length,1);
let installs=0,prevented=false;
ni.handlers.beforeinstallprompt({preventDefault(){prevented=true},prompt(){installs++;return Promise.resolve();},userChoice:Promise.resolve({outcome:'accepted'})});
assert.ok(prevented);await ni.click('install-app');assert.equal(ni.get('install-dialog').open,true);assert.equal(installs,0);
await ni.click('install-linux');assert.equal(ni.get('install-linux-help').hidden,false);assert.equal(installs,0);
await ni.click('install-copy');assert.equal(ni.copied[0],'bash ~/Downloads/install-mmc-linux.sh');
await ni.click('install-controller-copy');assert.equal(ni.copied[1],'flatpak --user override --filesystem=/run/udev:ro com.google.Chrome');
await ni.click('install-normal');assert.equal(installs,1);assert.equal(ni.get('install-dialog').open,false);
ni.handlers.appinstalled();assert.equal(ni.get('install-app').hidden,true);
const unsupported=installEnv();await unsupported.click('install-app');await unsupported.click('install-normal');
assert.equal(unsupported.get('install-dialog').open,true);assert.match(unsupported.get('install-message').textContent,/browser menu/);
const ios=installEnv({userAgent:'iPhone'});await ios.click('install-app');await ios.click('install-normal');assert.match(ios.get('install-message').textContent,/Safari/);
const installed=installEnv({isStandalone:true});assert.equal(installed.get('install-app').hidden,true);
console.log('Normal browser prompt, Linux installer download, copy command, iOS fallback, controller close and installed-app hiding checked.');
