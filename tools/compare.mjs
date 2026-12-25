// Is a frame of ours the same picture as the original, played by the browser and stopped at that moment?
//   node tools/compare.mjs file.svg ...      add --out folder to keep the pictures that differ
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chrome, HOME } from './chrome.mjs';

export async function comparer(open, { dark = false, scale = 1 } = {}) {
  const ours = await open(HOME, { dark }), plain = await open('about:blank', { dark, scale });
  // -> [{ t, mean, off }]: average difference (0..255) and the share of pixels that are clearly different
  return async function compare(file, { times = 6, out } = {}) {
    open.note = basename(file) + ', opening it';
    const info = await ours.js(async (text, dark) => {
      const keep = Loopjar.speedOf; Loopjar.speedOf = () => 1; // the original does not adjust its speeds
      try { window.film = await Loopjar.openSvg(text, { dark }); } finally { Loopjar.speedOf = keep; }
      window.still = Loopjar.speedOf; return { w: film.width, h: film.height, round: film.round, moving: film.moving };
    }, readFileSync(file, 'utf8'), dark);
    const w = Math.ceil(info.w), h = Math.ceil(info.h);
    await plain.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: false });
    await plain.go(pathToFileURL(file).href);
    const results = [], span = info.round.length || 1;
    for (let i = 0; i < times; i++) {
      const t = info.round.from + span * (i + 0.37) / times, note = `${basename(file)} at ${t.toFixed(2)} s, `; open.note = note + 'the browser plays it';
      await plain.js(async t => { const r = document.documentElement; r.pauseAnimations?.(); r.setCurrentTime?.(t); for (const a of document.getAnimations({ subtree: true })) { a.pause(); a.currentTime = t * 1000; } await new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))); }, t);
      open.note = note + 'a photo of the browser'; const native = await plain.shot({ x: 0, y: 0, width: w, height: h });
      open.note = note + 'our picture'; const r = await ours.js(async (native, t, scale) => {
        const J = Loopjar, keep = J.speedOf; J.speedOf = () => 1; const frame = film.frame(t); J.speedOf = keep;
        const a = new Image(); a.src = 'data:image/png;base64,' + native; await a.decode();
        const W = a.naturalWidth, H = a.naturalHeight, draw = async img => { const c = J.canvas(W, H), x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0, film.width * scale, film.height * scale); return { c, d: x.getImageData(0, 0, W, H).data }; };
        const A = await draw(Object.assign(a, {})), B = await draw(await J.picture(frame));
        let sum = 0, off = 0; for (let i = 0; i < A.d.length; i += 4) { const d = Math.max(Math.abs(A.d[i] - B.d[i]), Math.abs(A.d[i + 1] - B.d[i + 1]), Math.abs(A.d[i + 2] - B.d[i + 2])); sum += d; if (d > 48) off++; }
        const n = A.d.length / 4; return { mean: sum / n, off: off / n, a: A.c.toDataURL(), b: B.c.toDataURL() };
      }, native, t, scale);
      if (out && (r.off > 0.002 || r.mean > 1)) { mkdirSync(out, { recursive: true }); const n = join(out, basename(file, '.svg') + '-' + i); writeFileSync(n + '-original.png', Buffer.from(r.a.split(',')[1], 'base64')); writeFileSync(n + '-ours.png', Buffer.from(r.b.split(',')[1], 'base64')); }
      results.push({ t: +t.toFixed(3), mean: +r.mean.toFixed(3), off: +r.off.toFixed(5) });
    }
    return { ...info, results };
  };
}

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), at = args.indexOf('--out'), out = at < 0 ? null : args.splice(at, 2)[1], d = args.indexOf('--dark'), dark = d >= 0 && !!args.splice(d, 1);
  await chrome(async open => {
    const compare = await comparer(open, { dark });
    for (const f of args) try { const r = await compare(f, { out }); const worst = r.results.reduce((m, x) => x.off > m.off ? x : m), mean = Math.max(...r.results.map(x => x.mean)); console.log(`${worst.off > 0.002 || mean > 1 ? '✗' : '✓'} ${basename(f)}  ${r.w}×${r.h}  ${r.round.from.toFixed(2)}+${r.round.length.toFixed(2)}s ${r.round.loops ? 'loops' : 'once'}${Object.keys(r.round.speeds).length ? '' : ''}  mean ${mean}  off ${worst.off} at ${worst.t}s`); } catch (e) { console.log(`✗ ${basename(f)}  ${String(e.message || e).split('\n')[0]}`); }
  });
}
