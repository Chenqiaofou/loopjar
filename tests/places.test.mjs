// Takes animations to every place and plays what comes out (tests/in-page.js), in Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chrome, HOME, ROOT, SLOW } from '../tools/chrome.mjs';

const inPage = readFileSync(join(ROOT, 'tests/in-page.js'), 'utf8'), sample = f => [f, readFileSync(join(ROOT, 'tests', f), 'utf8')];
const PARTS = {
  'the goldfish, a story that plays once, a spinner': ['samples/smil-story.svg', 'samples/css-spinner.svg'],
  'pages, with and without scripts': ['pages/css-card.html', 'pages/script-canvas.html', 'pages/script-dom.html'],
  'colours, odd shapes and pictures': ['samples/flat-colours.svg', 'samples/odd-size.svg', 'samples/picture-inside.svg', 'samples/both-kinds.svg', 'pages/poster.html'],
};
test('every place', { timeout: 400000 * SLOW, concurrency: true }, async t => {
  for (const [name, files] of Object.entries(PARTS)) t.test(name, () => chrome(async open => {
    const p = await open(HOME); await p.js(inPage + ';0');
    const results = await p.js(`checkLoopjar(${JSON.stringify({ ...(name.includes('goldfish') ? {} : { goldfish: null }), ...Object.fromEntries(files.map(sample)) })})`);
    for (const r of results) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`);
    assert.deepEqual(results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); assert.ok(results.length >= files.length * 5);
  }));
});
