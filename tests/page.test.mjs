// The page as a person meets it: drop, look, take it along. And what a file from a stranger may not do.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { chrome, HOME, ROOT, SLOW } from '../tools/chrome.mjs';
import { worker } from '../tools/app.mjs';

const wait = ms => new Promise(ok => setTimeout(ok, ms)), sample = f => readFileSync(join(ROOT, 'tests', f), 'utf8');
const until = async (p, what, ms = 60000) => { for (const end = Date.now() + ms * SLOW; Date.now() < end; await wait(40)) if (await p.js(what)) return; throw new Error('never came: ' + what + ' | ' + await p.js(`document.querySelector('main').innerText.slice(0,300)`)); };
const settled = `!!Loopjar.app.film||!document.getElementById('trouble').hidden`;
const drop = (p, name, text, type = '') => p.js((name, text, type) => { const d = new DataTransfer(); d.items.add(new File([typeof text === 'string' ? text : Uint8Array.from(text)], name, { type })); const go = n => document.body.dispatchEvent(new DragEvent(n, { dataTransfer: d, bubbles: true, cancelable: true })); go('dragenter'); go('dragover'); go('drop'); }, name, text, type);
const word = p => p.js(`(()=>{const t=document.getElementById('trouble');return t.hidden?null:Object.entries(Loopjar.words.en.trouble).find(([k,v])=>v===t.querySelector('p').textContent)?.[0]})()`);
const quiet = p => p.events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);

describe('the page', { concurrency: 3 }, () => {
test('one click on the goldfish, one click on a place, and the file is in the downloads', { timeout: 120000 * SLOW }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), dir = mkdtempSync(join(tmpdir(), 'loopjar-dl-')); await p.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  await p.js(`document.getElementById('example').click()`); await until(p, settled);
  for (const [place, name] of [['slide', 'goldfish.pptx'], ['tall', 'goldfish-9x16.mp4'], ['chat', 'goldfish.gif']]) {
    await p.js(`document.querySelector('[data-place=${place}]').click()`); await until(p, `Loopjar.app.result?.where===${JSON.stringify(place)}`);
    for (let i = 0; i < 100 && !existsSync(join(dir, name)); i++) await wait(50); assert.ok(existsSync(join(dir, name)), name + ' is not there, only ' + readdirSync(dir));
  }
  await p.js(`document.querySelector('[data-place=slide]').click()`); await until(p, `Loopjar.app.result?.where==='slide'`); await p.js(`document.getElementById('only-video').click()`);
  for (let i = 0; i < 100 && !existsSync(join(dir, 'goldfish.mp4')); i++) await wait(50); assert.ok(existsSync(join(dir, 'goldfish.mp4')));
  assert.deepEqual(quiet(p), []);
}));

test('ways in: dropped, pasted, typed', { timeout: 60000 * SLOW }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), svg = sample('samples/css-spinner.svg');
  await drop(p, 'My spinner.svg', svg); await until(p, settled); assert.equal(await p.js(`document.getElementById('file-name').textContent`), 'My spinner');
  await p.js(`document.getElementById('another').click()`); assert.ok(await p.js(`!document.getElementById('start').hidden`));
  await p.js(t => { const d = new DataTransfer(); d.setData('text/plain', t); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, svg); await until(p, settled); assert.ok(await p.js(`Loopjar.app.film.moving`));
  await p.js(`document.getElementById('another').click();document.getElementById('paste').click()`); await p.js(t => { document.getElementById('code-text').value = t; document.querySelector('#code [type=submit]').click(); }, 'Here is your animation:\n```svg\n' + svg + '\n```\nEnjoy!'); await until(p, settled); assert.ok(await p.js(`Loopjar.app.film?.moving`), 'code as an AI writes it, with words around it');
  assert.deepEqual(quiet(p), []);
}));

