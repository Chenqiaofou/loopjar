// The page as a person meets it: drop, look, take it along. And what a file from a stranger may not do.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { chrome, HOME, LONG, ROOT, SLOW } from '../tools/chrome.mjs';
import { edition } from '../tools/app.mjs';

const wait = ms => new Promise(ok => setTimeout(ok, ms)), sample = f => readFileSync(join(ROOT, 'tests', f), 'utf8');
const until = async (p, what, ms = 60000) => { for (const end = Date.now() + ms * SLOW; Date.now() < end; await wait(40)) if (await p.js(what)) return; throw new Error('never came: ' + what + ' | ' + await p.js(`document.querySelector('main').innerText.slice(0,300)`)); };
// Nothing happened: that takes a sign that it would have happened by now, not a number of seconds. The computer can be slow.
// A pause by the clock of the page: what the page had planned for sooner comes first, always.
const pause = (p, ms) => p.js(`new Promise(ok=>setTimeout(ok,${ms}))`);
const there = async (dir, name) => { for (const end = Date.now() + 20000 * SLOW; Date.now() < end && !existsSync(join(dir, name)); await wait(50)); assert.ok(existsSync(join(dir, name)), name + ' is not there, only ' + readdirSync(dir)); };
const settled = `!!Loopjar.app.film||!document.getElementById('trouble').hidden`;
const drop = (p, name, text, type = '') => p.js((name, text, type) => { const d = new DataTransfer(); d.items.add(new File([typeof text === 'string' ? text : Uint8Array.from(text)], name, { type })); const go = n => document.body.dispatchEvent(new DragEvent(n, { dataTransfer: d, bubbles: true, cancelable: true })); go('dragenter'); go('dragover'); go('drop'); }, name, text, type);
const word = p => p.js(`(()=>{const t=document.getElementById('trouble');return t.hidden?null:Object.entries(Loopjar.words.en.trouble).find(([k,v])=>v===t.querySelector('p').textContent)?.[0]})()`);
const quiet = p => p.events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);

describe('the page', { concurrency: 3 }, () => {
test('one click on the goldfish, one click on a place, and the file is in the downloads', { timeout: 120000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), dir = mkdtempSync(join(tmpdir(), 'loopjar-dl-')); await p.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  await p.js(`document.getElementById('example').click()`); await until(p, settled);
  for (const [place, name] of [['slide', 'goldfish.pptx'], ['tall', 'goldfish-9x16.mp4'], ['chat', 'goldfish.gif']]) {
    await p.js(`document.querySelector('[data-place=${place}]').click()`); await until(p, `Loopjar.app.result?.where===${JSON.stringify(place)}`);
    await there(dir, name);
  }
  await p.js(`document.querySelector('[data-place=slide]').click()`); await until(p, `Loopjar.app.result?.where==='slide'`); await p.js(`document.getElementById('only-video').click()`);
  await there(dir, 'goldfish.mp4');
  assert.deepEqual(quiet(p), []);
}));

test('ways in: dropped, pasted, typed', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), svg = sample('samples/css-spinner.svg');
  await drop(p, 'My spinner.svg', svg); await until(p, settled); assert.equal(await p.js(`document.getElementById('file-name').textContent`), 'My spinner');
  await p.js(`document.getElementById('another').click()`); assert.ok(await p.js(`!document.getElementById('start').hidden`));
  await p.js(t => { const d = new DataTransfer(); d.setData('text/plain', t); document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, svg); await until(p, settled); assert.ok(await p.js(`Loopjar.app.film.moving`));
  await p.js(`document.getElementById('another').click();document.getElementById('paste').click()`); await p.js(t => { document.getElementById('code-text').value = t; document.querySelector('#code [type=submit]').click(); }, 'Here is your animation:\n```svg\n' + svg + '\n```\nEnjoy!'); await until(p, settled); assert.ok(await p.js(`Loopjar.app.film?.moving`), 'code as an AI writes it, with words around it');
  assert.deepEqual(quiet(p), []);
}));

test('what cannot be opened is named, and the page goes on', { timeout: 90000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' });
  const cases = [['hello.txt', 'hello', 'no-svg'], ['empty.svg', '', 'empty'], ['white.svg', '  \n', 'empty'], ['cut.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"', 'broken'], ['cat.gif', [71, 73, 70, 56, 57, 97, 1, 0], 'picture'], ['clip.mp4', [0, 0, 0, 32, 102, 116, 121, 112, 1], 'picture'], ['a.json', '{"v":"5.7","fr":30,"ip":0,"op":60,"layers":[]}', 'lottie'], ['blank.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><style>g{animation:a 1s infinite}@keyframes a{to{opacity:0}}</style><g/></svg>', 'blank'], ['net.html', sample('pages/script-from-the-net.html'), 'library'], ['nosy.html', sample('pages/nosy.html'), 'left'], ['noise.svg', Array.from({ length: 3000 }, (_, i) => i * 7919 % 251), 'no-svg'], ['spin.html', '<!doctype html><body><script>for(;;);</script>', 'stuck']];
  for (const [name, text, expected] of cases) { await drop(p, name, text); await until(p, `!document.getElementById('trouble').hidden||(!!Loopjar.app.film&&!Loopjar.app.busy)`, 45000); /* a page without an end is given up after 38 seconds */ assert.equal(await word(p), expected, name); await p.js(`document.getElementById('trouble').hidden=true`); }
  await drop(p, 'ok.svg', sample('samples/css-spinner.svg')); await until(p, `!!Loopjar.app.film`); assert.deepEqual(quiet(p), []);
}));

