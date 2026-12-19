'use strict';
importScripts('pwa/race-cache-v1.13.10.js');
const scope=self.registration.scope;
const href=path=>new URL(path,scope).href;
const notice=href('pwa/offline.html'),entry=href(MMC_RACE_FILES[0]);
const legacy='mmc-pwa-offline-v1.1.0',prefix='mmc-races|'+scope+'|';
const index=()=>caches.open(prefix+'index');
const active=href('pwa/.active-races');
const files=new Set(MMC_RACE_FILES.map(href));
const pin=id=>href('pwa/.racing-client/'+encodeURIComponent(id));
const readers=new Map();
let pending;

self.addEventListener('install',event=>event.waitUntil(
 caches.open(legacy).then(cache=>cache.add(notice)).then(()=>self.skipWaiting())
));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

// A single pointer publishes a complete download. A partial pack is never
// used, including when another tab is opening the race menu during an update.
async function selected(key=active){
 const response=await (await index()).match(key);
 return response&&response.json();
}
async function prune(){
 const meta=await index(),keep=new Set([prefix+'index',(await selected())?.name]);
 const clients=await self.clients.matchAll({type:'all',includeUncontrolled:true});
 const live=new Set(clients.map(c=>pin(c.id)));
 for(const id of readers.keys())if(!live.has(pin(id)))readers.delete(id);
 for(const request of await meta.keys()){
  if(request.url===active)continue;
  if(live.has(request.url))keep.add((await selected(request))?.name);
  else await meta.delete(request);
 }
 for(const key of await caches.keys())if(key.startsWith(prefix+'pack-')&&!keep.has(key))await caches.delete(key);
}
const contentTypes={html:'text/html',css:'text/css',webp:'image/webp',png:'image/png',js:'javascript',mjs:'javascript'};
async function download(){
 const previous=await selected();
 if(previous?.entry===entry){
  const saved=new Set((await (await caches.open(previous.name)).keys()).map(r=>r.url));
  if([...files].every(url=>saved.has(url))){
   await prune().catch(()=>{});
   return;
  }
 }
 const pack={entry,name:prefix+'pack-'+crypto.randomUUID()};
 const cache=await caches.open(pack.name),queue=[...files];
 let failed;
 async function next(){
  while(queue.length&&!failed){
   const url=queue.pop();
   try{
    const response=await fetch(url,{cache:'no-store',credentials:'omit',mode:'same-origin',redirect:'error'});
    const type=response.headers.get('Content-Type')?.toLowerCase().split(';')[0];
    if(response.status!==200||response.headers.get('Content-Length')==='0'||!type?.includes(contentTypes[url.split('.').pop()]))
     throw Error('Missing or invalid racing file '+url.slice(scope.length));
    await cache.put(url,response);
   }catch(error){failed=error}
  }
 }
 try{
  await Promise.all(Array.from({length:6},next));
  if(failed)throw failed;
  await (await index()).put(active,Response.json(pack));
 }catch(error){
  await caches.delete(pack.name);
  throw error;
 }
 // Preserve the assets of any previous release still racing in another tab.
 await prune().catch(()=>{});
}
self.addEventListener('message',event=>{
 const port=event.ports[0];
 if(event.data?.type!=='MMC_CACHE_RACES'||!port)return;
 if(event.data.version&&event.data.version!==MMC_RACE_VERSION){
  port.postMessage({ok:false,versionMismatch:true,error:'Game updated. Reopen before saving offline races.'});return;
 }
 pending??=download().finally(()=>{pending=null});
 event.waitUntil(pending.then(()=>port.postMessage({ok:true}),error=>port.postMessage({ok:false,error:error.message||'Racing download failed.'})));
});

// Pin the menu and its worker to one pack, even across service worker restarts.
// The stored IDs are browser client IDs and never include player data.
async function bind(event,pack){
 const id=event.resultingClientId;
 if(!id)return;
 readers.set(id,pack);
 await (await index()).put(pin(id),Response.json(pack)).catch(()=>{});
}
async function menu(event,pack){
 if(!pack)return;
 const page=await caches.match(pack.entry,{cacheName:pack.name});
 if(page)await bind(event,pack);
 return page;
}
async function navigate(event,explicit){
 if(explicit){
  const pack=await selected();
  if(pack?.entry===explicit){
   const page=await menu(event,pack);
   if(page)return page;
  }
 }
 try{return await fetch(event.request)}
 catch{
  return await menu(event,await selected())||await caches.match(notice,{cacheName:legacy})||Response.error();
 }
}
async function resource(event){
 const {request,clientId}=event;
 let pack=readers.get(clientId);
 if(pack===undefined&&clientId){
  pack=await selected(pin(clientId)).catch(()=>null)||null;
  readers.set(clientId,pack);
 }
 if(pack){
  const response=await caches.match(request.url,{cacheName:pack.name});
  if(response){
   if(request.destination==='worker')await bind(event,pack);
   return response;
  }
 }
 // Some engines omit client IDs on module worker requests. Only the
 // explicitly listed static resources can be served on network failure.
 try{return await fetch(request)}
 catch{
  const backup=pack||await selected();
  return backup&&await caches.match(request.url,{cacheName:backup.name})||Response.error();
 }
}
self.addEventListener('fetch',event=>{
 const {request}=event,url=request.url;
 if(request.method!=='GET'||!url.startsWith(scope))return;
 const path=url.slice(scope.length).split('?')[0];
 if(request.mode==='navigate'){
  const explicit=/^offline-racing-v[\d.]+\.html$/.test(path);
  if(explicit||path===''||path==='index.html')event.respondWith(navigate(event,explicit?href(path):null));
  return;
 }
 if(!files.has(url)&&!/^graphics-overhaul\/physics\/[\w.-]+\.(?:mjs|css)$/.test(path)&&
    !/^pwa\/(?:device-ledger|local-racing|offline-racing)-v[\d.]+\.mjs$/.test(path))return;
 event.respondWith(resource(event));
});