test('what cannot be opened is named, and the page goes on', { timeout: 90000 * SLOW }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' });
  const cases = [['hello.txt', 'hello', 'no-svg'], ['empty.svg', '', 'empty'], ['white.svg', '  \n', 'empty'], ['cut.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"', 'broken'], ['cat.gif', [71, 73, 70, 56, 57, 97, 1, 0], 'picture'], ['clip.mp4', [0, 0, 0, 32, 102, 116, 121, 112, 1], 'picture'], ['a.json', '{"v":"5.7","fr":30,"ip":0,"op":60,"layers":[]}', 'lottie'], ['blank.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>g{animation:a 1s infinite}@keyframes a{to{opacity:0}}</style><g/></svg>', 'blank'], ['net.html', sample('pages/script-from-the-net.html'), 'library'], ['nosy.html', sample('pages/nosy.html'), 'left'], ['noise.svg', Array.from({ length: 3000 }, (_, i) => i * 7919 % 251), 'no-svg'], ['spin.html', '<!doctype html><body><script>for(;;);</script>', 'stuck']];
  for (const [name, text, expected] of cases) { await drop(p, name, text); await until(p, `!document.getElementById('trouble').hidden||(!!Loopjar.app.film&&!Loopjar.app.busy)`, 30000); assert.equal(await word(p), expected, name); await p.js(`document.getElementById('trouble').hidden=true`); }
  await drop(p, 'ok.svg', sample('samples/css-spinner.svg')); await until(p, `!!Loopjar.app.film`); assert.deepEqual(quiet(p), []);
}));

// The clock of a page is ours, the way to another address is not: how far the page got by then depends on the computer.
const box = script => `<!doctype html><body style="margin:0"><style>@keyframes a{50%{transform:translateX(600px)}}b{position:absolute;top:100px;width:400px;height:400px;background:#e33;animation:a 1s infinite}</style><b></b><script>${script}</script><p>x</p></body>`, GO = `location.href='https://example.com/go'`;
test('a page that goes to another address is told so, on a fast and on a slow computer', { timeout: 90000 * SLOW, concurrency: true }, async t => {
  for (const rate of [1, 8]) t.test(rate === 1 ? 'fast' : 'slow', () => chrome(async open => {
    const p = await open(HOME, { lang: 'en-US' }); await p.send('Emulation.setCPUThrottlingRate', { rate }); const said = {};
    for (const [name, text] of Object.entries({ 'at once': box(GO), 'to nothing': box(`location.replace('about:blank')`), 'when it is there': box(`addEventListener('load',()=>{${GO}})`), 'after 0.3 s': box(`setTimeout(()=>{${GO}},300)`), 'after 1 s': box(`setTimeout(()=>{${GO}},1000)`), 'after 2.9 s': box(`setTimeout(()=>{${GO}},2900)`), 'again and again': box(`setInterval(()=>{${GO}},40)`), 'to itself': box(`setTimeout(()=>location.reload(),500)`), 'a link': box(`setTimeout(()=>{const a=document.createElement('a');a.href='https://example.com/a';document.body.append(a);a.click()},500)`) })) { await drop(p, 'x.html', text); await until(p, settled); said[name] = await word(p); await p.js(`document.getElementById('trouble').hidden=true`); }
    assert.deepEqual([...new Set(Object.values(said))], ['left'], JSON.stringify(said));
    // it goes in the middle of the work: named, and no file
    await p.js(`globalThis.live=null;Loopjar.open(${JSON.stringify(box(`setTimeout(()=>{${GO}},7000)`))},{seconds:10}).then(async f=>{try{await Loopjar.take(f,await Loopjar.onGround({},'FFFFFF'),'chat');live='made'}catch(e){live=e.word||String(e)}})`); await until(p, `live`); assert.equal(await p.js(`live`), 'left'); assert.deepEqual(quiet(p), []);
  }));
  // Nothing is missing when it goes after that: it is taken along, and what stands on the stage starts again.
  t.test('long after we have seen it all', () => chrome(async open => {
    const p = await open(HOME, { lang: 'en-US' }), hears = `(()=>{const f=document.querySelector('#show iframe');return new Promise(ok=>{const h=e=>{if(e.source===f.contentWindow&&e.data==='here'){removeEventListener('message',h);ok(true)}};addEventListener('message',h);f.contentWindow.postMessage('?','*');setTimeout(()=>ok(false),300)})})()`;
    await drop(p, 'late.html', box(`addEventListener('message',e=>{if(e.data==='?')parent.postMessage('here','*')});addEventListener('beforeunload',()=>parent.postMessage('bye','*'));setTimeout(()=>{${GO}},3300)`)); await p.js(`globalThis.byes=0;addEventListener('message',e=>{if(e.data==='bye')byes++});0`); await until(p, settled); assert.equal(await word(p), null); assert.equal(await p.js(`document.getElementById('how-long').textContent`), 'Repeats every 1 seconds');
    await until(p, `byes>0`); await wait(300); await until(p, hears, 15000); // not an error page await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); assert.deepEqual(quiet(p), []);
  }));
});