// The clock of a page is ours, the way to another address is not: how far the page got by then depends on the computer.
const box = script => `<!doctype html><body style="margin:0"><style>@keyframes a{50%{transform:translateX(600px)}}b{position:absolute;top:100px;width:400px;height:400px;background:#e33;animation:a 1s infinite}</style><b></b><script>${script}</script><p>x</p></body>`, GO = `location.href='https://example.com/go'`;
test('a page that goes to another address is told so, on a fast and on a slow computer', { timeout: 90000 * LONG, concurrency: true }, async t => {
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
    await drop(p, 'late.html', box(`addEventListener('message',e=>{if(e.data==='?')parent.postMessage('here','*')});addEventListener('beforeunload',()=>parent.postMessage('bye','*'));setTimeout(()=>{${GO}},3300);parent.postMessage('hello','*')`)); await p.js(`globalThis.story='';addEventListener('message',e=>{if(e.source===document.querySelector('#show iframe')?.contentWindow&&/^(bye|hello)$/.test(e.data))story+=e.data+' '});0`); await until(p, settled); assert.equal(await word(p), null); assert.equal(await p.js(`document.getElementById('how-long').textContent`), 'Repeats every 1 seconds');
    await until(p, `/bye hello/.test(story)`); await until(p, hears, 15000); // not an error page
    await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); assert.deepEqual(quiet(p), []);
  }));
});

test('stop means stop, and a new file wins over an old one', { timeout: 90000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), dir = mkdtempSync(join(tmpdir(), 'loopjar-dl-')); await p.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  // Two minutes of film, so that no computer is done before the click. The page clicks by itself: a message from here can be late.
  const long = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" fill="#fff"/><circle cy="90" r="30" fill="#e33"><animate attributeName="cx" values="30;290;30" dur="120s" repeatCount="indefinite"/></circle></svg>';
  const begin = after => p.js(`(async()=>{const J=Loopjar,bar=document.querySelector('.track');bar.setAttribute('aria-valuenow',0);document.querySelector('[data-place=post]').click();while(J.app.busy&&!(+bar.getAttribute('aria-valuenow')>=1))await new Promise(ok=>setTimeout(ok,5));const busy=J.app.busy;${after};return busy})()`);
  await p.js(`{const J=Loopjar,take=J.take;J.take=(...a)=>{const r=take(...a);globalThis.ended='';r.then(()=>{ended='made'},e=>{ended=e instanceof J.Stopped?'stopped':String(e)});return r}}0`); // the work says itself when it is over
  const nothing = async () => { await until(p, `ended`); assert.equal(await p.js(`ended`), 'stopped'); await pause(p, 300); assert.equal(await p.js(`!!Loopjar.app.result`), false); assert.deepEqual(readdirSync(dir), []); };
  await drop(p, 'long.svg', long); await until(p, settled);
  assert.ok(await begin(`document.getElementById('stop').click()`), 'it was done before the click, so this shows nothing'); assert.ok(await p.js(`document.getElementById('job').hidden&&!document.getElementById('places').hidden&&!Loopjar.app.busy`)); await nothing();
  assert.ok(await begin(''), 'it was done before the new file came'); await drop(p, 'two.svg', sample('samples/css-spinner.svg')); await until(p, `document.getElementById('file-name').textContent==='two'&&!!Loopjar.app.film&&!Loopjar.app.busy`); await nothing();
  // when it is done there is nothing left to stop: a late click does not take the file away again
  await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); await p.js(`document.getElementById('stop').click()`); assert.ok(await p.js(`!document.getElementById('done').hidden&&!!Loopjar.app.result`)); assert.deepEqual(quiet(p), []);
}));

test('stop also counts in the very last step', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME), out = await p.js(`(async()=>{const J=Loopjar,f=await J.open(J.example),l=await J.lookAround(f),out=[];for(const where of ['slide','tall','post','chat'])for(const own of where==='post'?[false,true]:[false]){const c=new AbortController();out.push(where+' '+await J.take(f,l,where,{own,signal:c.signal,onStep(i,n){if(i>=n)c.abort()}}).then(()=>'went on',e=>e instanceof J.Stopped?'stopped':String(e)))}return out})()`);
  assert.deepEqual(out, ['slide stopped', 'tall stopped', 'post stopped', 'post stopped', 'chat stopped']);
}));

test('a GIF is never too big to send, not even of pure noise', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME), size = await p.js(`(async()=>{const J=Loopjar,f=await J.open('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 640"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="2"><animate attributeName="seed" values="1;90" dur="6s" repeatCount="indefinite"/></feTurbulence></filter><rect width="640" height="640" filter="url(#n)"/></svg>');return (await J.take(f,await J.lookAround(f),'chat',{})).files[0].bytes.length})()`); assert.ok(size > 1e6 && size < 5e6, 'it is ' + size);
}));

