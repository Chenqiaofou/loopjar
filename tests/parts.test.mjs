// The parts that need no browser: time, rules, and the files that are written byte by byte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';
import { ask } from '../tools/ask.mjs';

const ROOT = join(import.meta.dirname, '..');
const CORE = join(ROOT, 'skills/loopjar/core'), SRC = join(ROOT, 'src'), read = (...p) => readFileSync(join(...p), 'utf8');
for (const f of ['css', 'smil', 'rhythm', 'mp4', 'h264', 'zip', 'pptx', 'gif']) new Function(read(CORE, f + '.js'))(); for (const f of ['words', 'example']) new Function(read(SRC, f + '.js'))();
const J = globalThis.Loopjar;

test('times as SVG writes them', () => { for (const [t, s] of [['2s', 2], ['250ms', 0.25], ['1.5', 1.5], ['0:02', 2], ['01:00:00.5', 3600.5], ['2min', 120], ['1h', 3600]]) assert.ok(Math.abs(J.clock(t) - s) < 1e-9, t); });

test('one round is as long as all the movements need together', () => {
  const r = J.findRound([{ start: 0, period: 2 }, { start: 0, period: 3 }]); assert.equal(+r.length.toFixed(6), 6); assert.ok(r.loops);
  const odd = J.findRound([{ start: 0, period: 3.7 }, { start: 0, period: 5.3 }, { start: 0, period: 7.1 }]); assert.ok(odd.loops && odd.length <= 60);
  for (const p of [3.7, 5.3, 7.1]) { const s = J.speedOf(odd, p), n = odd.length * s / p; assert.ok(Math.abs(n - Math.round(n)) < 1e-6, `${p} fits ${n} times`); assert.ok(Math.abs(s - 1) < 0.12, `${p} runs at ${s}`); }
});
test('ten rounds written into a file mean: goes on and on', () => { assert.ok(J.goesOn(Infinity, 1)); assert.ok(J.goesOn(10, 9)); assert.ok(!J.goesOn(1, 9)); assert.ok(!J.goesOn(3, 0.5)); });

