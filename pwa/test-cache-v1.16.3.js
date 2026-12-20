'use strict';
const scope=self.registration.scope,href=path=>new URL(path,scope).href;
const prefix='mmc-device|'+scope+'|',meta=prefix+'index',active=href('pwa/.active-game');
const current={name:prefix+'pack-'+MMC_TEST_VERSION,version:MMC_TEST_VERSION,entry:href('index.html')};
const files=new Set(MMC_TEST_FILES.map(href));
const pin=id=>href('pwa/.game-client/'+encodeURIComponent(id));
const readers=new Map();
let pending;

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

// Only a completed download becomes the offline start page. Keep partial
// downloads separate so reconnecting after a dropped connection resumes them.
async function selected(key=active,cacheName=meta){
 const response=await caches.match(key,{cacheName});
 return response&&response.json();
}
async function missing(){
 if(!await caches.has(current.name))return [...files];
 const saved=new Set((await (await caches.open(current.name)).keys()).map(r=>r.url));
 return [...files].filter(url=>!saved.has(url));
}
async function status(){
 const ready=(await selected())?.name===current.name&&!(await missing()).length;
 return {ok:true,version:current.version,ready,enabled:ready};
}
async function prune(){
 const index=await caches.open(meta),keep=new Set([current.name]);
 const live=new Set((await self.clients.matchAll({type:'all',includeUncontrolled:true})).map(c=>pin(c.id)));
 for(const id of readers.keys())if(!live.has(pin(id)))readers.delete(id);
 for(const key of await index.keys()){
  if(key.url===active)continue;
  if(live.has(key.url))keep.add((await selected(key))?.name);
  else await index.delete(key);
 }
 for(const name of await caches.keys())if(name.startsWith(prefix+'pack-')&&!keep.has(name))await caches.delete(name);
}

const types={mp3:'audio/mpeg',js:'javascript',mjs:'javascript',css:'text/css',html:'text/html',png:'image/png',webp:'image/webp',woff:'woff',woff2:'woff'};
async function downloadFile(cache,url){
 const response=await fetch(url,{cache:'no-store',credentials:'omit',mode:'same-origin',redirect:'error'});
 const type=(response.headers.get('Content-Type')||'').toLowerCase().split(';')[0];
 const ext=url.split('.').pop(),length=response.headers.get('Content-Length');
 const invalid=()=>Error('Missing or invalid game file '+url.slice(scope.length));
 if(response.status!==200||length==='0'||(!length&&!(await response.clone().blob()).size))throw invalid();
 if(ext==='webmanifest'){
  if(!Array.isArray((await response.clone().json()).icons))throw invalid();
 }else if(!type.includes(types[ext])&&!(ext.startsWith('woff')&&type==='application/octet-stream'))throw invalid();
 if(url===current.entry){
  const html=await response.clone().text();
  if(!html.includes('pwa/account-v'+current.version+'.js')||!html.includes('graphics-overhaul/game-v'+current.version+'.js'))throw invalid();
 }
 await cache.put(url,response);
}
async function download(){
 const queue=await missing(),cache=await caches.open(current.name);
 let failed;
 async function next(){
  while(queue.length&&!failed){
   try{await downloadFile(cache,queue.pop())}catch(error){failed=error}
  }
 }
 await Promise.all(Array.from({length:6},next));
 if(failed)throw failed;
 if((await missing()).length)throw Error('Game files incomplete. Check free space and reconnect.');
 await (await caches.open(meta)).put(active,Response.json(current));
 await prune().catch(()=>{});
 return {ok:true,version:current.version,ready:true,enabled:true};
}
self.addEventListener('message',event=>{
 const port=event.ports[0],{type,version}=event.data||{};
 if(!port||!event.source?.url?.startsWith(scope)||!['MMC_TEST_STATUS','MMC_CACHE_TEST','MMC_CACHE_RACES'].includes(type))return;
 if(type==='MMC_CACHE_RACES'||version!==current.version){
  port.postMessage({ok:false,versionMismatch:true,error:'Game updated. Reopen to save the current game offline.'});
  return;
 }
 const task=type==='MMC_TEST_STATUS'?status():(pending??=download().finally(()=>{pending=null}));
 event.waitUntil(task.then(result=>port.postMessage(result),error=>port.postMessage({ok:false,error:error.message||'Game download failed.'})));
});

// Bind a document and its module workers to the same pack across worker
// restarts. The only IDs stored here are browser-assigned client IDs.
async function bind(event,pack){
 const id=event.resultingClientId;
 if(!id)return;
 readers.set(id,pack);
 await caches.open(meta).then(cache=>cache.put(pin(id),Response.json(pack))).catch(()=>{});
}
async function reader(id){
 if(!id)return;
 if(readers.has(id))return readers.get(id);
 // Keep already-running legacy races alive. No new navigation or game
 // download can select an old racing pack or access an old career.
 const pack=await selected(pin(id))||await selected(href('pwa/.racing-client/'+encodeURIComponent(id)),'mmc-races|'+scope+'|index');
 readers.set(id,pack||null);
 return pack;
}
async function navigate(event){
 try{return await fetch(event.request)}
 catch{
  const pack=await selected().catch(()=>null);
  if(pack){
   const page=await caches.match(pack.entry,{cacheName:pack.name});
   if(page){await bind(event,pack);return page}
  }
  return new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Midnight Motor Club</title>'+
   '<body style="background:#111923;color:white;font:18px system-ui;padding:8vw"><h1>Midnight Motor Club</h1>'+
   '<p>Connect once to finish saving the game for offline play.</p><button onclick="location.reload()">Try again</button>',
   {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
 }
}
async function resource(event){
 const {request,clientId}=event;
 const pack=await reader(clientId).catch(()=>null);
 if(pack){
  const response=await caches.match(request.url,{cacheName:pack.name});
  if(response){
   if(request.destination==='worker')await bind(event,pack);
   return response;
  }
 }
 try{return await fetch(request)}
 catch{
  // An online session may lose connection just before loading a lazy menu.
  const backup=files.has(request.url)&&await selected();
  const response=backup&&await caches.match(request.url,{cacheName:backup.name});
  if(response&&request.destination==='worker')await bind(event,backup);
  return response||Response.error();
 }
}
self.addEventListener('fetch',event=>{
 const {request}=event,url=request.url;
 if(request.method!=='GET'||!url.startsWith(scope))return;
 const path=url.slice(scope.length).split('?')[0];
 if(request.mode==='navigate'){
  if(/^offline-racing-v[\d.]+\.html$/.test(path))event.respondWith(Response.redirect(href('index.html?device=1')));
  else if(path===''||path==='index.html')event.respondWith(navigate(event));
  return;
 }
 if(url===current.entry||url.includes('?'))return;
 if(files.has(url)||/^(?:graphics-overhaul\/physics|pwa)\/[\w.-]+\.(?:m?js|css)$/.test(path))event.respondWith(resource(event));
});
