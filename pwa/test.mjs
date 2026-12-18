import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('index.html'), manifest=JSON.parse(read('manifest.webmanifest'));
assert.match(html,/<main id="game" hidden/);
assert.match(html,/<script type="application\/json" src="graphics-overhaul\/game-v1\.1\.2\.js"/);
assert.match(html,/<title>Midnight Motor Club V1\.1\.2<\/title>/);
assert.equal(manifest.start_url,'./'); assert.equal(manifest.scope,'./'); assert.equal(manifest.display,'standalone');
for(const icon of manifest.icons){
  const bytes=readFileSync(new URL('../'+icon.src,import.meta.url));
  assert.equal(bytes.subarray(1,4).toString(),'PNG');
  assert.equal(bytes.readUInt32BE(16)+'x'+bytes.readUInt32BE(20),icon.sizes);
}
const game=read('graphics-overhaul/game-v1.1.2.js');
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

const css=read('pwa/account.css');
assert.match(css,/town-map\/town-map\.png/);
assert.match(css,/#mmc-shell\[data-scene="map"\] #app-bar\{position:absolute/);
assert.match(css,/\[data-scene="race"\],\[data-scene="racing"\]\) #app-bar\{display:none/);
assert.match(html,/<div id="mmc-shell" data-scene="login"><header id="app-bar"/);
assert.equal((html.match(/id="hud"/g)||[]).length,1);
assert.match(game,/window\.MMCMenu\.setScene\(name\)/);
const events={}, docEvents={}, shell={dataset:{}}, panel={hidden:true,contains:()=>false}, toggle={setAttribute:(k,v)=>toggle[k]=v,contains:()=>false,focus:()=>{},addEventListener:(name,fn)=>events[name]=fn};
const web={};vm.runInNewContext(read('pwa/top-bar.js'),{window:web,document:{getElementById:id=>({'mmc-shell':shell,'options-toggle':toggle,'options-panel':panel}[id]),addEventListener:(name,fn)=>docEvents[name]=fn}});
events.click();assert.equal(panel.hidden,false);assert.equal(toggle['aria-expanded'],'true');
web.MMCMenu.setScene('map');assert.equal(shell.dataset.scene,'map');assert.equal(panel.hidden,true);
events.click();web.MMCMenu.setScene('race');assert.equal(shell.dataset.scene,'race');assert.equal(web.MMCMenu.isOpen(),false);
events.click();docEvents.keydown({key:'Escape'});assert.equal(panel.hidden,true);
console.log('Shared menu chrome, scene transitions, options and racing exclusion checks passed.');

assert.match(html,/<button id="google-login" type="button" disabled>Sign in with Google<\/button>/);
assert.match(css,/#mmc-shell\[data-scene="login"\] #hud\{visibility:hidden\}/);
assert.match(css,/#account-gate\{[^}]+radial-gradient/);
const loginMarkup=html.slice(html.indexOf('<section id="account-gate"'),html.indexOf('<main id="game"'));
assert.ok(!loginMarkup.includes('<img')&&!loginMarkup.includes('<canvas')&&!loginMarkup.includes('<h1'));
console.log('Clean login backdrop, sign-in control, privacy disclosure and menu bar checks passed.');
