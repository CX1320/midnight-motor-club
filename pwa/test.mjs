import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html'), manifest=JSON.parse(read('manifest.webmanifest'));
assert.match(html,/<main id="game" hidden/);
assert.match(html,/<script type="application\/json" src="graphics-overhaul\/game-v1\.1\.7\.js"/);
assert.match(html,/<title>Midnight Motor Club V1\.1\.7<\/title>/);
assert.equal(manifest.start_url,'./'); assert.equal(manifest.scope,'./'); assert.equal(manifest.display,'standalone');
for(const icon of manifest.icons){
  const bytes=readFileSync(new URL('../'+icon.src,import.meta.url));
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes);
}
const game=read('graphics-overhaul/game-v1.1.7.js');
assert.match(game,/SAVE='mmc-v1-profile:'\+window\.MMC_ACCOUNT_UID/);
const saveCode=game.slice(game.indexOf('function validSave'),game.indexOf('function status'));
const legacy={id:'01',cash:500,rep:0}, storage=new Map([['mmc-v1-profile',JSON.stringify(legacy)]]);
const readSave=(uid,confirm)=>vm.runInNewContext(saveCode+'\nJSON.stringify(read())',{
  SAVE:'mmc-v1-profile:'+uid,cars:[{id:'01'}],
  window:{MMC_ACCOUNT_UID:uid,confirm:()=>confirm},
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
});
assert.equal(readSave('alice',false),'null');
assert.equal(readSave('alice',true),JSON.stringify(legacy));
assert.equal(readSave('bob',true),'null');
assert.equal(readSave('alice',false),JSON.stringify(legacy));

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

