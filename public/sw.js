/* Keeps the app shell available offline. Pages and scripts: network first, saved copy as fallback. */
const CACHE='mf-2.9.13';
const SHELL=['/','/app.css','/js/cloud.js','/js/core.js','/js/sync.js','/js/auth.js','/js/views.js','/js/forms.js','/js/features.js','/js/auto.js','/js/statement.js','/js/collect.js','/js/slip.js','/js/extras.js','/js/extras2.js','/js/extras3.js','/js/extras4.js','/js/extras5.js','/js/extras6.js','/js/extras7.js','/js/extras8.js','/js/extras9.js','/js/qr.js','/js/jsqr.js','/k.html','/js/k.js','/js/data.js','/js/main.js','/fonts/hanken.woff2','/fonts/bricolage.woff2','/icons/icon.svg','/manifest.webmanifest'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==CACHE).map(x=>caches.delete(x)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/__/')||u.pathname.startsWith('/google'))return;
 const key=e.request.mode==='navigate'?'/':u.pathname;
 const saved=()=>caches.match(key).then(r=>r||Response.error());
 e.respondWith((async()=>{
  /* a slow connection falls back to the saved copy after 4 seconds */
  const net=fetch(e.request).then(r=>{if(r.ok&&r.type==='basic'){const c=r.clone();caches.open(CACHE).then(x=>x.put(key,c));}return r;});
  const slow=new Promise(r=>setTimeout(r,4000)).then(()=>caches.match(key)).then(r=>r||net);
  try{return await Promise.race([net,slow]);}catch(_){return saved();}
 })());
});