test('stop means stop, and a new file wins over an old one', { timeout: 90000 * SLOW }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), dir = mkdtempSync(join(tmpdir(), 'loopjar-dl-')); await p.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  // Two minutes of film, so that no computer is done before the click. The page clicks by itself: a message from here can be late.
  const long = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#fff"/><circle cy="90" r="30" fill="#e33"><animate attributeName="cx" values="30;290;30" dur="120s" repeatCount="indefinite"/></circle></svg>';
  const begin = after => p.js(`(async()=>{const J=Loopjar,bar=document.querySelector('.track');bar.setAttribute('aria-valuenow',0);document.querySelector('[data-place=post]').click();while(J.app.busy&&!(+bar.getAttribute('aria-valuenow')>=1))await new Promise(ok=>setTimeout(ok,5));const busy=J.app.busy;${after};return busy})()`);
  await drop(p, 'long.svg', long); await until(p, settled);
  assert.ok(await begin(`document.getElementById('stop').click()`), 'it was done before the click, so this shows nothing'); assert.ok(await p.js(`document.getElementById('job').hidden&&!document.getElementById('places').hidden&&!Loopjar.app.busy`)); await wait(1200); assert.equal(await p.js(`!!Loopjar.app.result`), false); assert.deepEqual(readdirSync(dir), []);
  assert.ok(await begin(''), 'it was done before the new file came'); await drop(p, 'two.svg', sample('samples/css-spinner.svg')); await until(p, `document.getElementById('file-name').textContent==='two'&&!!Loopjar.app.film&&!Loopjar.app.busy`); await wait(1200); assert.equal(await p.js(`!!Loopjar.app.result`), false); assert.deepEqual(readdirSync(dir), []);
  // when it is done there is nothing left to stop: a late click does not take the file away again
  await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); await p.js(`document.getElementById('stop').click()`); assert.ok(await p.js(`!document.getElementById('done').hidden&&!!Loopjar.app.result`)); assert.deepEqual(quiet(p), []);
}));

test('stop also counts in the very last step', { timeout: 60000 * SLOW }, () => chrome(async open => {
  const p = await open(HOME), out = await p.js(`(async()=>{const J=Loopjar,f=await J.open(J.example),l=await J.lookAround(f),out=[];for(const where of ['slide','tall','post','chat'])for(const own of where==='post'?[false,true]:[false]){const c=new AbortController();out.push(where+' '+await J.take(f,l,where,{own,signal:c.signal,onStep(i,n){if(i>=n)c.abort()}}).then(()=>'went on',e=>e instanceof J.Stopped?'stopped':String(e)))}return out})()`);
  assert.deepEqual(out, ['slide stopped', 'tall stopped', 'post stopped', 'post stopped', 'chat stopped']);
}));

test('a GIF is never too big to send, not even of pure noise', { timeout: 60000 * SLOW }, () => chrome(async open => {
  const p = await open(HOME), size = await p.js(`(async()=>{const J=Loopjar,f=await J.open('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2"><animate attributeName="seed" values="1;90" dur="6s" repeatCount="indefinite"/></feTurbulence></filter><rect width="640" height="640" filter="url(#n)"/></svg>');return (await J.take(f,await J.lookAround(f),'chat',{})).files[0].bytes.length})()`); assert.ok(size > 1e6 && size < 5e6, 'it is ' + size);
}));

