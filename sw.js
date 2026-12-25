// Keeps the page on this computer, so that it opens without the internet. Written by tools/app.mjs, not by hand.
// A new version is fetched quietly and is there the next time loopjar is opened.
const NOW = 'loopjar-db5e40d707f1';
const FILES = [
  "index.html",
  "style.css",
  "app.webmanifest",
  "icons/180.png",
  "icons/192.png",
  "icons/512.png",
  "icons/512-full.png",
  "skills/loopjar/core/css.js",
  "skills/loopjar/core/smil.js",
  "skills/loopjar/core/rhythm.js",
  "skills/loopjar/core/svg.js",
  "skills/loopjar/core/scroll.js",
  "skills/loopjar/core/page.js",
  "skills/loopjar/core/paint.js",
  "skills/loopjar/core/mp4.js",
  "skills/loopjar/core/video.js",
  "skills/loopjar/core/h264.js",
  "skills/loopjar/core/zip.js",
  "skills/loopjar/core/pptx.js",
  "skills/loopjar/core/gif.js",
  "skills/loopjar/core/jar.js",
  "src/words.js",
  "src/example.js",
  "src/app.js"
];
self.addEventListener('install', e => e.waitUntil(caches.open(NOW).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('loopjar-') && k !== NOW).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), home = new URL('./', self.registration.scope); if (e.request.method !== 'GET' || u.origin !== home.origin) return;
  const want = u.pathname === home.pathname ? new URL('index.html', home).href : u.origin + u.pathname;
  if (FILES.some(f => new URL(f, home).href === want)) e.respondWith(caches.open(NOW).then(c => c.match(want)).then(kept => kept || fetch(e.request)));
});
