'use strict';
// Retire only the former MMC offline app. No player storage access.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
 const scope = self.registration.scope;
 const prefixes = ['mmc-device|', 'mmc-races|'].map(key => key + scope + '|');
 const names = await caches.keys();
 await Promise.all(names.filter(name => prefixes.some(prefix => name.startsWith(prefix))).map(name => caches.delete(name)));
 await self.registration.unregister();
})()));