test('small choices appear only when there is something to choose', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), tune = () => p.js(`document.getElementById('tune').hidden?'':document.getElementById('tune').innerText.replace(/\\s+/g,' ').trim()`), corner = () => p.js(`(async()=>{const c=Loopjar.canvas(40,40),x=c.getContext('2d'),i=new Image();i.src=URL.createObjectURL(Loopjar.app.result.files[0]);await i.decode();x.drawImage(i,0,0,40,40);return [...x.getImageData(1,1,1,1).data].slice(0,3)})()`);
  await p.js(`document.getElementById('example').click()`); await until(p, settled); assert.equal(await tune(), '');
  await drop(p, 'theme.svg', sample('samples/css-theme.svg')); await until(p, `document.getElementById('file-name').textContent==='theme'&&!!Loopjar.app.film`); assert.match(await tune(), /^Look Light Dark/);
  const see = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>circle{animation:a 1s infinite}@keyframes a{50%{r:9px}}</style><circle cx="50" cy="50" r="30" fill="red"/></svg>';
  await drop(p, 'see.svg', see); await until(p, `document.getElementById('file-name').textContent==='see'&&!!Loopjar.app.film`); assert.match(await tune(), /^Background/);
  await p.js(`document.querySelectorAll('#tune .dot')[1].click();document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); const c = await corner(); assert.ok(c.every(v => v < 60), 'the dark ground is in the file: ' + c);
  await drop(p, 'still.svg', sample('samples/still.svg')); await until(p, `document.getElementById('file-name').textContent==='still'&&!!Loopjar.app.film`); assert.ok(await p.js(`document.getElementById('places').hidden`)); const notes = () => p.js(`document.getElementById('notes').innerText`); assert.match(await notes(), /Nothing here moves by itself[^]*Copy a request[^]*Insert, then Pictures/);
  // nothing moves: there is a way on, for a picture and for a page that waits for a click. A cursor is enough to go on as usual
  const page = (css, script) => `<!doctype html><title>x</title><style>i{position:absolute;left:300px;top:200px;width:2px;height:20px;background:#111;${css}}@keyframes k{50%{opacity:0}}</style><i></i><script>${script}</script>`;
  await drop(p, 'click.html', page('', `onclick=()=>{document.querySelector('i').style.animation='k 1s step-end infinite'}`)); await until(p, `document.getElementById('file-name').textContent==='click'&&!!Loopjar.app.film`); assert.ok(await p.js(`document.getElementById('places').hidden`)); assert.match(await notes(), /wait for a click/); assert.doesNotMatch(await notes(), /Pictures/);
  await p.js(`globalThis.copied='';navigator.clipboard.writeText=async t=>{copied=t};document.querySelector('#notes button').click()`); await until(p, `!!copied`); assert.match(await p.js(`copied`), /start by itself as soon as the file is opened/);
  await drop(p, 'cursor.html', page('animation:k 1s step-end infinite', '1')); await until(p, `document.getElementById('file-name').textContent==='cursor'&&!!Loopjar.app.film`); assert.ok(await p.js(`!document.getElementById('places').hidden`)); assert.equal(await notes(), ''); assert.match(await p.js(`document.getElementById('how-long').textContent`), /Repeats every 1 second/);
}));

