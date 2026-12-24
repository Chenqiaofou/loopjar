// The whole way without the page around it:  node tools/take.mjs slide,tall,post,chat outfolder file.svg ...
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { chrome, HOME } from './chrome.mjs';

export async function take(page, file, where, given = {}) {
  await page.js(async (text, dark) => { window.film = await Loopjar.open(text, { dark }); window.look = await Loopjar.lookAround(film); }, readFileSync(file, 'utf8'), !!given.dark);
  return page.js(async (where, name, given) => {
    const t0 = performance.now(), r = await Loopjar.take(film, look, where, { name, ...given }), ms = performance.now() - t0;
    const read = b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(new Blob([b])); });
    return { where, ms: Math.round(ms), by: r.by, width: r.width, height: r.height, frames: r.frames, rounds: r.rounds, seconds: r.seconds, look, round: { ...film.round, speeds: [...film.round.speeds] }, files: await Promise.all(r.files.map(async f => ({ name: f.name, size: f.bytes.length, base64: await read(f.bytes) }))) };
  }, where, basename(file, extname(file)), given);
}

if (process.argv[1] === import.meta.filename) {
  const own = process.argv.includes('--own'), [wheres, out, ...files] = process.argv.slice(2).filter(a => a !== '--own'); mkdirSync(out, { recursive: true });
  await chrome(async open => {
    const jobs = files.flatMap(f => wheres.split(',').map(w => [f, w]));
    await Promise.all(Array.from({ length: Math.min(4, jobs.length) }, async () => { const page = await open(HOME); for (let j; (j = jobs.shift());) try {
      const r = await take(page, j[0], j[1], { own }); for (const f of r.files) { writeFileSync(join(out, f.name.replace(/(\.\w+)$/, j[1] === 'slide' || j[1] === 'tall' ? '$1' : `-${j[1]}$1`)), Buffer.from(f.base64, 'base64')); }
      console.log(basename(j[0]), j[1], `${r.width}×${r.height}`, r.frames + (r.rounds > 1 ? '×' + r.rounds : '') + ' pictures', r.seconds.toFixed(2) + 's', r.files.map(f => (f.size / 1e6).toFixed(2) + 'MB').join(' + '), r.by, r.ms + 'ms', JSON.stringify(r.look));
    } catch (e) { console.log(basename(j[0]), j[1], '✗', String(e.message || e).slice(0, 300)); } }));
  });
}