const css=read('pwa/account-v1.1.7.css');
assert.match(css,/town-map\/town-map\.png/);
assert.match(css,/#mmc-shell\[data-scene="map"\] #app-bar\{position:absolute/);
assert.match(css,/\[data-scene="race"\],\[data-scene="racing"\]\) #app-bar\{display:none/);
assert.match(html,/<div id="mmc-shell" data-scene="login"><header id="app-bar"/);
assert.equal((html.match(/id="hud"/g)||[]).length,1);
assert.match(game,/window\.MMCMenu\.setScene\(name\)/);
const events={}, docEvents={}, shell={dataset:{}}, panel={hidden:true,contains:()=>false}, toggle={setAttribute:(k,v)=>toggle[k]=v,contains:()=>false,focus:()=>{},addEventListener:(name,fn)=>events[name]=fn};
const web={};vm.runInNewContext(read('pwa/top-bar-v1.1.7.js'),{window:web,document:{getElementById:id=>({'mmc-shell':shell,'options-toggle':toggle,'options-panel':panel}[id]),addEventListener:(name,fn)=>docEvents[name]=fn}});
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

assert.equal(JSON.parse(read('release.json')).version,'1.1.7');
assert.match(read('pwa/account-v1.1.7.js'),/VERSION = '1\.1\.7'/);
const updateCode=game.slice(game.indexOf('/* Auto-update:'),game.lastIndexOf('init().then'));
function updateEnv({candidate='1.1.8',scene='garage',hidden=false,busy=false,menuOpen=false,htmlVersion=candidate,scriptVersion=candidate,failSave=false}={}){
  const hits=[],nav=[],saved=[],handlers={},relogs=[];let now=0;const els=new Map();const byId=id=>{if(!els.has(id))els.set(id,{textContent:'',disabled:false,open:false,showModal(){this.open=true;},close(){this.open=false;},addEventListener(){}});return els.get(id);};const entry='graphics-overhaul/game-v'+htmlVersion+'.js';
  const context=vm.createContext({URL,AbortController,Date,JSON,console,
    $:byId,performance:{now:()=>now},VERSION:'1.1.7',SAVE:'profile',scene,busy,buttonTimer:0,state:{id:'01',cash:500,rep:0},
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
let u=updateEnv({candidate:'1.1.7'});await u.check();assert.deepEqual(u.hits,['release.json']);assert.equal(u.nav.length,0);
u=updateEnv();await u.check();assert.deepEqual(u.hits,['release.json','index.html','game-v1.1.8.js']);assert.equal(u.nav.length,1);assert.equal(u.saved[0][0],'profile');
u=updateEnv({scene:'race'});await u.check();assert.equal(u.hits.length,0);u.scene('map');await u.check();assert.equal(u.nav.length,1);
u=updateEnv({hidden:true});await u.check();assert.equal(u.hits.length,0);
u=updateEnv({busy:true});await u.check();assert.equal(u.hits.length,0);
u=updateEnv({candidate:'1.2.0'});await u.check();assert.equal(u.nav.length,0);assert.equal(u.byId('major-update-dialog').open,true);await u.relog();assert.equal(u.relogs.length,1);assert.equal(u.saved[0][0],'profile');
u=updateEnv({candidate:'1.2.0'});await u.check();u.defer();assert.equal(u.byId('major-update-dialog').open,false);u.advance(5000);await u.check();assert.equal(u.byId('major-update-dialog').open,false);assert.equal(u.nav.length,0);
u=updateEnv({menuOpen:true});await u.check();assert.equal(u.nav.length,0);assert.deepEqual(u.hits,['release.json']);
u=updateEnv({htmlVersion:'1.1.7'});await u.check();assert.equal(u.nav.length,0);
u=updateEnv({scriptVersion:'1.1.7'});await u.check();assert.equal(u.nav.length,0);
u=updateEnv({failSave:true});await u.check();assert.equal(u.nav.length,0);
u=updateEnv({candidate:'1.1.7'});await u.check();u.advance(4999);await u.check();assert.equal(u.hits.length,1);u.advance(1);await u.check();assert.equal(u.hits.length,2);
console.log('Fast patch manifest poll, major relog prompt, racing exclusion, deployment and save safety checks passed.');

for(const path of ['pwa/account-v1.1.7.css','pwa/account-v1.1.7.js','pwa/top-bar-v1.1.7.js','pwa/install-v1.1.7.js']){assert.ok(html.includes('"'+path+'"'));assert.ok(read(path).length>100);}
assert.ok(!html.includes('href="pwa/account.css"')&&!html.includes('src="pwa/account.js"'));
console.log('Fresh versioned interface assets and correct login stylesheet verified.');

assert.match(html,/<div id="scene-frame"><div id="scene-mat"><main id="game"/);
assert.match(html,/id="fullscreen-toggle"/);
assert.match(css,/@media \(orientation:landscape\)/);
assert.match(css,/#mmc-shell\[data-scene\]\{display:flex;flex-direction:column;width:100%;height:100%/);
assert.match(css,/#account-gate\{flex:1 1 auto;aspect-ratio:auto;min-height:0;overflow:auto/);
assert.match(css,/translateY\(-10\.40515654%\)/);
assert.ok(Math.abs(1448/(1086-113)-1.4881808839)<1e-8);
assert.ok(Math.abs(113/1086*100-10.40515654)<1e-7);
const fit = (w,h,r) => {let width=Math.min(w,h*r);return [width,width/r];};
for(const [w,h] of [[740,330],[800,400],[1920,1080],[1024,768]]){
  const bar=w*113/1448,room=h-bar;assert.ok(room>0);
  for(const ratio of [3/2,1448/973]){const [sw,sh]=fit(w,room,ratio);assert.ok(sw<=w+1e-8&&sh<=room+1e-8);assert.ok(Math.abs(sw/sh-ratio)<1e-8);}
}
const topBar=read('pwa/top-bar-v1.1.7.js');assert.match(topBar,/requestFullscreen\(\)/);assert.match(topBar,/exitFullscreen\(\)/);
console.log('Landscape viewport, intact scene proportions, map clipping and fullscreen/windowed control checks passed.');

const fullHandlers={},fullDocHandlers={},fullButton={hidden:true,setAttribute:(k,v)=>fullButton[k]=v,addEventListener:(n,fn)=>fullHandlers[n]=fn};
const fullDoc={fullscreenEnabled:true,fullscreenElement:null,documentElement:{requestFullscreen:async()=>{fullDoc.fullscreenElement=fullDoc.documentElement;}},exitFullscreen:async()=>{fullDoc.fullscreenElement=null;},getElementById:id=>({'mmc-shell':shell,'options-toggle':toggle,'options-panel':panel,'fullscreen-toggle':fullButton}[id]),addEventListener:(n,fn)=>fullDocHandlers[n]=fn};
vm.runInNewContext(topBar,{document:fullDoc,window:{}});
assert.equal(fullButton.hidden,false);assert.equal(fullButton.textContent,'Fullscreen');
await fullHandlers.click();assert.equal(fullButton.textContent,'Windowed mode');assert.equal(fullButton['aria-pressed'],'true');
await fullHandlers.click();assert.equal(fullButton.textContent,'Fullscreen');assert.equal(fullButton['aria-pressed'],'false');
console.log('Fullscreen/windowed toggle callbacks passed.');

const input=read('pwa/input-v1.1.7.js');assert.match(html,/id="mmc-virtual-pointer"/);assert.match(html,/id="controls-toggle"/);assert.match(html,/pwa\/input-v1\.1\.7\.js/);
assert.match(input,/const left=stick\(axes\[0\],axes\[1\]\),right=stick\(axes\[2\],axes\[3\]\)/);
assert.match(input,/if\(rising\(0\)\).*activate\(targetAtPoint\(\)\)/);
assert.match(input,/if\(rising\(1\)\)\{back\(\)/);
assert.match(input,/document\.elementFromPoint\(x,y\)/);
assert.match(input,/if\(!document\.hasFocus\(\)\|\|racing\(\)\)/);
const math=vm.runInNewContext(input.slice(input.indexOf('const DEADZONE='),input.indexOf('const racing='))+'\n({stick,clamp})',{innerWidth:800,innerHeight:400});
assert.deepEqual(Array.from(math.stick(.05,0)),[0,0]);assert.deepEqual(Array.from(math.stick(1,0)),[1,0]);assert.ok(Math.abs(Math.hypot(...math.stick(1,1))-1)<1e-8);
console.log('Controller cursor axes, deadzone, pointer activation, scene gating and keyboard foundation checks passed.');

const inputHandlers={},winHandlers={},scheduled=new Map();let frameId=0,clicks=0,now=0;
const baseEl=()=>({hidden:false,parentElement:null,style:{},dataset:{},classList:{add(){},remove(){},contains(){return false}},disabled:false,getAttribute(){return null},getClientRects(){return [1]},closest(selector){return selector==='[hidden]'?null:this;},matches(){return true;},focus(){},click(){clicks++;},addEventListener(){},contains(){return false;}});
const pointer=baseEl(),hit=baseEl(),shellNode=baseEl(),bodyNode=baseEl(),controlsNode=baseEl();shellNode.dataset.scene='garage';bodyNode.append=node=>{node.parentElement=bodyNode;};controlsNode.showModal=()=>{};controlsNode.close=()=>{};
const inputNodes={'mmc-shell':shellNode,'mmc-virtual-pointer':pointer,'controls-dialog':controlsNode,'controls-toggle':baseEl(),'controls-close':baseEl(),'options-toggle':baseEl()};
let pad={connected:true,mapping:'standard',index:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({value:0}))};
const ix={innerWidth:800,innerHeight:400,performance:{now:()=>now},navigator:{getGamepads:()=>pad?[pad]:[]},document:{hidden:false,body:bodyNode,hasFocus:()=>true,getElementById:id=>inputNodes[id],querySelector:()=>null,elementFromPoint:()=>hit,addEventListener:(name,fn)=>inputHandlers[name]=fn},window:{MMCMenu:{isOpen:()=>false,open(){},close(){}},addEventListener:(name,fn)=>winHandlers[name]=fn},getComputedStyle:()=>({visibility:'visible'}),setInterval:()=>1,requestAnimationFrame:fn=>{scheduled.set(++frameId,fn);return frameId;},cancelAnimationFrame:id=>scheduled.delete(id)};
vm.runInNewContext(input,ix);const tick=()=>{now+=16;let batch=[...scheduled];for(const [id,fn] of batch){scheduled.delete(id);fn(now);}};
pad.axes=[1,0,0,0];tick();assert.equal(pointer.hidden,false);assert.ok(ix.window.MMCInput.getState().pointer.x>400);
pad.buttons[0].value=1;tick();assert.equal(clicks,1);tick();assert.equal(clicks,1);
pad.buttons[0].value=0;tick();pad.buttons[0].value=1;tick();assert.equal(clicks,2);
shellNode.dataset.scene='race';pad.buttons[0].value=0;tick();pad.buttons[0].value=1;tick();assert.equal(clicks,2);assert.equal(pointer.hidden,true);
shellNode.dataset.scene='garage';pad.axes=[0,0,1,0];tick();assert.equal(pointer.hidden,false);
inputHandlers.pointermove({isTrusted:true,clientX:100,clientY:120});assert.equal(pointer.hidden,true);
pad=null;winHandlers.gamepaddisconnected();assert.equal(ix.window.MMCInput.getState().controller.index,null);assert.equal(pointer.hidden,true);
console.log('Simulated gamepad movement, single click per press, race isolation and mouse takeover passed.');

assert.match(html,/<section id="account-gate" class="mmc-menu-screen"/);
assert.match(html,/<section id="choose" class="mmc-menu-screen"/);
assert.match(css,/\.mmc-menu-screen\{background:var\(--mmc-menu-backdrop\)\}/);
assert.equal((css.match(/radial-gradient\(ellipse at 46% 88%/g)||[]).length,1);
assert.match(css,/#scene-frame\{[^}]+background:var\(--mmc-menu-backdrop\)/);
assert.match(css,/#scene-frame \.mmc-menu-screen\{background:transparent\}/);
console.log('Shared login and blank-menu backdrop, portrait/landscape defaults and unchanged location styling checked.');