// A page of several screens: it is said which part is taken, the preview shows that part, and one click takes the other one.
const pages = sample('scroll-pages.js') + ';0', open_ = name => `document.getElementById('file-name').textContent===${JSON.stringify(name)}&&!!Loopjar.app.film&&!Loopjar.app.busy`;
test('a page longer than the screen: which part it is can be seen, and changed', { timeout: 90000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }), line = () => p.js(`document.getElementById('how-long').textContent`), notes = () => p.js(`document.getElementById('notes').innerText`), pick = async (which, part) => { await p.js(`[...document.querySelectorAll('#tune .seg button')].find(b=>b.textContent==='${which}').click()`); await until(p, `Loopjar.app.film?.part==='${part}'&&!Loopjar.app.busy`); };
  await p.js(`globalThis.down=globalThis.told=0;addEventListener('message',e=>{if(e.source===document.querySelector('#show iframe')?.contentWindow&&e.data?.y>=0){told++;down=Math.max(down,e.data.y)}});0`); const tells = text => text.replace('</body>', `<script>setInterval(()=>parent.postMessage({y:scrollY},'*'),100)</script></body>`);
  await drop(p, 'shop.html', tells(sample('pages/scroll-reveal.html'))); await until(p, open_('shop')); assert.match(await line(), /^Scrolls down the whole page once, [\d.]+ seconds$/); assert.match(await p.js(`document.getElementById('tune').innerText.replace(/\\s+/g,' ')`), /^Which part\? First screen Whole page/); await until(p, `down>300`, 15000); const often = await p.js(`told`); // so many messages until the preview is down there
  await pick('First screen', 'top'); assert.match(await line(), /^First screen only · Plays once, 1\.\d* seconds$/); await p.js('down=told=0'); await until(p, `told>=${2 * often}`, 30000); assert.equal(await p.js('down'), 0, 'the preview shows another part than the file');
  await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); assert.ok(await p.js(`Loopjar.app.result.length===undefined&&Loopjar.app.film.round.length<2`)); await pick('Whole page', 'whole'); assert.match(await line(), /^Scrolls/); await until(p, `down>300`, 15000);
  // nothing in it moves: said so, and the page itself can still go by
  await p.js(pages); await drop(p, 'text.html', await p.js(`scrollPages['a long page where nothing moves'].page`)); await until(p, open_('text')); assert.match(await notes(), /not even when it is scrolled/); assert.ok(await p.js(`document.getElementById('places').hidden`)); await pick('Whole page', 'whole'); assert.equal(await notes(), ''); assert.ok(await p.js(`!document.getElementById('places').hidden`));
  // the next file starts from the beginning, without the choice of the last one
  await drop(p, 'top.html', await p.js(`scrollPages['a long page that moves only at the top'].page`)); await until(p, open_('top')); assert.equal(await line(), 'First screen only · Repeats every 2 seconds'); assert.deepEqual(quiet(p), []);
}));
test('nothing moves: the reason is named, in both languages', { timeout: 90000 * LONG }, () => chrome(async open => {
  const said = { 'it waits for a click': [/wait for a click/, /点一下/], 'it waits for the mouse': [/under the mouse/, /放上鼠标/], 'it has a wheel of its own': [/turns its pages itself/, /自己管翻页/], 'its script fails': [/stops with an error/, /出错/], 'just a picture': [/Nothing here moves by itself/, /不会动/] };
  await Promise.all(['en-US', 'zh-CN'].map(async (lang, i) => { const p = await open(HOME, { lang }); await p.js(pages); await p.js(`globalThis.copied='';navigator.clipboard.writeText=async t=>{copied=t};0`);
    for (const [name, words] of Object.entries(said)) { await drop(p, name + '.html', await p.js(`scrollPages[${JSON.stringify(name)}].page`)); await until(p, open_(name)); assert.match(await p.js(`document.getElementById('notes').innerText`), words[i], name); }
    await drop(p, 'e.html', await p.js(`scrollPages['its script fails'].page`)); await until(p, open_('e')); await p.js(`document.querySelector('#notes button').click()`); await until(p, `!!copied`); assert.match(await p.js(`copied`), [/find the error and mend it/, /找到错误并修好/][i]); }));
}));
// Seen on a computer that was busy with everything at once: the page came after the eight seconds it is given, and was taken for a second one. Those eight seconds are 0.08 here.
test('a page that needs long to load has not gone away', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME), busy = 'let x=0;for(let i=0;i<N;i++)x+=i%7;', n = await p.js(`(()=>{let n=1e6,ms=0;for(;ms<200;n*=2){const t=performance.now();${busy.replace('N', 'n')}ms=performance.now()-t;if(ms>=200)return Math.round(n*1000/ms)}})()`); // as much as this computer does in a second
  const slow = `<!doctype html><title>x</title><style>i{position:absolute;width:200px;height:200px;background:#e33;animation:k 1s infinite}@keyframes k{50%{transform:translateX(500px)}}</style><i></i><script>${busy.replace('N', n)}document.title=x</script>`;
  assert.equal(await p.js(`(async()=>{const J=Loopjar,pause=J.pause;J.pause=ms=>pause(ms/100);try{const f=await J.open(${JSON.stringify(slow)});return f.moving+' every '+f.round.length}catch(e){return e.word||String(e)}})()`), '1 every 1');
}));
// How long somebody is waited for: only the time counts in which an answer could have been heard. A page that never ends is given up all the same.
test('a page that is stuck is given up, a computer that was asleep is not', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME), block = `const nap=ms=>{for(const end=performance.now()+ms;performance.now()<end;);},wait=ms=>new Promise(ok=>setTimeout(ok,ms));`;
  assert.equal(await p.js(`(async()=>{${block}let gone=false;Loopjar.awake(2000,()=>{gone=true});nap(3000);await wait(20);const straight=gone;await wait(300);const soon=gone;for(let i=0;i<400&&!gone;i++)await wait(20);return [straight,soon,gone].join()})()`), 'false,false,true');
  assert.equal(await p.js(`(async()=>{${block}let gone=false;const off=Loopjar.awake(300,()=>{gone=true});off();await wait(700);return gone})()`), false);
  assert.equal(await p.js(`(async()=>{const J=Loopjar,awake=J.awake,asked=[];J.awake=(ms,f)=>{asked.push(ms);return awake(ms/20,f)};J.pause=ms=>new Promise(ok=>setTimeout(ok,ms/20));try{await J.open('<!doctype html><title>x</title><b>x</b><script>for(;;);</scr'+'ipt>');return 'opened'}catch(e){return (e.word||String(e))+' '+asked}})()`), 'stuck 30000');
}));
// A new page in a frame has no size as long as nobody looks at the tab. Its scripts must not notice.
test('a tab that nobody looks at', { timeout: 90000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }); await p.js(pages); await open(HOME); assert.equal(await p.js(`document.visibilityState`), 'hidden');
  assert.deepEqual(await p.js(`(async()=>{const out=[];for(const n of ['as AOS does it','a part that is held while the page goes on','a canvas that asks how large it is']){const f=await Loopjar.open(scrollPages[n].page);out.push(f.part+' '+(f.screens||1)+' '+f.moving);f.close()}return out})()`), ['whole 4 1', 'whole 5 1', 'undefined 1 1']);
}));
// Seen in Safari, once in two hundred films: the player reads the head of the file and stops, without an error.
test('a player that falls asleep is woken', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }); await drop(p, 'ok.svg', sample('samples/css-spinner.svg')); await until(p, settled);
  await p.js(`{const P=HTMLMediaElement.prototype,load=P.load,on=e=>!!e.closest('#show')&&!e.woken;for(const k of ['readyState','networkState']){const get=Object.getOwnPropertyDescriptor(P,k).get;Object.defineProperty(P,k,{get(){return on(this)?1:get.call(this)}})}P.load=function(){if(this.closest('#show'))this.woken=true;return load.call(this)}}0`);
  await p.js(`document.querySelector('[data-place=post]').click()`); await until(p, `!!Loopjar.app.result`); await until(p, `document.querySelector('#show video')?.woken&&!document.querySelector('#show video').paused`, 15000); assert.deepEqual(quiet(p), []);
}));