test('style sheets lose what points outside, and nothing else', () => {
  const css = '@import url("https://a.example/x.css");@font-face{font-family:Q;src:url(https://a.example/q.woff2)}a{background:url(data:image/png;base64,AA);color:red}b{background:url(//a.example/p.png)}i{fill:url(#g)}@media (prefers-color-scheme:dark){a{color:blue}}';
  const out = J.walkCss(css, { media: q => /dark/.test(q) ? false : null, url: u => J.isOutside(u) ? 'data:,' : null, atImport: () => '' });
  assert.ok(!/a\.example/.test(out), out); assert.ok(/data:image\/png/.test(out)); assert.ok(/url\(["']?#g/.test(out)); assert.ok(/color:\s*red/.test(out));
});

const boxes = (b, from = 0, to = b.length) => { const d = new DataView(b.buffer, b.byteOffset), out = []; for (let p = from; p < to;) { const size = d.getUint32(p), type = String.fromCharCode(...b.subarray(p + 4, p + 8)); assert.ok(size >= 8 && p + size <= to, `${type} of ${size} at ${p}`); out.push({ type, from: p + 8, to: p + size, start: p }); p += size; } return out; };
test('MP4: every box fits, and every sample is where the table says', () => {
  const samples = Array.from({ length: 6 }, (_, i) => ({ data: Uint8Array.from({ length: 10 + i }, () => 65 + i), key: i % 3 === 0, order: i })), rounds = 3;
  const b = J.mp4({ samples, avcC: Uint8Array.from([1, 66, 0, 30, 255, 225, 0, 0]), width: 320, height: 240, fps: 30, rounds }), top = boxes(b), d = new DataView(b.buffer, b.byteOffset);
  assert.deepEqual(top.map(x => x.type), ['ftyp', 'moov', 'mdat'], 'the index comes first, so it plays while it loads');
  const down = (list, ...path) => path.reduce((at, name) => boxes(b, at.from, at.to).find(x => x.type === name), list), stbl = down(top[1], 'trak', 'mdia', 'minf', 'stbl'), get = n => boxes(b, stbl.from, stbl.to).find(x => x.type === n);
  const stsz = get('stsz'), count = d.getUint32(stsz.from + 8); assert.equal(count, 6 * rounds);
  const stco = get('stco'), stsc = get('stsc'), chunks = d.getUint32(stco.from + 4), rows = d.getUint32(stsc.from + 4); let n = 0;
  for (let c = 1; c <= chunks; c++) { let per = 0; for (let r = 0; r < rows; r++) if (d.getUint32(stsc.from + 8 + r * 12) <= c) per = d.getUint32(stsc.from + 12 + r * 12); let at = d.getUint32(stco.from + 4 + c * 4); for (let k = 0; k < per; k++, n++) { const size = d.getUint32(stsz.from + 12 + n * 4); assert.equal(size, 10 + n % 6); assert.ok(b.subarray(at, at + size).every(v => v === 65 + n % 6), 'sample ' + n); at += size; } }
  assert.equal(n, count);
});

test('ZIP: names, sizes and checksums', () => {
  const b = J.zip([['a.txt', 'hello'], ['文/b.bin', Uint8Array.from([0, 1, 2, 255])]]), d = new DataView(b.buffer, b.byteOffset), end = b.length - 22;
  assert.equal(d.getUint32(end, true), 0x06054b50); assert.equal(d.getUint16(end + 10, true), 2); let p = d.getUint32(end + 16, true); const names = [];
  for (let i = 0; i < 2; i++) { assert.equal(d.getUint32(p, true), 0x02014b50); const n = d.getUint16(p + 28, true), size = d.getUint32(p + 24, true), at = d.getUint32(p + 42, true); names.push(new TextDecoder().decode(b.subarray(p + 46, p + 46 + n))); const data = b.subarray(at + 30 + n, at + 30 + n + size); assert.equal(crc32(data), d.getUint32(p + 16, true)); p += 46 + n; }
  assert.deepEqual(names, ['a.txt', '文/b.bin']);
});

const unzip = b => { const d = new DataView(b.buffer, b.byteOffset), files = {}; for (let p = 0; d.getUint32(p, true) === 0x04034b50;) { const size = d.getUint32(p + 18, true), n = d.getUint16(p + 26, true); files[new TextDecoder().decode(b.subarray(p + 30, p + 30 + n))] = b.subarray(p + 30 + n, p + 30 + n + size); p += 30 + n + size; } return files; };
test('PPTX: everything that is pointed at is there, and nothing is there twice or without a type', () => {
  for (const loops of [true, false]) {
    const files = unzip(J.pptx({ video: Uint8Array.from([1, 2, 3]), cover: Uint8Array.from([4]), width: 1920, height: 1080, seconds: 8, loops, name: 'A & B <"x">' })), text = n => new TextDecoder().decode(files[n]), names = Object.keys(files), types = text('[Content_Types].xml');
    for (const n of names.filter(n => n.endsWith('.rels'))) { const base = n.replace(/_rels\/[^/]*$/, ''); for (const [, target] of text(n).matchAll(/<Relationship\b(?![^>]*External)[^>]*Target="([^"]+)"/g)) { const full = target.startsWith('/') ? target.slice(1) : new URL(target, 'x://h/' + base).pathname.slice(1); assert.ok(files[full], `${n} points at ${full}`); } }
    for (const n of names) if (n !== '[Content_Types].xml') assert.ok(types.includes(`PartName="/${n}"`) || types.includes(`Extension="${n.split('.').pop()}"`), 'type of ' + n);
    const s = text('ppt/slides/slide1.xml'); assert.equal(/repeatCount="indefinite"/.test(s), loops, 'repeats'); assert.ok(/<p:timing>/.test(s)); const xml = names.filter(n => /xml|rels/.test(n)).map(text).join(''); assert.ok(/A &(amp|#38); B &(lt|#60);/.test(xml) && !xml.includes('A & B'));
    const ids = [...s.matchAll(/<p:cNvPr id="(\d+)"/g)].map(m => m[1]); assert.equal(new Set(ids).size, ids.length);
  }
});

function unlzw(data, bits) { // the way every viewer reads it
  const out = [], clear = 1 << bits, stop = clear + 1; let size = bits + 1, table, last = null, hold = 0, n = 0; const reset = () => { table = Array.from({ length: clear + 2 }, (_, i) => i < clear ? [i] : []); size = bits + 1; last = null; }; reset();
  for (const byte of data) { hold |= byte << n; n += 8; while (n >= size) { const c = hold & (1 << size) - 1; hold >>= size; n -= size; if (c === clear) { reset(); continue; } if (c === stop) return out; const e = c < table.length ? table[c] : [...last, last[0]]; for (const v of e) out.push(v); if (last && table.length < 4096) table.push([...last, e[0]]); last = e; if (table.length === 1 << size && size < 12) size++; } }
  return out;
}
test('GIF: the pixels come back as they went in', () => {
  let seed = 7; const rnd = n => (seed = seed * 1103515245 + 12345 & 0x7fffffff) % n;
  for (const [n, colours] of [[1, 2], [400, 4], [60000, 200], [30000, 3]]) { const px = Uint8Array.from({ length: n }, (_, i) => rnd(5) ? i / 50 % colours | 0 : rnd(colours)), bits = 8, packed = J.lzw(px, bits), flat = []; assert.equal(packed[0], bits); let p = 1; for (; packed[p]; p += packed[p] + 1) flat.push(...packed.subarray(p + 1, p + 1 + packed[p])); assert.equal(p, packed.length - 1); assert.deepEqual(Uint8Array.from(unlzw(flat, bits)), px, `${n} pixels`); }
});

test('H.264: no code word is the beginning of another', () => {
  const { TOKEN, ZL, ZB, CZL, CZB, RL, RB } = J.h264Tables; let tables = 0;
  const free = (L, B, name) => { const w = L.map((n, i) => n ? B[i].toString(2).padStart(n, '0') : null).filter(Boolean); assert.equal(w.every((x, i) => x.length === L.filter(Boolean)[i]), true, name + ': a word does not fit its length'); assert.equal(new Set(w).size, w.length, name + ' has a word twice'); for (const a of w) for (const b of w) assert.ok(a === b || !b.startsWith(a), `${name}: ${a} and ${b}`); tables++; };
  TOKEN.forEach(([L, B], i) => free(L.map((n, k) => (k & 3) > k >> 2 ? 0 : n), B, /* never more trailing ones than numbers */ 'coeff_token ' + i)); ZL.forEach((L, i) => free(L, ZB[i], 'total_zeros ' + i)); CZL.forEach((L, i) => free(L, CZB[i], 'chroma total_zeros ' + i)); RL.forEach((L, i) => free(L, RB[i], 'run_before ' + i)); assert.equal(tables, 5 + 15 + 3 + 7);
});

test('both languages say the same things', () => {
  const keys = (o, at = '') => Object.entries(o).flatMap(([k, v]) => v && typeof v === 'object' ? keys(v, at + k + '.') : [`${at}${k}:${typeof v}`]).sort(); assert.deepEqual(keys(J.words.en), keys(J.words.zh));
  const app = readFileSync(join(ROOT, 'src/app.js'), 'utf8') + readFileSync(join(ROOT, 'index.html'), 'utf8'); for (const [, k] of app.matchAll(/(?:\bw\.|data-word=")(\w+)/g)) assert.ok(k in J.words.en, 'no words for ' + k);
  for (const code of [SRC, CORE].flatMap(d => readdirSync(d).filter(f => f.endsWith('.js')).map(f => read(d, f)))) for (const [, word] of code.matchAll(/new J\.Trouble\('([\w-]+)'/g)) assert.ok(J.words.en.trouble[word], 'no words for ' + word);
});
test('the example is the file in docs, and the page asks the internet for nothing', () => {
  assert.equal(J.example, readFileSync(join(ROOT, 'docs/goldfish.svg'), 'utf8')); const page = readFileSync(join(ROOT, 'index.html'), 'utf8') + readFileSync(join(ROOT, 'style.css'), 'utf8');
  assert.deepEqual([...page.matchAll(/(?:src|href)="(https?:[^"]+)"|url\((https?:[^)]+)\)/g)].map(m => m[1] || m[2]), ['https://github.com/Chenqiaofou/loopjar'], 'only the link to the project');
});

// tools/ask.mjs, which talks to the driver of Firefox: fetch() of Node gives up after 300 seconds, so it must not be used for this
test('a slow answer is waited for, and none is not waited for for ever', async () => {
  const server = createServer((q, r) => { let all = ''; q.on('data', d => { all += d; }); q.on('end', () => { if (q.url === '/slow') setTimeout(() => r.end(JSON.stringify({ value: [q.method, all] })), 700); else if (q.url === '/odd') r.end('<html>'); }); }), own = globalThis.fetch;
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const at = `http://127.0.0.1:${server.address().port}`; globalThis.fetch = () => { throw new Error('not with fetch'); };
  try {
    assert.deepEqual(await ask(at + '/slow', { method: 'POST', body: { a: 'ä' } }), { value: ['POST', '{"a":"ä"}'] }); assert.deepEqual(await ask(at + '/slow'), { value: ['GET', ''] });
    await assert.rejects(ask(at + '/never', { limit: 1000 }), /^Error: GET \/never: no answer after 1 s$/); await assert.rejects(ask(at + '/odd'), /no JSON, but <html>/);
  } finally { globalThis.fetch = own; server.closeAllConnections(); server.close(); }
});