test('small choices appear only when there is something to choose', { timeout: 60000 * SLOW }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), tune = () => p.js(`document.getElementById('tune').hidden?'':document.getElementById('tune').innerText.replace(/\\s+/g,' ').trim()`), corner = () => p.js(`(async()=>{const c=Loopjar.canvas(40,40),x=c.getContext('2d'),i=new Image();i.src=URL.createObjectURL(Loopjar.app.result.files[0]);await i.decode();x.drawImage(i,0,0,40,40);return [...x.getImageData(1,1,1,1).data].slice(0,3)})()`);
  await p.js(`document.getElementById('example').click()`); await until(p, settled); assert.equal(await tune(), '');
  await drop(p, 'theme.svg', sample('samples/css-theme.svg')); await until(p, `document.getElementById('file-name').textContent==='theme'&&!!Loopjar.app.film`); assert.match(await tune(), /^Look Light Dark/);
  const see = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>circle{animation:a 1s infinite}@keyframes a{50%{r:9px}}</style><circle cx="50" cy="50" r="30" fill="red"/></svg>';
  await drop(p, 'see.svg', see); await until(p, `document.getElementById('file-name').textContent==='see'&&!!Loopjar.app.film`); assert.match(await tune(), /^Background/);
  await p.js(`document.querySelectorAll('#tune .dot')[1].click();document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); const c = await corner(); assert.ok(c.every(v => v < 60), 'the dark ground is in the file: ' + c);
  await drop(p, 'still.svg', sample('samples/still.svg')); await until(p, `document.getElementById('file-name').textContent==='still'&&!!Loopjar.app.film`); assert.ok(await p.js(`document.getElementById('places').hidden`)); const notes = () => p.js(`document.getElementById('notes').innerText`); assert.match(await notes(), /Nothing here moves by itself[^]*Copy a request[^]*Insert, then Pictures/);
  // nothing moves: there is a way on, for a picture and for a page that waits for a click. A cursor is enough to go on as usual
  const page = (css, script) => `<!doctype html><title>x</title><style>i{position:absolute;left:300px;top:200px;width:2px;height:20px;background:#111;${css}}@keyframes k{50%{opacity:0}}</style><i></i><script>${script}</script>`;
  await drop(p, 'click.html', page('', `onclick=()=>{document.querySelector('i').style.animation='k 1s step-end infinite'}`)); await until(p, `document.getElementById('file-name').textContent==='click'&&!!Loopjar.app.film`); assert.ok(await p.js(`document.getElementById('places').hidden`)); assert.match(await notes(), /start with a click/); assert.doesNotMatch(await notes(), /Pictures/);
  await p.js(`globalThis.copied='';navigator.clipboard.writeText=async t=>{copied=t};document.querySelector('#notes button').click()`); await until(p, `!!copied`); assert.match(await p.js(`copied`), /start by itself as soon as the file is opened/);
  await drop(p, 'cursor.html', page('animation:k 1s step-end infinite', '1')); await until(p, `document.getElementById('file-name').textContent==='cursor'&&!!Loopjar.app.film`); assert.ok(await p.js(`!document.getElementById('places').hidden`)); assert.equal(await notes(), ''); assert.match(await p.js(`document.getElementById('how-long').textContent`), /Repeats every 1 second/);
}));

test('a page that asks for less motion still moves, and one that asks for the dark gets the chosen look', { timeout: 60000 * SLOW }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US', still: true, dark: true }), page = `<!doctype html><title>q</title><style>body{margin:0;height:100vh;background:#fff}@media (prefers-color-scheme:dark){body{background:#000}}i{position:absolute;width:300px;height:300px;top:200px;background:red}</style><i></i><script>const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,dark=matchMedia('(prefers-color-scheme: dark)').matches,i=document.querySelector('i');i.style.background=dark?'#0f0':'#f00';if(!calm)requestAnimationFrame(function f(t){i.style.left=(t%2000)/4+'px';requestAnimationFrame(f)})</script>`;
  const at = () => p.js(`(async()=>{const f=Loopjar.app.film,i=await f.picture(1),c=Loopjar.canvas(1280,720),x=c.getContext('2d');x.drawImage(i,0,0);const g=(a,b)=>[...x.getImageData(a,b,1,1).data].slice(0,3).join();return [f.moving,g(1200,20),g(400,350)].join(' ')})()`);
  await drop(p, 'q.html', page); await until(p, `!!Loopjar.app.film&&!Loopjar.app.busy`); assert.equal(await at(), '1 255,255,255 255,0,0'); assert.ok(await p.js(`Loopjar.app.look.moves`)); assert.equal(await p.js(`Loopjar.app.film.round.length`), 2);
  await p.js(`[...document.querySelectorAll('#tune .seg button')].find(b=>b.textContent==='Dark').click()`); await until(p, `!!Loopjar.app.film&&!Loopjar.app.busy`); assert.equal(await at(), '1 0,0,0 0,255,0');
}));

