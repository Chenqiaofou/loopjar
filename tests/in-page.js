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
  const check = async (name, run) => { const began = performance.now(); Object.assign(now, { step: name, doing: 'making', since: began, encoder: null }); try { const note = await run(); results.push({ name, ok: true, note: note || '', ms: Math.round(performance.now() - began) }); } catch (e) { results.push({ name, ok: false, note: (String(e?.message || e) + (e instanceof J.Trouble || !e?.stack ? '' : ' | ' + e.stack.split('\n').slice(1, 3).map(l => l.trim().split('/').pop()).join(' < '))).slice(0, 400), ms: Math.round(performance.now() - began) }); } };
  const must = (yes, what) => { if (!yes) throw new Error(what); };
  const looks = film => J.lookAround(film);
  const pixels = (draw, w, h) => { const c = J.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }); draw(x); return x.getImageData(0, 0, w, h).data; };
  const apart = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4 * 3); };

  // plays the finished video in this browser and holds it against the pictures it was made from
  async function watch(film, look, made, bytes) {
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' }); if (!v.canPlayType('video/mp4; codecs="avc1.640028"')) return NaN; // no H.264 player here: some Linux machines
    const url = URL.createObjectURL(new Blob([bytes], { type: 'video/mp4' }));
    v.style.cssText = 'position:fixed;left:0;top:0;width:32px;height:18px;opacity:.01'; document.body.append(v);
    try {
      await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = () => no(new Error('the browser cannot play it: ' + v.error?.message)); setTimeout(() => no(new Error('the video did not load')), 15000); v.src = url; });
      must(v.videoWidth === made.width && v.videoHeight === made.height, `size ${v.videoWidth}×${v.videoHeight}, wanted ${made.width}×${made.height}`);
      must(Math.abs(v.duration - made.seconds) < 0.06, `lasts ${v.duration}, wanted ${made.seconds}`);
      const w = 320, h = Math.round(320 * made.height / made.width), m = J.moments(film, made.fps, made.where === 'slide' ? 0.5 : 1.5); let worst = 0;
      const box = Math.abs(made.width / made.height - film.width / film.height) > 0.01;
      for (const part of [0, 0.31, 0.62, 0.97]) {
        const i = Math.min(m.count - 1, Math.floor(m.count * part)), round = made.rounds - 1; // the last repetition, which must be as good as the first
        await new Promise((ok, no) => { v.onseeked = ok; v.currentTime = (round * m.count + i + 0.5) / made.fps; setTimeout(() => no(new Error('could not go to a moment in the video')), 15000); });
        if (v.requestVideoFrameCallback) await Promise.race([new Promise(ok => v.requestVideoFrameCallback(ok)), wait(300)]);
        const img = await film.picture(m.at(i)), a = pixels(x => J.compose(x, w, h, img, film, look, box), w, h);
        let d = apart(a, pixels(x => x.drawImage(v, 0, 0, w, h), w, h)); for (let n = 0; n < 4 && d > 5; n++) { await wait(120); d = Math.min(d, apart(a, pixels(x => x.drawImage(v, 0, 0, w, h), w, h))); }
        worst = Math.max(worst, d);
      }
      must(worst < 5, `the video differs from the animation by ${worst.toFixed(1)} of 255`); return worst;
    } finally { v.remove(); URL.revokeObjectURL(url); }
  }
  // what is inside a .zip that is not compressed
  const unzip = b => { const d = new DataView(b.buffer, b.byteOffset), files = {}; let p = 0; while (d.getUint32(p, true) === 0x04034b50) { const size = d.getUint32(p + 18, true), n = d.getUint16(p + 26, true), name = new TextDecoder().decode(b.subarray(p + 30, p + 30 + n)); files[name] = b.subarray(p + 30 + n, p + 30 + n + size); must(J.crc(files[name]) === d.getUint32(p + 14, true), 'checksum of ' + name); p += 30 + n + size; } return files; };

  // a page that goes to another address: how soon that is noticed is different in every browser, what is said is not
  const go = `location.href='https://example.com/go'`, leaves = { 'at once': go, 'when it is there': `addEventListener('load',()=>{${go}})`, 'after a second': `setTimeout(()=>{${go}},1000)`, 'just before the end': `setTimeout(()=>{${go}},2900)` };
  await check('pages that go away', async () => { const said = []; for (const [when, script] of Object.entries(leaves)) { const t = performance.now(); let w; try { (await J.open(`<!doctype html><body><style>@keyframes a{50%{transform:translateX(600px)}}b{position:absolute;width:400px;height:400px;background:#e33;animation:a 1s infinite}</style><b></b><script>${script}</scr` + 'ipt><p>x</p>')).close(); w = 'opened'; } catch (e) { w = e.word || String(e); } said.push(`${when}: ${w} (${Math.round(performance.now() - t)} ms)`); } must(said.every(s => s.includes(': left (')), said.join(', ')); return said.join(', '); });

  // tests/small-things.js, if it is there: is it seen that something moves, and how long it takes?
  for (const [name, [text, want, once]] of Object.entries(globalThis.smallThings || {})) await check(name, async () => {
    const film = await J.open(text), r = film.round; film.close(); const got = !film.moving ? 'does not move' : r.unsure ? 'moves, how long is not clear' : `${r.loops ? 'every' : 'once,'} ${r.length} s`;
    must(want === null ? !film.moving : film.moving && !r.unsure && r.loops === !once && Math.abs(r.length - want) <= (once ? 0.25 : 0.001), `${got}, wanted ${want === null ? 'does not move' : `${once ? 'once,' : 'every'} ${want} s`}`); return got;
  });

  const all = { ...(samples.goldfish === null ? {} : { goldfish: J.example }), ...samples }; if (all.goldfish === null) delete all.goldfish;
  for (const [name, text] of Object.entries(all)) {
    let film, look; await check(name + ': opens', async () => { film = await J.open(text); look = await looks(film); must(!look.empty, 'nothing to see'); must(look.moves, 'nothing moves'); return `${film.width}×${film.height}, ${film.round.length.toFixed(2)} s`; });
    if (!look) continue;
    for (const own of name === 'goldfish' ? [false, true] : [false]) for (const where of own ? ['post'] : ['slide', 'tall', 'post', 'chat']) await check(`${name}: ${where}${own ? ', without the browser’s encoder' : ''}`, async () => {
      const steps = []; const r = await J.take(film, look, where, { name, own, onStep: (i, n) => steps.push(i / n) }); r.where = where;
      must(steps.length > 1 && steps.at(-1) === 1 && steps.every((s, i) => !i || s >= steps[i - 1] - 1e-9), 'progress goes forward to the end');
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
