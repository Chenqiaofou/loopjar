// The parts that make the page an app:  node tools/app.mjs          writes sw.js and the version in index.html; run it after every change of a file the page uses
//                                       node tools/app.mjs icons    draws the icons as well (needs Chrome)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ROOT, chrome } from './chrome.mjs';

const WORKER = `// Keeps the page on this computer, so that it opens without the internet. Written by tools/app.mjs, not by hand.
// A new version is fetched quietly and takes over as soon as all of it is here. The page changes over when there is nothing to lose (src/app.js).
const V = '@V@', NOW = 'loopjar-' + V, home = new URL('./', self.registration.scope);
const FILES = @FILES@;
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
  const old = /\\.(js|css)$/.test(file) && v !== V, at = new URL(file, home).href;
  for (const k of !old ? [NOW] : v ? ['loopjar-' + v] : [...(await names()).filter(k => k !== NOW), NOW]) { const kept = await caches.match(at, { cacheName: k }); if (kept) return kept; }
  return fetch(request);
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== home.origin || !u.pathname.startsWith(home.pathname)) return;
  const file = u.pathname.slice(home.pathname.length) || 'index.html', v = u.searchParams.get('v'); if (FILES[file] || v) e.respondWith(find(e.request, file, v));
});
`;

// One version of the page: { v, index, worker }. index.html names it behind every file it asks for. read: a file as a Buffer; the tests make other versions with it.
export function edition(read = f => readFileSync(join(ROOT, f))) {
  const text = f => read(f).toString('utf8').replaceAll('\r\n', '\n'), bare = text('index.html').replace(/(<(?:script src|link rel="stylesheet" href)="[^"?]+)\?v=\w*"/g, '$1"');
  const own = [...bare.matchAll(/<(?:script src|link rel="stylesheet" href)="([^"]+)"/g)].map(m => m[1]), files = ['index.html', 'app.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png', 'icons/512-full.png', ...own];
  const bytes = f => /png$/.test(f) ? read(f) : f === 'index.html' ? bare : text(f), sum = createHash('sha256').update(WORKER); for (const f of files) sum.update(f).update(bytes(f)); const v = sum.digest('hex').slice(0, 12);
  const index = bare.replace(/(<(?:script src|link rel="stylesheet" href)="[^"?]+)"/g, `$1?v=${v}"`), sha = b => 'sha256-' + createHash('sha256').update(b).digest('base64');
  return { v, index, worker: WORKER.replace('@V@', v).replace('@FILES@', JSON.stringify(Object.fromEntries(files.map(f => [f, sha(f === 'index.html' ? index : bytes(f))])), null, 2)) };
}

if (process.argv[1] === import.meta.filename) {
  if (process.argv[2] === 'icons') await chrome(async open => {
    mkdirSync(join(ROOT, 'icons'), { recursive: true });
    const jar = '<rect x="17" y="5" width="30" height="11" rx="4" fill="#2f7cf6"/><path d="M20 18h24c0 5 10 7 10 16v15c0 6-4 10-10 10H20c-6 0-10-4-10-10V34c0-9 10-11 10-16Z" fill="#8fd6f8"/><path d="M24 42c4-7 15-7 19 0-4 7-15 7-19 0Zm0 0-7-6v12Z" fill="#ff7a33"/>';
    // round: a tile with room around it, as on a Mac; full: to the edge, the system cuts its own shape
    const draw = (size, full) => { const s = full ? 0.56 : 0.6, tile = full ? '<rect width="100" height="100" fill="url(#g)"/>' : '<rect x="5" y="5" width="90" height="90" rx="21" fill="url(#g)"/>'; return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#e9f1f9"/></linearGradient>${tile}<g transform="translate(${50 - 32 * s * 1.65} ${50 - 32 * s * 1.65}) scale(${s * 1.65})">${jar}</g></svg>`; };
    const p = await open('about:blank', { width: 600, height: 600 });
    for (const [name, size, full] of [['180', 180, true], ['192', 192, false], ['512', 512, false], ['512-full', 512, true]]) writeFileSync(join(ROOT, 'icons', name + '.png'), Buffer.from(await p.js(`(async()=>{const i=new Image();i.src='data:image/svg+xml,'+encodeURIComponent(${JSON.stringify(draw(size, full))});await i.decode();const c=document.createElement('canvas');c.width=c.height=${size};c.getContext('2d').drawImage(i,0,0);return c.toDataURL().split(',')[1]})()`), 'base64'));
  });
  const { index, worker } = edition(); writeFileSync(join(ROOT, 'index.html'), index); writeFileSync(join(ROOT, 'sw.js'), worker);
}
