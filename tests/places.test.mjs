// Takes animations to every place and plays what comes out (tests/in-page.js), in Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chrome, HOME, LONG, ROOT, SLOW } from '../tools/chrome.mjs';

const inPage = readFileSync(join(ROOT, 'tests/in-page.js'), 'utf8'), sample = f => [f, readFileSync(join(ROOT, 'tests', f), 'utf8')];
const PARTS = {
  'the goldfish, a story that plays once, a spinner': ['samples/smil-story.svg', 'samples/css-spinner.svg'],
  'pages, with and without scripts': ['pages/css-card.html', 'pages/script-canvas.html', 'pages/script-dom.html'],
  'a page that is scrolled': ['pages/scroll-reveal.html'],
  'colours, odd shapes and pictures': ['samples/flat-colours.svg', 'samples/odd-size.svg', 'samples/picture-inside.svg', 'samples/both-kinds.svg', 'pages/poster.html'],
};
test('every place', { timeout: 400000 * LONG, concurrency: true }, async t => {
  for (const [name, files] of Object.entries(PARTS)) t.test(name, () => chrome(async open => {
    const p = await open(HOME); await p.js(inPage + ';0');
    const results = await p.js(`checkLoopjar(${JSON.stringify({ ...(name.includes('goldfish') ? {} : { goldfish: null }), ...Object.fromEntries(files.map(sample)) })})`);
    for (const r of results) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`);
    assert.deepEqual(results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); assert.ok(results.length >= files.length * 5);
  }, { patience: 150000 * SLOW }));
});

// A cursor, three dots, a line that is typed: small on a large page, and all there is. And what only seems to move does not count.
test('small things that move, and what stands still', { timeout: 120000 * LONG }, t => chrome(async open => {
  const p = await open(HOME); await p.js(readFileSync(join(ROOT, 'tests/small-things.js'), 'utf8') + inPage + ';0'); const results = await p.js(`checkLoopjar({ goldfish: null })`);
  for (const r of results) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`); assert.deepEqual(results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); assert.ok(results.length > 25);
}));

// Seen in Firefox: a cursor one or two points wide was not there at all when the page was looked at from further away.
test('a thin cursor is seen, also where thin things are left out', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME); await p.js(readFileSync(join(ROOT, 'tests/small-things.js'), 'utf8') + inPage + ';leaveOutThinThings();smallThings=Object.fromEntries(Object.entries(smallThings).filter(([n])=>/cursor|script that only counts/.test(n)));0'); const results = await p.js(`checkLoopjar({ goldfish: null })`);
  assert.deepEqual(results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); assert.equal(results.length, 8);
}));

// Down the whole page when it moves as it is scrolled, the first screen when it does not, and a reason when nothing moves at all.
test('pages that move when they are scrolled, and pages that wait for somebody', { timeout: 180000 * LONG }, t => chrome(async open => {
  const p = await open(HOME); await p.js(readFileSync(join(ROOT, 'tests/scroll-pages.js'), 'utf8') + inPage + ';0'); const results = await p.js(`checkLoopjar({ goldfish: null })`);
  for (const r of results) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`); assert.deepEqual(results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); assert.ok(results.length >= 24);
}));

// Seen in Firefox on Windows: every colour a little wrong, 7 to 10 of 255. The page has to notice it, whatever the browser is called.
test('an encoder that mixes up its colours is found out', { timeout: 120000 * LONG }, t => chrome(async open => {
  const p = await open(HOME); await p.js(inPage + ';0'); await p.js(readFileSync(join(ROOT, 'tests/bad-encoders.js'), 'utf8') + ';mixUpColours();0');
  const results = await p.js(`checkLoopjar(${JSON.stringify({ goldfish: null, ...Object.fromEntries([sample('samples/flat-colours.svg')]) })})`);
  for (const r of results) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`);
  assert.deepEqual(results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); assert.equal(results.filter(r => /by own/.test(r.note)).length, 3);
}));
test('a good encoder stays, also on a screen that shows everything a little off', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME), by = `(async()=>{const J=Loopjar;if(!await J.pickEncoder(640,360,30,4e6))return 'none here';const f=await J.open('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 50"><rect width="9" height="9"><animate attributeName="x" values="0;80;0" dur="1s" repeatCount="indefinite"/></rect></svg>');return (await J.take(f,await J.lookAround(f),'post',{})).by})()`;
  assert.match(await p.js(by), /browser|none here/); const q = await open(HOME); await q.js('Loopjar.offBy=async()=>9;0'); assert.match(await q.js(by), /browser|none here/); const r = await open(HOME); await r.js('Loopjar.offBy=async()=>NaN;0'); assert.match(await r.js(by), /browser|none here/);
}));
// It says that it is able to, and then nothing comes. Nobody should sit in front of a bar that does not move.
test('an encoder that falls asleep is left alone', { timeout: 120000 * LONG, concurrency: true }, async t => {
  for (const [name, how] of [['at once', '0'], ['in the middle', '4+50'], ['without showing it', '4+50,{queue:false}'], ['before it says yes', '0,{answers:false}']]) t.test(name, () => chrome(async open => {
    const p = await open(HOME); await p.js(readFileSync(join(ROOT, 'tests/bad-encoders.js'), 'utf8') + `;fallAsleep(${how});Loopjar.patience=1500;0`);
    const r = await p.js(`(async()=>{const J=Loopjar;if(typeof VideoEncoder!=='function')return null;const f=await J.open(J.example),l=await J.lookAround(f),t0=performance.now();let own=0,bar=[];const a=await J.take(f,l,'post',{onOwn(){own++},onStep:(i,n)=>bar.push(i/n)}),t1=performance.now();const b=await J.take(f,l,'slide',{});return {by:[a.by,b.by],own,wide:a.width,end:bar.at(-1),back:bar.some((v,i)=>i&&v<bar[i-1]),first:t1-t0,next:performance.now()-t1,film:a.files[0].bytes.length}})()`);
    assert.deepEqual([r.by, r.own, r.end, r.back], [['own', 'own'], 1, 1, false]); assert.ok(r.wide <= 1280 && r.film > 50000); t.diagnostic(`${name}: ${Math.round(r.first)} ms, the next one ${Math.round(r.next)} ms`);
  }));
  t.test('stop works while it sleeps', () => chrome(async open => {
    const p = await open(HOME); await p.js(readFileSync(join(ROOT, 'tests/bad-encoders.js'), 'utf8') + ';fallAsleep(4+50);0');
    const ms = await p.js(`(async()=>{const J=Loopjar,f=await J.open(J.example),l=await J.lookAround(f),c=new AbortController(),job=J.take(f,l,'post',{signal:c.signal});job.catch(()=>{});while(!(globalThis.heldBack>3))await new Promise(ok=>setTimeout(ok,20));await new Promise(ok=>setTimeout(ok,300));const t=performance.now();c.abort();try{await job;return 'went on'}catch(e){return e instanceof J.Stopped?performance.now()-t:String(e)}})()`); assert.ok(ms < 500 * SLOW, String(ms));
  }));
});
