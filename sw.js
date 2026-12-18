'use strict';
// Cache only an offline notice, not the account or game. Live updates must never be served stale.
const CACHE='mmc-pwa-offline-v1.1.0';
const offline = new URL('pwa/offline.html',self.registration.scope).href;
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.add(offline)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('mmc-pwa-offline-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url = new URL(event.request.url);
  if(event.request.method!=='GET'||event.request.mode!=='navigate'||!url.href.startsWith(self.registration.scope))return;
  event.respondWith(fetch(event.request).catch(async()=>await caches.match(offline)||Response.error()));
});