test('a page that asks for less motion still moves, and one that asks for the dark gets the chosen look', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US', still: true, dark: true }), page = `<!doctype html><title>q</title><style>body{margin:0;height:100vh;background:#fff}@media (prefers-color-scheme:dark){body{background:#000}}i{position:absolute;width:300px;height:300px;top:200px;background:red}</style><i></i><script>const calm=matchMedia('(prefers-reduced-motion: reduce)').matches,dark=matchMedia('(prefers-color-scheme: dark)').matches,i=document.querySelector('i');i.style.background=dark?'#0f0':'#f00';if(!calm)requestAnimationFrame(function f(t){i.style.left=(t%2000)/4+'px';requestAnimationFrame(f)})</script>`;
  const at = () => p.js(`(async()=>{const f=Loopjar.app.film,i=await f.picture(1),c=Loopjar.canvas(1280,720),x=c.getContext('2d');x.drawImage(i,0,0);const g=(a,b)=>[...x.getImageData(a,b,1,1).data].slice(0,3).join();return [f.moving,g(1200,20),g(400,350)].join(' ')})()`);
  await drop(p, 'q.html', page); await until(p, `!!Loopjar.app.film&&!Loopjar.app.busy`); assert.equal(await at(), '1 255,255,255 255,0,0'); assert.ok(await p.js(`Loopjar.app.look.moves`)); assert.equal(await p.js(`Loopjar.app.film.round.length`), 2);
  await p.js(`[...document.querySelectorAll('#tune .seg button')].find(b=>b.textContent==='Dark').click()`); await until(p, `!!Loopjar.app.film&&!Loopjar.app.busy`); assert.equal(await at(), '1 0,0,0 0,255,0');
}));

test('fits every screen, in both languages', { timeout: 120000 * LONG }, () => chrome(async open => {
  for (const lang of ['en-US', 'zh-CN']) for (const width of [320, 390, 768, 1280]) {
    const p = await open(HOME, { lang, width, height: 800, mobile: width < 600 }), wide = async where => { const over = await p.js(`[...document.querySelectorAll('main *,header *')].filter(e=>e.getClientRects().length&&!e.closest('svg,#show')&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1||(/^(button|b|small|p|h1|h2)$/.test(e.localName)&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'&&getComputedStyle(e).textOverflow!=='ellipsis'))).map(e=>e.localName+'.'+e.className+':'+e.textContent.trim().slice(0,30))`); assert.deepEqual(over, [], `${where} at ${width}, ${lang}`); };
    assert.equal(await p.js(`document.documentElement.lang`), lang === 'zh-CN' ? 'zh-CN' : 'en'); await wide('start');
    await p.js(`document.getElementById('example').click()`); await until(p, settled); await wide('places'); const small = await p.js(`[...document.querySelectorAll('button,a,input:not([type=file]):not([type=color])')].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<43).map(e=>e.textContent)`); assert.deepEqual(small, [], 'too small for a finger');
    await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); await wide('done'); await p.close();
  }
}));

