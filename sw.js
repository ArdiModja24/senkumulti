const CACHE="senkumulti-v10",ASSETS=[".","index.html","style.css","app.js","manifest.webmanifest","icon.svg","splash-senku.webp","logo-kerajaan.webp"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);
 if(u.pathname.startsWith("/api/")||u.pathname.endsWith("/version.json")||u.pathname.endsWith(".apk"))return; // API, cek versi & APK update selalu jaringan
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)))});
