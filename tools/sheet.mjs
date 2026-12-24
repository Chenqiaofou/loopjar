// Moments of an animation on one sheet, to look at closely:  node tools/sheet.mjs file.svg sheet.png [count] [width of each] [columns] [from-to]
import { readFileSync, writeFileSync } from 'node:fs';
import { chrome, HOME } from './chrome.mjs';
const [file, out, count = 12, width = 420, cols = 4, span] = process.argv.slice(2);
await chrome(async open => {
  const p = await open(HOME);
  const png = await p.js(async (text, n, w, cols, span) => {
    const J = Loopjar, f = await J.open(text), look = await J.lookAround(f), h = Math.round(w * f.height / f.width), rows = Math.ceil(n / cols), c = J.canvas(w * cols, h * rows), x = c.getContext('2d'), one = J.canvas(w, h);
    const [a, b] = span ? span.split('-').map(Number) : [f.round.from, f.round.from + f.round.length];
    for (let i = 0; i < n; i++) { J.compose(one.getContext('2d'), w, h, await f.picture(a + (b - a) * i / n), f, look); x.drawImage(one, i % cols * w, Math.floor(i / cols) * h); }
    return c.toDataURL();
  }, readFileSync(file, 'utf8'), +count, +width, +cols, span);
  writeFileSync(out, Buffer.from(png.split(',')[1], 'base64'));
});