test('fits every screen, in both languages', { timeout: 120000 * SLOW }, () => chrome(async open => {
  for (const lang of ['en-US', 'zh-CN']) for (const width of [320, 390, 768, 1280]) {
    const p = await open(HOME, { lang, width, height: 800, mobile: width < 600 }), wide = async where => { const over = await p.js(`[...document.querySelectorAll('main *,header *')].filter(e=>e.getClientRects().length&&!e.closest('svg,#show')&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1||(/^(button|b|small|p|h1|h2)$/.test(e.localName)&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'&&getComputedStyle(e).textOverflow!=='ellipsis'))).map(e=>e.localName+'.'+e.className+':'+e.textContent.trim().slice(0,30))`); assert.deepEqual(over, [], `${where} at ${width}, ${lang}`); };
    assert.equal(await p.js(`document.documentElement.lang`), lang === 'zh-CN' ? 'zh-CN' : 'en'); await wide('start');
    await p.js(`document.getElementById('example').click()`); await until(p, settled); await wide('places'); const small = await p.js(`[...document.querySelectorAll('button,a,input:not([type=file]):not([type=color])')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<43).map(e=>e.textContent)`); assert.deepEqual(small, [], 'too small for a finger');
    await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); await wide('done'); await p.close();
  }
}));

test('a file from a stranger reaches nobody and touches nothing', { timeout: 90000 * SLOW }, async () => {
  const hits = [], server = createServer((q, r) => { hits.push(q.url); r.setHeader('Access-Control-Allow-Origin', '*'); r.end('x'); }); await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const at = `http://127.0.0.1:${server.address().port}`, evil = t => t.replaceAll('https://example.com', at).replaceAll('https://fonts.googleapis.com', at).replaceAll('wss://example.com', at.replace('http', 'ws'));
  const calls = `<!doctype html><title>x</title><style>@import url(${at}/css);b{display:inline-block;animation:a 1s infinite;background:url(${at}/bg)}@keyframes a{50%{translate:50px}}</style><b>moving</b><video src="${at}/v" autoplay></video><script>let n=0;const go=()=>{n++;try{fetch('${at}/fetch'+n).catch(()=>{})}catch{};new Image().src='${at}/img'+n;try{navigator.sendBeacon('${at}/beacon')}catch{};try{new EventSource('${at}/es')}catch{};try{new Worker('${at}/w.js')}catch{};const s=document.createElement('script');s.src='${at}/s.js';document.body.append(s);const l=document.createElement('link');l.rel='prefetch';l.href='${at}/pre';document.head.append(l);const f=document.createElement('iframe');f.src='${at}/frame';document.body.append(f);try{window.open('${at}/open')}catch{};try{parent.document.title='pwned'}catch{};try{top.location='${at}/top'}catch{};try{parent.postMessage({pwned:1},'*')}catch{};const m=document.createElement('form');m.action='${at}/form';document.body.append(m);try{m.submit()}catch{}};go();setTimeout(go,200)</script>`;
  try {
    await chrome(async open => {
      const p = await open(HOME, { lang: 'en-US' }), title = await p.js('document.title'), before = await p.js(`Object.keys(window).filter(k=>!/^\\d+$/.test(k)).join()`);
      for (const [name, text] of [['nosy.svg', evil(sample('samples/nosy.svg'))], ['nosy.html', evil(sample('pages/nosy.html'))], ['calls.html', calls]]) {
        await drop(p, name, text); await until(p, `!document.getElementById('trouble').hidden||(document.getElementById('file-name').textContent===${JSON.stringify(name.replace(/\..*/, ''))}&&!!Loopjar.app.film&&!Loopjar.app.busy)`, 30000);
        if (await p.js(`!!Loopjar.app.film`)) { await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result||!document.getElementById('trouble').hidden`); await p.js(`document.querySelector('[data-place=slide]').click()`); await until(p, `Loopjar.app.result?.where==='slide'||!document.getElementById('trouble').hidden`); }
        await wait(900); assert.deepEqual(hits, [], name + ' got out');
      }
      assert.equal(await p.js('document.title'), title); assert.equal(await p.js(`Object.keys(window).filter(k=>!/^\\d+$/.test(k)).join()`), before); assert.equal(await p.js('location.href'), HOME); assert.ok(await p.js(`!!document.getElementById('drop')`));
      // the same file outside of loopjar does get out: the test can tell the difference
      const file = join(mkdtempSync(join(tmpdir(), 'loopjar-')), 'calls.html'); writeFileSync(file, calls); const q = await open('about:blank'); await q.send('Page.navigate', { url: 'file://' + (sep === '\\' ? '/' : '') + file.replaceAll('\\', '/') }); await wait(900); assert.ok(hits.length > 3, 'only ' + hits);
    });
  } finally { server.closeAllConnections?.(); server.close(); }
});

test('as an app: it can be installed, and then it needs no internet', { timeout: 60000 * SLOW }, async () => {
  assert.equal(readFileSync(join(ROOT, 'sw.js'), 'utf8').replaceAll('\r\n', '\n'), worker(), 'run: node tools/app.mjs');
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }; let asked = 0;
  const server = createServer((q, r) => { asked++; const path = new URL(q.url, 'http://x').pathname.replace(/^\/loopjar\//, '/'), f = resolve(ROOT, '.' + (path === '/' ? '/index.html' : path)); if (!f.startsWith(ROOT) || !existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', types[extname(f)] || 'application/octet-stream'); r.end(readFileSync(f)); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const home = `http://127.0.0.1:${server.address().port}/loopjar/`;
  try {
    await chrome(async open => {
      const p = await open(home, { lang: 'en-US' }); await until(p, `navigator.serviceWorker.controller&&navigator.serviceWorker.controller.state==='activated'`);
      assert.deepEqual((await p.send('Page.getInstallabilityErrors')).installabilityErrors.map(e => e.errorId).filter(e => e !== 'in-incognito'), []);
      server.closeAllConnections?.(); await new Promise(ok => server.close(ok)); const before = asked;
      for (const at of [home + '?again', home + 'index.html?lang=zh']) { await p.go(at); await p.js(`document.getElementById('example').click()`); await until(p, settled); }
      await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); assert.equal(await p.js(`Loopjar.app.result.files[0].name`), '金鱼.gif'); assert.equal(asked, before);
    });
  } finally { server.closeAllConnections?.(); server.close(); }
});

test('from a web address it works the same, and loads only its own files', { timeout: 60000 * SLOW }, async () => {
  const asked = [], types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }, server = createServer((q, r) => { const path = new URL(q.url, 'http://x').pathname.replace(/^\/loopjar\//, '/'); asked.push(path); const f = resolve(ROOT, '.' + (path === '/' ? '/index.html' : path)); if (!f.startsWith(ROOT) || !existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader('Content-Type', types[extname(f)] || 'application/octet-stream'); r.end(readFileSync(f)); });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  try {
    await chrome(async open => {
      const p = await open(`http://127.0.0.1:${server.address().port}/loopjar/`, { lang: 'zh-CN' }); await p.js(`document.getElementById('example').click()`); await until(p, settled); await p.js(`document.querySelector('[data-place=slide]').click()`); await until(p, `!!Loopjar.app.result`); assert.equal(await p.js(`Loopjar.app.result.files[0].name`), '金鱼.pptx');
      const outside = p.events.filter(e => e.method === 'Network.requestWillBeSent' && !/^(data|blob):|^http:\/\/127\.0\.0\.1/.test(e.params.request.url)).map(e => e.params.request.url); assert.deepEqual(outside, []); assert.deepEqual(asked.filter(a => !/^\/($|index\.html|style\.css|(src|skills\/loopjar\/core)\/\w+\.js|sw\.js|app\.webmanifest|icons\/[\w-]+\.png|favicon)/.test(a)), []);
    });
  } finally { server.closeAllConnections?.(); server.close(); }
});
});