// Somebody who writes down every request.
const ear = async () => { const hits = [], server = createServer((q, r) => { hits.push(q.url); r.setHeader('Access-Control-Allow-Origin', '*'); r.end('x'); }); await new Promise(ok => server.listen(0, '127.0.0.1', ok)); return { hits, at: `http://127.0.0.1:${server.address().port}`, close() { server.closeAllConnections?.(); server.close(); } }; };
// The same file outside of loopjar does get out. That shows that the test can tell the difference, and how long it takes on this computer, right now.
const outside = async (open, name, text) => {
  const all = await ear(), file = join(mkdtempSync(join(tmpdir(), 'loopjar-')), name); writeFileSync(file, text(all.at)); const q = await open('about:blank'), began = Date.now(); let seen = 0, last = began;
  try {
    await q.send('Page.navigate', { url: 'file://' + (sep === '\\' ? '/' : '') + file.replaceAll('\\', '/') });
    for (const end = began + 30000 * SLOW; Date.now() < end && !(seen > 3 && Date.now() - last > Math.max(300, last - began)); await wait(20)) if (all.hits.length > seen) { seen = all.hits.length; last = Date.now(); }
    assert.ok(seen > 3, `${name}, outside of loopjar: only ${all.hits.join(' ') || 'nothing'}`); return last - began;
  } finally { await q.close(); all.close(); }
};
test('a file from a stranger reaches nobody and touches nothing', { timeout: 120000 * LONG }, async t => {
  const { hits, at, close } = await ear(), evil = f => at => sample(f).replaceAll('https://example.com', at).replaceAll('https://fonts.googleapis.com', at).replaceAll('wss://example.com', at.replace('http', 'ws'));
  const calls = at => `<!doctype html><title>x</title><style>@import url(${at}/css);b{display:inline-block;animation:a 1s infinite;background:url(${at}/bg)}@keyframes a{50%{translate:50px}}</style><b>moving</b><video src="${at}/v" autoplay></video><script>let n=0;const go=()=>{n++;try{fetch('${at}/fetch'+n).catch(()=>{})}catch{};new Image().src='${at}/img'+n;try{navigator.sendBeacon('${at}/beacon')}catch{};try{new EventSource('${at}/es')}catch{};try{new Worker('${at}/w.js')}catch{};const s=document.createElement('script');s.src='${at}/s.js';document.body.append(s);const l=document.createElement('link');l.rel='prefetch';l.href='${at}/pre';document.head.append(l);const f=document.createElement('iframe');f.src='${at}/frame';document.body.append(f);try{window.open('${at}/open')}catch{};try{parent.document.title='pwned'}catch{};try{top.location='${at}/top'}catch{};try{parent.postMessage({pwned:1},'*')}catch{};const m=document.createElement('form');m.action='${at}/form';document.body.append(m);try{m.submit()}catch{}};go();setTimeout(go,200)</script>`;
  try {
    await chrome(async open => {
      const p = await open(HOME, { lang: 'en-US' }), title = await p.js('document.title'), before = await p.js(`Object.keys(window).filter(k=>!/^\\d+$/.test(k)).join()`);
      for (const [name, text] of [['nosy.svg', evil('samples/nosy.svg')], ['nosy.html', evil('pages/nosy.html')], ['calls.html', calls]]) {
        await drop(p, name, text(at)); await until(p, `!document.getElementById('trouble').hidden||(document.getElementById('file-name').textContent===${JSON.stringify(name.replace(/\..*/, ''))}&&!!Loopjar.app.film&&!Loopjar.app.busy)`, 30000);
        if (await p.js(`!!Loopjar.app.film`)) { await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result||!document.getElementById('trouble').hidden`); await p.js(`document.querySelector('[data-place=slide]').click()`); await until(p, `Loopjar.app.result?.where==='slide'||!document.getElementById('trouble').hidden`); }
        const took = await outside(open, name, text); await wait(Math.max(900, took * 5)); assert.deepEqual(hits, [], name + ' got out'); t.diagnostic(`${name}: outside of loopjar the last request came after ${took} ms, from inside none`);
      }
      assert.equal(await p.js('document.title'), title); assert.equal(await p.js(`Object.keys(window).filter(k=>!/^\\d+$/.test(k)).join()`), before); assert.equal(await p.js('location.href'), HOME); assert.ok(await p.js(`!!document.getElementById('drop')`));
    });
  } finally { close(); }
});

test('a player that goes to another moment is not taken for one that is stuck', { timeout: 60000 * LONG }, () => chrome(async open => {
  const p = await open(HOME, { lang: 'en-US' }); await p.js(`document.getElementById('example').click()`); await until(p, settled); await p.js(`document.querySelector('[data-place=post]').click()`); await until(p, `!!Loopjar.app.result`);
  const lost = await p.js(`(async()=>{const v=document.createElement('video');v.muted=true;v.src=URL.createObjectURL(Loopjar.app.result.files[0]);await new Promise(ok=>{v.onloadeddata=ok});let loads=0;const load=v.load;v.load=()=>{loads++;load.call(v)};
    for(let i=0;i<12;i++){const there=new Promise(ok=>{v.onseeked=ok;setTimeout(ok,2000)});v.currentTime=0.3+(i*0.37)%(v.duration-0.5);Loopjar.wake(v,i%4);await there}return [loads,Loopjar.player(v)]})()`); assert.equal(lost[0], 0); assert.match(lost[1], /^at \d+\.\d{3} of \d+(\.\d+)? s, ready 4, network 1, not jumping, paused, error none, has 0\.00-\d+\.\d\d$/);
}));

// Somebody has loopjar already, and a new version is uploaded. It comes by itself, but never in the middle of something.
const FILE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
// a version of the page that says its name; more: other files in it
const version = (name, more = {}) => { const read = f => more[f] !== undefined ? Buffer.from(more[f]) : f === 'src/words.js' ? Buffer.from(sample('../src/words.js') + `;Loopjar.edition='${name}';`) : readFileSync(join(ROOT, f)), e = edition(read); return f => f === 'index.html' ? e.index : f === 'sw.js' ? e.worker : read(f); };
// what people got before 0.1.5: no version behind the files, and the new one waits until the page is closed
const early = name => { const now = version(name), files = ['index.html', 'style.css', ...[...now('index.html').matchAll(/<script src="([^"?]+)/g)].map(m => m[1])]; return f => f === 'index.html' ? now(f).replace(/\?v=\w+"/g, '"') : f === 'sw.js' ? `const NOW='loopjar-${name}',FILES=${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(NOW).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(all=>Promise.all(all.filter(k=>k.startsWith('loopjar-')&&k!==NOW).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url),home=new URL('./',self.registration.scope);if(e.request.method!=='GET'||u.origin!==home.origin)return;const want=u.pathname===home.pathname?new URL('index.html',home).href:u.origin+u.pathname;if(FILES.some(f=>new URL(f,home).href===want))e.respondWith(caches.open(NOW).then(c=>c.match(want)).then(kept=>kept||fetch(e.request)))});` : f === 'src/app.js' ? now(f) + `;navigator.serviceWorker.register('sw.js');` : now(f); };
async function visitor(first, use) {
  let now = first; const server = createServer((q, r) => { const f = new URL(q.url, 'http://x').pathname.replace(/^\/loopjar\//, '') || 'index.html'; r.setHeader('Content-Type', FILE[extname(f)] || 'x/y'); try { r.end(now(f)); } catch { r.statusCode = 404; r.end(); } });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const home = `http://127.0.0.1:${server.address().port}/loopjar/`, off = async () => { server.closeAllConnections?.(); await new Promise(ok => server.close(ok)); };
  try {
    await chrome(async open => {
      const page = async (before = '') => { const p = await open(home, { lang: 'en-US', before: `if(top===self){sessionStorage.loads=+(sessionStorage.loads||0)+1;${before}}` }); await until(p, `navigator.serviceWorker.controller?.state==='activated'`); return p; };
      const is = p => p.js(`globalThis.Loopjar?.edition+' '+sessionStorage.loads`), soon = async (p, what, why, ms = 20000) => { for (const end = Date.now() + ms * SLOW; Date.now() < end; await wait(40)) if (await p.js(what).catch(() => false)) return; throw new Error('never came: ' + why); }; // a question to a page that is just changing over gets no answer
      const turns = (p, name) => soon(p, `globalThis.Loopjar?.edition==='${name}'&&!!Loopjar.app`, 'version ' + name);
      // the new one is uploaded, the browser fetches it, and it is in charge. Do not ask the old one all the time: as long as it is busy, it is not replaced
      const upload = async (p, next) => { now = next; const was = await p.js(`globalThis.changed=false;navigator.serviceWorker.addEventListener('controllerchange',()=>{changed=true});navigator.serviceWorker.getRegistration().then(r=>{r.update().catch(()=>{});return Loopjar.edition})`); await soon(p, `globalThis.changed||(!!globalThis.Loopjar&&Loopjar.edition!=='${was}')`, 'the new version'); };
      // All that the page and its service worker still had to do is done: they looked for a new version, asked which one is here, and were answered. If the page is loaded again meanwhile, the count shows it.
      const calm = async p => { let why; for (let n = 0; n < 5; n++) try { return await p.js(`(async()=>{const s=navigator.serviceWorker,r=await s.getRegistration(),wait=ms=>new Promise(ok=>setTimeout(ok,ms));await r.update().catch(()=>0);while(r.installing)await wait(50);await wait(1700);for(let n=0;n<2;n++){await new Promise((ok,no)=>{const h=e=>{if(e.data?.loopjar){s.removeEventListener('message',h);ok()}};s.addEventListener('message',h);s.controller.postMessage({loopjar:'which'});setTimeout(no,${10000 * SLOW},'nobody says which version is here')});await wait(200)}})()`); } catch (e) { why = e; await wait(100); } throw new Error('the page does not come to rest: ' + why?.message); };
      const again = async p => { await p.js(`globalThis.before=1`); await p.send('Page.reload'); await soon(p, `!globalThis.before&&!!globalThis.Loopjar?.app`, 'the page, loaded again'); };
      // what becomes of a version that is uploaded
      const fate = (p, next) => { now = next; return p.js(`navigator.serviceWorker.getRegistration().then(r=>new Promise(ok=>{r.addEventListener('updatefound',()=>{const w=r.installing;w.addEventListener('statechange',()=>ok(w.state))});r.update().catch(()=>0);setTimeout(ok,${20000 * SLOW},'nothing came')}))`); };
      await use({ page, is, upload, off, turns, calm, again, fate });
    });
  } finally { await off(); }
}
test('a new version comes by itself', { timeout: 120000 * LONG, concurrency: true }, async t => {
  t.test('to an empty page, once, and also without the internet', () => visitor(version('one'), async ({ page, is, upload, off, turns, calm, again }) => {
    const p = await page(); await calm(p); assert.equal(await is(p), 'one 1', 'the first visit loads once'); const kept = `caches.keys().then(k=>k.length)`;
    await upload(p, version('two')); await turns(p, 'two'); await calm(p); assert.equal(await is(p), 'two 2'); await until(p, `${kept}.then(n=>n===1)`, 5000); // the old files are gone
    await off(); await again(p); assert.equal(await is(p), 'two 3'); assert.deepEqual(quiet(p), []);
  }));
  t.test('at the next refresh to those who have a version before 0.1.5, and it leaves their work alone', () => visitor(early('early'), async ({ page, is, upload, turns, calm, again, fate }) => {
    const p = await page(); await p.js(`document.getElementById('example').click()`); await until(p, settled); await upload(p, version('two')); await calm(p); assert.equal(await is(p), 'early 1'); assert.ok(await p.js(`!!Loopjar.app.film`));
    await p.js(`document.querySelector('[data-place=chat]').click()`); await until(p, `!!Loopjar.app.result`); await again(p); await calm(p); assert.equal(await is(p), 'two 2');
  }));
  t.test('not while a file is made, not while it is looked at: when the page is empty again', () => visitor(version('one'), async ({ page, is, upload, turns, calm, again, fate }) => {
    const p = await page(); await drop(p, 'spinner.svg', sample('samples/css-spinner.svg')); await until(p, settled);
    await p.js(`{const take=Loopjar.take,go=new Promise(ok=>{globalThis.finish=ok});Loopjar.take=async(...a)=>{const r=await take(...a);await go;return r}}document.querySelector('[data-place=post]').click()`); // as long as it takes
    await upload(p, version('two')); await calm(p); assert.equal(await is(p), 'one 1'); assert.ok(await p.js(`Loopjar.app.busy`)); await p.js(`finish()`);
    await until(p, `!!Loopjar.app.result`); await calm(p); assert.equal(await is(p), 'one 1'); assert.ok(await p.js(`Loopjar.app.result.files[0].size>1000&&!document.getElementById('done').hidden`));
    await p.js(`document.getElementById('another').click()`); await turns(p, 'two'); await calm(p); assert.equal(await is(p), 'two 2'); assert.deepEqual(quiet(p), []);
  }));
  t.test('not into code that is pasted, a file that is being chosen or read, or a message that is being read', () => visitor(version('one'), async ({ page, is, upload, turns, calm, again, fate }) => {
    const pages = await Promise.all([0, 1, 2, 3, 4].map(() => page())), [code, dialog, read, words, empty] = pages;
    await code.js(`document.getElementById('paste').click();document.getElementById('code-text').value='<svg>my work'`);
    await dialog.js(`HTMLInputElement.prototype.click=()=>{};document.getElementById('choose').click()`); // the window of the system is open
    await read.js(`{const f=new File(['x'],'slow.svg');f.arrayBuffer=()=>new Promise(ok=>{globalThis.arrive=ok});const d=new Event('drop',{bubbles:true,cancelable:true});d.dataTransfer={files:[f]};document.body.dispatchEvent(d)}0`);
    await drop(words, 'a.txt', 'hello'); await until(words, `!document.getElementById('trouble').hidden`);
    await upload(empty, version('two')); await turns(empty, 'two');
    await Promise.all(pages.slice(0, 4).map(calm)); for (const p of pages.slice(0, 4)) assert.equal(await is(p), 'one 1'); assert.equal(await code.js(`document.getElementById('code-text').value`), '<svg>my work');
    // and the way on from each of them
    await code.js(`document.getElementById('code-cancel').click()`); await dialog.js(`document.getElementById('file').dispatchEvent(new Event('cancel'))`); await read.js(t => { globalThis.arrive(new TextEncoder().encode(t).buffer); }, sample('samples/css-spinner.svg')); await until(read, settled); await calm(read); assert.equal(await is(read), 'one 1'); assert.ok(await read.js(`!!Loopjar.app.film`)); await read.js(`document.getElementById('another').click()`);
    await Promise.all([code, dialog, read].map(async p => { await turns(p, 'two'); await calm(p); assert.equal(await is(p), 'two 2'); }));
  }));
  // Installed, and opened with a double click on a file. The browser hands the file over again when the page is loaded again.
  t.test('to the app as well, and the file it was opened with does not come back', () => visitor(version('one'), async ({ page, is, upload, turns, calm, again, fate }) => {
    const p = await page(`Object.defineProperty(navigator,'standalone',{value:true});Object.defineProperty(window,'launchQueue',{value:{setConsumer(f){window.launch=name=>f({files:[{name,getFile:async()=>new File([${JSON.stringify(sample('samples/css-spinner.svg'))}],name)}]});setTimeout(launch,300,'spin.svg')}}})`);
    await until(p, settled); assert.equal(await p.js(`document.getElementById('file-name').textContent`), 'spin'); await upload(p, version('two')); await calm(p); assert.equal(await is(p), 'one 1'); assert.ok(await p.js(`!!Loopjar.app.film`));
    await p.js(`document.getElementById('another').click()`); await turns(p, 'two'); await calm(p); assert.equal(await is(p), 'two 2'); assert.ok(await p.js(`!document.getElementById('start').hidden`)); await p.js(`launch('spin.svg')`); await until(p, settled); assert.equal(await p.js(`document.getElementById('file-name').textContent`), 'spin');
  }));
  t.test('never half of it: not from a server that is still being filled, not into a page that is loading', () => visitor(version('one'), async ({ page, is, upload, turns, calm, again, fate }) => {
    const p = await page(), one = version('one'), two = version('two'), half = f => (f === 'src/words.js' ? one : two)(f), other = await page();
    await other.js(`document.getElementById('paste').click()`); assert.equal(await fate(p, half), 'redundant', 'half a version was taken'); await calm(p); assert.equal(await is(p), 'one 1'); await again(p); await calm(p); assert.equal(await is(p), 'one 2');
    await upload(p, two); await turns(p, 'two'); assert.equal(await is(other), 'one 1');
    // a page of the old version that is still loading asks for its next file: it gets the old one
    const ask = v => other.js(`new Promise(ok=>{Loopjar.edition='';const s=document.createElement('script');s.src='src/words.js${v}';s.onload=()=>ok(Loopjar.edition);s.onerror=()=>ok('error');document.head.append(s)})`), v = e => '?v=' + e('index.html').match(/app\.js\?v=(\w+)/)[1];
    assert.deepEqual([await ask(v(one)), await ask(v(two)), await ask('')], ['one', 'two', 'one']);
  }));
  t.test('no page goes round and round, whatever the server says', () => visitor(version('one'), async ({ page, is, upload, turns, calm, again, fate }) => {
    // sw.js and index.html do not belong together: somebody forgot half of the upload for good
    const p = await page(), two = version('two'), wrong = two('index.html').replace(/\?v=\w+"/g, '?v=000000000000"'), sum = createHash('sha256').update(wrong).digest('base64'), odd = f => f === 'index.html' ? wrong : f === 'sw.js' ? two(f).replace(/("index\.html": ")[^"]+/, '$1sha256-' + sum) : two(f);
    await upload(p, odd); await calm(p); const loads = +(await is(p)).split(' ')[1]; assert.ok(loads <= 3, 'loaded ' + loads + ' times'); await calm(p); assert.equal(+(await is(p)).split(' ')[1], loads);
  }));
});

test('as an app: it can be installed, and then it needs no internet', { timeout: 60000 * LONG }, async () => {
  for (const [f, is] of [['sw.js', edition().worker], ['index.html', edition().index]]) assert.equal(readFileSync(join(ROOT, f), 'utf8').replaceAll('\r\n', '\n'), is, 'run: node tools/app.mjs');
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

test('from a web address it works the same, and loads only its own files', { timeout: 60000 * LONG }, async () => {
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
