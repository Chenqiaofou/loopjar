// Runs inside the page, in any browser: opens animations, takes them everywhere, and looks at the files that came out.
globalThis.checkLoopjar = async function (samples = {}) {
  const J = Loopjar, results = [], wait = ms => new Promise(ok => setTimeout(ok, ms));
  // where it is right now, for a test that runs out of time
  const now = { step: 'start', doing: '', since: performance.now(), encoder: null, results };
  globalThis.whereIsIt = () => JSON.stringify({ ...now, since: undefined, seconds: Math.round((performance.now() - now.since) / 1000), encoder: now.encoder && { ...now.encoder, it: undefined, waiting: now.encoder.it.encodeQueueSize, state: now.encoder.it.state } });
  if (typeof VideoEncoder === 'function') globalThis.VideoEncoder = class extends VideoEncoder {
    constructor(given) { const count = { size: '', given: 0, back: 0, errors: 0 }; super({ output(...a) { count.back++; given.output(...a); }, error(e) { count.errors++; given.error(e); } }); count.it = this; now.encoder = this.count = count; }
    configure(c) { this.count.size = c.width + '×' + c.height + ' ' + c.codec; super.configure(c); }
    encode(...a) { this.count.given++; super.encode(...a); }
  };
  const check = async (name, run) => { const began = performance.now(); Object.assign(now, { step: name, doing: 'making', since: began, encoder: null }); try { const note = await run(); results.push({ name, ok: true, note: note || '', ms: Math.round(performance.now() - began) }); } catch (e) { results.push({ name, ok: false, note: (String(e?.message || e) + (e instanceof J.Trouble || e?.expected || !e?.stack ? '' : ' | thrown at ' + e.stack.split('\n').filter(l => /:\d+:\d+/.test(l)).slice(0, 2).map(l => l.trim().split('/').pop()).join(' < '))).slice(0, 600), ms: Math.round(performance.now() - began) }); } };
  const must = (yes, what) => { if (!yes) throw Object.assign(new Error(what), { expected: true }); }; // what a test finds is no accident: no need to say where
  const looks = film => J.lookAround(film);
  const pixels = (draw, w, h) => { const c = J.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); draw(x); return x.getImageData(0, 0, w, h).data; };
  const apart = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };

  const far = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 240) n++; return n / (a.length / 4); }; // the share of it that is clearly another colour

  // plays the finished video in this browser and holds it against the pictures it was made from
  async function watch(film, look, made, bytes) {
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' }); if (!v.canPlayType('video/mp4; codecs="avc1.640028"')) return NaN; // no H.264 player here: some Linux machines
    const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
    v.style.cssText = 'position:fixed;left:0;top:0;width:32px;height:18px;opacity:.01'; document.body.append(v);
    try {
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('the browser cannot play it: ' + J.player(v))); setTimeout(() => no(new Error('the video did not load: ' + J.player(v))), 60000); J.wake?.(v); v.src = url; });
      must(v.videoWidth === made.width && v.videoHeight === made.height, `size ${v.videoWidth}×${v.videoHeight}, wanted ${made.width}×${made.height}`);
      must(Math.abs(v.duration - made.seconds) < 0.06, `lasts ${v.duration}, wanted ${made.seconds}`);
      const w = 320, h = Math.round(320 * made.height / made.width), m = J.moments(film, made.fps, made.where === 'slide' ? 0.5 : 1.5); let worst = 0, first = null, moves = 0, wrong = 0;
      const box = Math.abs(made.width / made.height - film.width / film.height) > 0.01;
      for (const part of [0, 0.31, 0.62, 0.97]) {
        const i = Math.min(m.count - 1, Math.floor(m.count * part)), round = made.rounds - 1; // the last repetition, which must be as good as the first
        await new Promise((ok, no) => { v.onseeked = ok; const t = v.currentTime = (round * m.count + i + 0.5) / made.fps; setTimeout(() => no(new Error(`could not go to ${t.toFixed(3)} s in the video: ${J.player(v)}`)), 60000); });
        if (v.requestVideoFrameCallback) await Promise.race([new Promise(ok => v.requestVideoFrameCallback(ok)), wait(300)]);
        const img = await film.picture(m.at(i)), a = pixels(x => J.compose(x, w, h, img, film, look, box), w, h);
        let shown = pixels(x => x.drawImage(v, 0, 0, w, h), w, h), d = apart(a, shown); for (let n = 0; n < 40 && (d > 5 || far(a, shown) > 0.004); n++) { await wait(120); shown = pixels(x => x.drawImage(v, 0, 0, w, h), w, h); d = apart(a, shown); }
        worst = Math.max(worst, d); wrong = Math.max(wrong, far(a, shown)); if (first) moves = Math.max(moves, far(first, shown)); first ||= shown; if (worst >= 5 || wrong > 0.004) break; // it is wrong: no need to wait for the others
      }
      must(worst < 5 && wrong <= 0.004, `the video differs from the animation by ${worst.toFixed(1)} of 255, ${(wrong * 100).toFixed(2)} % of it clearly`); must(moves > 0.0002, 'nothing moves in the video'); return worst;
    } finally { v.remove(); URL.revokeObjectURL(url); }
  }
  // what is inside a .zip that is not compressed
  const unzip = b => { const d = new DataView(b.buffer, b.byteOffset), files = {}; let p = 0; while (d.getUint32(p, true) === 0x04034b50) { const size = d.getUint32(p + 18, true), n = d.getUint16(p + 26, true), name = new TextDecoder().decode(b.subarray(p + 30, p + 30 + n)); files[name] = b.subarray(p + 30 + n, p + 30 + n + size); must(J.crc(files[name]) === d.getUint32(p + 14, true), 'checksum of ' + name); p += 30 + n + size; } return files; };

  // a page that goes to another address: how soon that is noticed is different in every browser, what is said is not
  const go = `location.href='https://example.com/go'`, leaves = { 'at once': go, 'when it is there': `addEventListener('load',()=>{${go}})`, 'after a second': `setTimeout(()=>{${go}},1000)`, 'just before the end': `setTimeout(()=>{${go}},2900)` };
  await check('pages that go away', async () => { const said = []; for (const [when, script] of Object.entries(leaves)) { const t = performance.now(); let w; try { (await J.open(`<!doctype html><body><style>@keyframes a{50%{transform:translateX(600px)}}b{position:absolute;width:400px;height:400px;background:#e33;animation:a 1s infinite}</style><b></b><script>${script}</scr` + 'ipt><p>x</p>')).close(); w = 'opened'; } catch (e) { w = e.word || String(e); } said.push(`${when}: ${w} (${Math.round(performance.now() - t)} ms)`); } must(said.every(s => s.includes(': left (')), said.join(', ')); return said.join(', '); });

  // the numbers behind it, for a browser that is not here: what changes in the first three seconds, at full size and from as far away as loopjar looks
  const seenFrom = async film => {
    const said = []; for (const [what, size] of [['full size', 1], ['from further away', Math.min(1, Math.sqrt(40000 / (film.width * film.height)))]]) {
      const w = Math.round(film.width * size), h = Math.round(film.height * size); let first, points = 0, most = 0; const at = new Uint8Array(w * h);
      for (let i = 1; i <= 30; i += size === 1 ? 3 : 1) { const img = await film.picture(i / 10), d = pixels(x => x.drawImage(img, 0, 0, w, h), w, h); first ||= d; for (let p = 0; p < d.length; p += 4) { const v = Math.abs(d[p] - first[p]) + Math.abs(d[p + 1] - first[p + 1]) + Math.abs(d[p + 2] - first[p + 2]); if (v && !at[p >> 2]) { at[p >> 2] = 1; points++; } if (v > most) most = v; } }
      said.push(`${what} ${points} points change, by at most ${most} of 765`);
    } return said.join(', ');
  };
  if (globalThis.smallThings) await check('thin lines, made five times smaller', async () => {
    const said = []; for (const wide of [1, 2, 3, 5]) { const list = [...Array(20)].map((_, i) => 20 + i * 61), img = await J.picture(`<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><foreignObject width="1280" height="720"><div xmlns="http://www.w3.org/1999/xhtml">${list.map(x => `<i style="position:absolute;left:${x}px;top:200px;width:${wide}px;height:60px;background:#000"></i>`).join('')}</div></foreignObject></svg>`), d = pixels(x => { x.fillStyle = '#fff'; x.fillRect(0, 0, 267, 150); x.drawImage(img, 0, 0, 267, 150); }, 267, 150);
      const dark = list.map(x => { let s = 0; for (let c = Math.floor(x / 4.8) - 2; c < x / 4.8 + 4; c++) s += 255 - d[(48 * 267 + c) * 4]; return s / 255 * 4.8 / wide; }); said.push(`${wide} wide: ${dark.filter(v => v < 0.3).length} of 20 are gone, ${dark.filter(v => v > 1.7).length} too wide`); } return said.join('; ');
  });

  // Photos and drawings inside a page have to be there in the first picture that is painted, whole or cut. Every photo here is one that the browser has never seen.
  // An old Safari does not wait for an <img> either, whatever it is told: that is played by taking the word away.
  const asOld = async run => { const own = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...own, set(v) { own.set.call(this, String(v).replace(/%20decoding%3D%22sync%22/g, '')); } }); try { return await run(); } finally { Object.defineProperty(HTMLImageElement.prototype, 'src', own); } };
  if (globalThis.smallThings) for (const old of [false, true]) await check('photos inside a page' + (old ? ', as in an old Safari' : ''), () => (old ? asOld : f => f())(async () => {
    const photo = () => { const c = J.canvas(1280, 720), x = c.getContext('2d'); x.fillStyle = '#07f'; x.fillRect(0, 0, 1280, 720); for (let i = 0; i < 300; i++) { x.fillStyle = `hsl(${Math.random() * 360} 80% 50%)`; x.fillRect(Math.random() * 1280, Math.random() * 720, 9, 9); } x.fillStyle = '#f00'; x.fillRect(440, 160, 400, 400); return c.toDataURL(); };
    const page = (css, body, script) => `<!doctype html><title>x</title><style>body{margin:0}.p{display:block;width:1280px;height:720px}.b{position:absolute;left:20px;top:20px;width:60px;height:60px;background:#111;animation:k 2s infinite}@keyframes k{50%{transform:translateX(300px)}}${css}</style>${body}<i class="b"></i>${script ? `<script>${script}</scr` + 'ipt>' : ''}`;
    const draws = `const c=document.querySelector('canvas'),x=c.getContext('2d');requestAnimationFrame(function f(t){x.fillStyle='hsl('+t/9+' 90% 50%)';x.fillRect(0,0,1280,720);x.fillStyle='#f00';x.fillRect(440,160,400,400);requestAnimationFrame(f)})`;
    const kinds = { 'a background': u => page(`.p{background:url(${u}) 0 0/100% 100%}`, '<div class="p"></div>'), 'a background in quotes, with a script': u => page('', `<div class="p" style="background-image:url('${u}')"></div>`, '1'), 'an img': u => page('', `<img class="p" src="${u}">`), 'an img, with a script': u => page('', `<img class="p" src="${u}">`, '1'), 'a drawing': () => page('', '<canvas class="p" width="1280" height="720"></canvas>', draws) };
    const x = J.canvas(160, 90).getContext('2d', { willReadFrequently: true }), lost = [], red = () => { const p = x.getImageData(80, 45, 1, 1).data; return p[0] > 200 && p[1] < 60 && p[2] < 60; };
    for (const [kind, text] of Object.entries(kinds)) for (const cut of [false, true]) {
      const film = await J.open(text(photo())), gone = []; for (const t of [0.13, 0.37, 0.61, 1.23]) { const img = await film.picture(t); x.fillStyle = '#fff'; x.fillRect(0, 0, 160, 90); cut ? x.drawImage(img, -560, -315, 1280, 720) : x.drawImage(img, 0, 0, 160, 90); if (!red()) gone.push(t); }
      film.close?.(); if (gone.length) lost.push(`${kind}${cut ? ', cut' : ''} at ${gone.join(', ')} s`);
    }
    must(!lost.length, 'not there: ' + lost.join('; ')); return `${await J.comesLate() ? 'they come late here, and are waited for' : 'they are there at once'}`;
  }));

  // tests/small-things.js, if it is there: is it seen that something moves, and how long it takes?
  for (const [name, [text, want, once]] of Object.entries(globalThis.smallThings || {})) await check(name, async () => {
    const film = await J.open(text), r = film.round, right = want === null ? !film.moving : film.moving && !r.unsure && r.loops === !once && Math.abs(r.length - want) <= (once ? 0.25 : 0.001), far = !right || /cursor/.test(name) ? '; ' + await seenFrom(film) : ''; film.close(); const got = !film.moving ? 'does not move' : r.unsure ? 'moves, how long is not clear' : `${r.loops ? 'every' : 'once,'} ${r.length} s`;
    must(right, `${got}, wanted ${want === null ? 'does not move' : `${once ? 'once,' : 'every'} ${want} s`}${far}`); return got + far;
  });

  // tests/scroll-pages.js, if it is there: which part of the page is taken, is everything there when it goes by, and if nothing moves, is it said why?
  for (const [name, { page, want, why, shows, seconds, long, bar, held, css }] of Object.entries(globalThis.scrollPages || {})) await check(name, async () => {
    const film = await J.open(page), r = film.round, known = !css || CSS.supports(css);
    try {
      const got = (film.moving ? `${film.part || 'one screen'}, ${r.unsure ? 'not clear' : r.loops ? 'every' : 'once,'} ${+r.length.toFixed(2)} s` : 'does not move' + (film.why ? ': ' + film.why : '')) + (film.screens ? `, ${film.screens.toFixed(1)} screens` : '');
      if (!known) { must(!film.moving && film.why === 'browser', got + ', wanted: this browser does not know it'); return got; }
      if (want === 'still') { must(!film.moving && (why === undefined || (film.why || '') === why) && !!film.screens === !!long, `${got}, wanted does not move${why ? ': ' + why : ''}`); return got; }
      must(film.moving && !r.unsure && r.loops === (want === 'every') && (film.part === 'whole') === (want === 'down') && (!seconds || Math.abs(r.length - seconds) <= (r.loops ? 0.001 : 0.25)) && !!film.screens === !!(long || want === 'down'), `${got}, wanted ${want} ${seconds || ''}`);
      if (want !== 'down') return got;
      const g = film.glide, when = y => { let a = 0, b = g.wait + g.go; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (J.glide(m, g) < y) a = m; else b = m; } return Math.max(g.wait, b); };
      const see = async t => { const c = J.canvas(film.width, film.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(await film.picture(t), 0, 0); return (a, b, colour) => { const p = x.getImageData(a, b, 1, 1).data; return [1, 3, 5].every((at, i) => Math.abs(parseInt(colour.slice(at, at + 2), 16) - p[i]) < 12); }; };
      const blue = '#0077ff', red = '#ee3333', view = 720;
      must(g.far === view * (held ? 4 : 3) && J.glide(r.length, g) === g.far, `it goes down ${g.far}`);
      for (let n = 1; n <= (shows || 0); n++) { must((await see(when(view * (n - 1))))(400, 420, blue), `part ${n} is not there when it goes by`); if (n > 1) must(!(await see(when(view * (n - 1) - 560)))(400, 700, blue), `part ${n} is there too early`); }
      if (bar) for (const part of [0.25, 0.75, 0.95]) { const is = await see(when(g.far * part)); must(is(1280 * part - 24, 6, red) && !is(1280 * part + 24, 6, red), 'the bar is wrong at ' + part); }
      if (held) { for (const part of [0.1, 0.5, 0.9]) { const is = await see(when(view + part * 1440)); must(is(160 + part * 900, 360, '#ffdd00') && is(50, 650, '#111133'), 'what is held is wrong at ' + part); } for (const t of [g.wait, r.length]) must((await see(t))(640, 30, red), 'the head of the page is gone'); }
      const is = await see(r.length); must(is(400, 420, blue), 'it does not end at the end'); return got;
    } finally { film.close?.(); }
  });
  if (globalThis.scrollWays) await check('animation-timeline, held against the browser itself', async () => {
    if (!CSS.supports('animation-timeline: view()')) return 'this browser does not know it';
    const base = 'body{margin:0;font:20px sans-serif}section{height:720px;padding:120px}.r{width:600px;height:360px;background:#07f}@keyframes in{from{opacity:.1;transform:translateY(80px)}to{opacity:1;transform:none}}', body = [1, 2, 3, 4].map(n => `<section><div class="r" id="r${n}">${n}</div></section>`).join(''), wrong = []; let worst = 0;
    for (const [way, css] of Object.entries(scrollWays)) {
      const text = `<!doctype html><title>x</title><style>${base}${css}</style><body>${body}`, f = document.createElement('iframe'); f.style.cssText = 'position:fixed;left:0;top:0;width:1280px;height:720px;z-index:99'; const there = new Promise(ok => f.onload = ok); f.srcdoc = text; document.body.append(f); await there; const w = f.contentWindow, film = await J.open(text, { part: 'whole' });
      for (const t of [1.8, 3, 4.1, 5.3, 9]) {
        const y = Math.round(J.glide(t, film.glide)), s = new DOMParser().parseFromString(await film.frame(t), 'text/xml'), ours = [1, 2, 3, 4].map(n => { const m = (s.querySelector('#r' + n).getAttribute('style') || '').match(/opacity: ([\d.e-]+)/); return m ? +m[1] : 1; }), real = () => ours.map((_, i) => +w.getComputedStyle(w.document.getElementById('r' + (i + 1))).opacity);
        w.scrollTo(0, y); await wait(60); for (let n = 0; n < 400 && real().some((v, i) => Math.abs(v - ours[i]) > 0.02); n++) await wait(60); // a busy browser moves its animations later
        for (const n of [1, 2, 3, 4]) { const d = Math.abs(real()[n - 1] - ours[n - 1]); worst = Math.max(worst, d); if (d > 0.02) wrong.push(`${way} at ${t} s: box ${n} is ${ours[n - 1]}, wanted ${real()[n - 1]}`); }
      }
      film.close(); f.remove();
    }
    must(!wrong.length, wrong.slice(0, 4).join('; ')); return `${Object.keys(scrollWays).length} ways, at most ${worst.toFixed(3)} apart`;
  });
  // the margin of a page is the browser's own wish: any rule of the page wins, also a star
  if (globalThis.scrollPages) await check('a star takes the margin away', async () => { const film = await J.open('<!doctype html><title>x</title><style>*{margin:0}.a{height:720px;background:#e33;animation:k 1s infinite}@keyframes k{50%{opacity:.5}}</style><body><div class="a"></div>'), c = J.canvas(film.width, film.height), x = c.getContext('2d'); x.drawImage(await film.picture(0), 0, 0); film.close?.(); const p = [...x.getImageData(2, 2, 1, 1).data].join(); must(p === '238,51,51,255', 'the corner is ' + p); return p; });

  // the bar of a GIF ends at the end, not a hair beside it, however many pictures there are (n * 0.1 + n * 0.9 is not always n)
  if (globalThis.scrollPages) await check('the bar ends at the end', async () => { const c = J.canvas(16, 16), wrong = []; for (const n of [7, 13, 21, 31, 99, 208]) { let last; await J.take({ width: 16, height: 16, round: { from: 0, length: n / 25, loops: true }, picture: async () => c }, { ground: null, seeThrough: false }, 'chat', { onStep: f => { last = f; } }); if (last !== 1) wrong.push(n + ': ' + last); } must(!wrong.length, wrong.join('; ')); return '6 lengths'; });

  const all = { ...(samples.goldfish === null ? {} : { goldfish: J.example }), ...samples }; if (all.goldfish === null) delete all.goldfish;
  for (const [name, text] of Object.entries(all)) {
    let film, look; await check(name + ': opens', async () => { film = await J.open(text); look = await looks(film); must(!look.empty, 'nothing to see'); must(look.moves, 'nothing moves'); return `${film.width}×${film.height}, ${film.round.length.toFixed(2)} s`; });
    if (!look) continue;
    for (const own of name === 'goldfish' ? [false, true] : [false]) for (const where of own ? ['post'] : ['slide', 'tall', 'post', 'chat']) await check(`${name}: ${where}${own ? ', without the browser’s encoder' : ''}`, async () => {
      const steps = []; const r = await J.take(film, look, where, { name, own, onStep: (i, n) => steps.push(i / n) }); r.where = where;
      must(steps.length > 1 && steps.at(-1) === 1 && steps.every((s, i) => !i || s >= steps[i - 1] - 1e-9), 'progress goes forward to the end, not ' + steps.slice(-3).join(' '));
      if (where === 'chat') {
        const f = r.files[0]; must(f.bytes.length <= 5e6, 'too big to send: ' + f.bytes.length); const img = new Image(); img.src = URL.createObjectURL(new Blob([f.bytes], { type: 'image/gif' })); await img.decode(); must(img.naturalWidth === r.width && img.naturalHeight === r.height, 'size of the GIF');
        const w = 200, h = Math.round(200 * r.height / r.width), still = await film.picture(film.round.from); const d = apart(pixels(x => J.compose(x, w, h, still, film, look), w, h), pixels(x => x.drawImage(img, 0, 0, w, h), w, h)); must(d < 9, 'first picture of the GIF differs by ' + d.toFixed(1)); return `${(f.bytes.length / 1e3).toFixed(0)} KB, ${r.frames} pictures`;
      }
      const mp4 = r.files.find(f => f.type === 'video/mp4').bytes; now.doing = 'playing'; const d = await watch(film, r.look, r, mp4);
      if (where === 'tall') must(r.width * 16 === r.height * 9, 'not 9:16');
      if (where === 'slide') { const inside = unzip(r.files[0].bytes), video = Object.keys(inside).find(n => n.endsWith('.mp4')); must(video && inside[video].length === mp4.length, 'the video is not in the slide'); for (const [n, b] of Object.entries(inside)) if (/\.(xml|rels)$/.test(n)) must(!new DOMParser().parseFromString(new TextDecoder().decode(b), 'application/xml').querySelector('parsererror'), n + ' is not good XML'); }
      return `${r.width}×${r.height}, by ${r.by}, ${Number.isNaN(d) ? 'not looked at: this browser cannot play H.264' : 'differs by ' + d.toFixed(2)}`;
    });
    film.close?.();
  }
  return results;
};
