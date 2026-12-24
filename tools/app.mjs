// The parts that make the page an app:  node tools/app.mjs          writes sw.js; run it after every change of a file the page uses
//                                       node tools/app.mjs icons    draws the icons as well (needs Chrome)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { ROOT, chrome } from './chrome.mjs';

export function worker() {
  const page = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const files = ['index.html', 'style.css', 'app.webmanifest', 'icons/180.png', 'icons/192.png', 'icons/512.png', 'icons/512-full.png', ...[...page.matchAll(/<script src="([^"]+)"/g)].map(m => m[1])];
  const sum = createHash('sha256'); for (const f of files) { const b = readFileSync(join(ROOT, f)); sum.update(f).update(/png$/.test(f) ? b : b.toString('utf8').replaceAll('\r\n', '\n')); }
  return `// Keeps the page on this computer, so that it opens without the internet. Written by tools/app.mjs, not by hand.
// A new version is fetched quietly and is there the next time loopjar is opened.
const NOW = 'loopjar-${sum.digest('hex').slice(0, 12)}';
const FILES = ${JSON.stringify(files, null, 2)};
self.addEventListener('install', e => e.waitUntil(caches.open(NOW).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(all => Promise.all(all.filter(k => k.startsWith('loopjar-') && k !== NOW).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), home = new URL('./', self.registration.scope); if (e.request.method !== 'GET' || u.origin !== home.origin) return;
  const want = u.pathname === home.pathname ? new URL('index.html', home).href : u.origin + u.pathname;
  if (FILES.some(f => new URL(f, home).href === want)) e.respondWith(caches.open(NOW).then(c => c.match(want)).then(kept => kept || fetch(e.request)));
});
`;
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
  writeFileSync(join(ROOT, 'sw.js'), worker());
}
