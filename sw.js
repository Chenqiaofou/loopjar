// Keeps the page on this computer, so that it opens without the internet. Written by tools/app.mjs, not by hand.
// A new version is fetched quietly and takes over as soon as all of it is here. The page changes over when there is nothing to lose (src/app.js).
const V = 'e8bd5677c69c', NOW = 'loopjar-' + V, home = new URL('./', self.registration.scope);
const FILES = {
  "index.html": "sha256-pdKhqRoz2MMdm75dz9qX7+UPjrFFN5IINbH1SJzp0aQ=",
  "app.webmanifest": "sha256-19/kfLjGF5iRVFj8tDMFAvEpQnLD8ho7wp8+05AuHno=",
  "icons/180.png": "sha256-3eLYksrKGQ8JZ01ed26UaPBkwfwB7RFgfEwMrMOkaCw=",
  "icons/192.png": "sha256-KZQWGowUXEzOJpne4zcqYq1QYUMMe//q9W4xNvSZw6I=",
  "icons/512.png": "sha256-Y7hdm4gnkb3rfVkAYInitCvpBEcy9otjT91sskM0OZg=",
  "icons/512-full.png": "sha256-hxyhjD0bUmQejq8QOh/5lICzhKLXwdHevvudFqS+wSE=",
  "style.css": "sha256-+bayliN8kLXfdyMDP6DojRNDXAm74him3I4WySJ/aMA=",
  "skills/loopjar/core/css.js": "sha256-Xloo56X3IF/CW82Oeit33imDD2bHlB2u+CBnv8O6DFc=",
  "skills/loopjar/core/smil.js": "sha256-Y1hqbWfao+jqLdOYRscMi0sq1ehGIRSAKgaITiL0tGc=",
  "skills/loopjar/core/rhythm.js": "sha256-qoXg7+euieFsMHJyGIEZIxN7wby3wkZqO+8wg9pA6g4=",
  "skills/loopjar/core/svg.js": "sha256-aVynWD8OpiHhZtRZegBZ4wtEvaMhHwENb129zkGsBEs=",
  "skills/loopjar/core/scroll.js": "sha256-keawoB8k04+QQoNcysf7wx9CoMoI9AqIafg01C8rwPQ=",
  "skills/loopjar/core/page.js": "sha256-rjfu/qwcZDvWR2wHE+PCaGfm5xZFX1P9Hc05zgCP/PU=",
  "skills/loopjar/core/paint.js": "sha256-rPsC/vdP+Um0zo4u1sbFeVQWlMvEtoC7LDif5MEosic=",
  "skills/loopjar/core/mp4.js": "sha256-1oxqQpD5UrEg75yzybnLqBagokIXtioKaMB6g6Az0AE=",
  "skills/loopjar/core/video.js": "sha256-Pmv4s8gf8goG/CqjRv4UO5fTSwelvj3hdY7PLNGu1JM=",
  "skills/loopjar/core/h264.js": "sha256-0sc0PMq2KiYbiFKrjX8FOaMXLZ535ZLFa0h8yx4G1dg=",
  "skills/loopjar/core/zip.js": "sha256-nj8ieZDUWZyi79c2/Msa9j5Ebd5wLpWaI7jnisVmLqU=",
  "skills/loopjar/core/pptx.js": "sha256-Y6i7COcs7JqXiupTo3/tkdNUdStKZ2lD7fDrfsCIWBQ=",
  "skills/loopjar/core/gif.js": "sha256-jVEVFfkkH7uDEbEdXfQMl5L66MyFPMDyiicU9+CpQck=",
  "skills/loopjar/core/jar.js": "sha256-YcjVIPQC/s/IshFCUzx6zJrrMD3/KbfOxod5Ia408/w=",
  "src/words.js": "sha256-Nz6lWFP33CSh8d4tiOF6Nli+5iLb2yCTDrixP2ubxzo=",
  "src/example.js": "sha256-zg5drseLimwWsHh5kagklptwBUKhlxzuE+mZOsB0hb0=",
  "src/app.js": "sha256-hwcPB8BrlsgCqEW83pU/GgUuMAS7O21asWsR6JBWFrw="
};
const names = async () => (await caches.keys()).filter(k => k.startsWith('loopjar-')); // in the order in which they came
// Every file has to be the one that belongs to this version. Right after an upload a server may still hand out old ones: then nothing changes, and the next visit tries again.
self.addEventListener('install', e => e.waitUntil(caches.open(NOW).then(c => c.addAll(Object.entries(FILES).map(([f, integrity]) => new Request(f, { cache: 'reload', integrity })))).then(() => self.skipWaiting(), async no => { await caches.delete(NOW); throw no; })));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// A page asks which version is here. If it is of that version and nobody else is looking, the files of the ones before can go.
self.addEventListener('message', e => {
  if (e.data?.loopjar !== 'which') return; e.source.postMessage({ loopjar: V });
  if (e.data.mine === V) e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async all => { if (all.filter(c => c.url.startsWith(home.href)).length > 1) return; const list = await names(); for (const k of list.slice(0, Math.max(0, list.indexOf(NOW)))) await caches.delete(k); }));
});
// A page gets all of its files from its own version, also when a new one takes over while it is loading. Pages before 0.1.5 do not say which version they are: the oldest one that is left.
async function find(request, file, v) {
  const old = /\.(js|css)$/.test(file) && v !== V, at = new URL(file, home).href;
  for (const k of !old ? [NOW] : v ? ['loopjar-' + v] : [...(await names()).filter(k => k !== NOW), NOW]) { const kept = await caches.match(at, { cacheName: k }); if (kept) return kept; }
  return fetch(request);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== home.origin || !u.pathname.startsWith(home.pathname)) return;
  const file = u.pathname.slice(home.pathname.length) || 'index.html', v = u.searchParams.get('v'); if (FILES[file] || v) e.respondWith(find(e.request, file, v));
});
