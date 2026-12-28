const CACHE="senkumulti-v22",ASSETS=[".","index.html","style.css","app.js","manifest.webmanifest","icon.svg","splash-senku.webp","logo-kerajaan.webp"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys()
 .then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))
 .then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(u.pathname.startsWith("/api/")||u.pathname.endsWith("/version.json")||u.pathname.endsWith(".apk"))return;
 const shell=e.request.mode==="navigate"||["document","script","style","manifest"].includes(e.request.destination)
   ||/\.(html|js|css|webmanifest)$/.test(u.pathname)||u.pathname.endsWith("/");
 if(shell){ // shell: jaringan dulu supaya update langsung terpakai, cache hanya cadangan offline
  e.respondWith(fetch(e.request).then(r=>{
   if(r&&r.ok){const copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy))}
   return r;
  }).catch(()=>caches.match(e.request).then(r=>r||caches.match("index.html"))));
  return;
 }
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
