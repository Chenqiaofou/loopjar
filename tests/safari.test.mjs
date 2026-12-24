// The same as places.test.mjs in the engine of Safari. Needs a Mac with the Swift compiler; skipped elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, SLOW } from '../tools/chrome.mjs';

const here = process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0;
test('Safari', { skip: !here && 'needs a Mac', timeout: 600000 * SLOW, concurrency: true }, async t => {
  const app = join(mkdtempSync(join(tmpdir(), 'loopjar-')), 'webkit'), built = spawnSync('swiftc', ['-O', join(ROOT, 'tests/webkit.swift'), '-o', app], { encoding: 'utf8' }); assert.equal(built.status, 0, built.stderr);
  for (const files of [['samples/flat-colours.svg', 'samples/smil-story.svg', 'samples/picture-inside.svg'], ['pages/script-canvas.html', 'pages/script-dom.html'], ['pages/css-card.html', 'samples/both-kinds.svg', 'samples/css-paints.svg']]) t.test(files.join(', '), async t => {
    const text = await new Promise(ok => execFile(app, [ROOT, ...files.map(f => join(ROOT, 'tests', f))], { maxBuffer: 1 << 26 }, (e, out, err) => ok(out || String(err || e)))), d = JSON.parse(text.split('\n').find(l => l.startsWith('{')) || JSON.stringify({ error: text }));
    assert.equal(d.error, undefined); t.diagnostic(`${d.agent}, VideoEncoder: ${d.encoder}`); for (const r of d.results) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`);
    assert.deepEqual(d.results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []);
  });
});
