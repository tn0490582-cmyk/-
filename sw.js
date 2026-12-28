const C='kyububato-v13',F=['./','index.html','manifest.webmanifest','cubes.webp','x.js','pvp.js','admin.js'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F)))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('kyububato-')&&n!==C).map(n=>caches.delete(n))))));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).pathname.includes('/api/')||e.request.url.endsWith('.mp3'))return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(c=>{const n=fetch(e.request).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(k=>k.put(e.request,x))}return r});if(c){e.waitUntil(n.catch(()=>{}));return c}return n}))});
