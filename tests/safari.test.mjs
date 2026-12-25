// The same as places.test.mjs in the engine of Safari. Needs a Mac with the Swift compiler; skipped elsewhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, SLOW } from '../tools/chrome.mjs';

const here = process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0, CI = !!process.env.CI;
const asleep = readFileSync(join(ROOT, 'tests/bad-encoders.js'), 'utf8') + ';typeof VideoEncoder==="function"&&fallAsleep(4+20);Loopjar.patience=2000';
const PARTS = [[['docs/goldfish.svg']], [['tests/pages/script-canvas.html', 'tests/pages/script-dom.html']], [['tests/samples/flat-colours.svg', 'tests/samples/smil-story.svg', 'tests/samples/picture-inside.svg']], [['tests/pages/css-card.html', 'tests/samples/both-kinds.svg', 'tests/samples/css-paints.svg']], [['tests/samples/smil-story.svg'], asleep, 'an encoder that falls asleep'], [[], readFileSync(join(ROOT, 'tests/small-things.js'), 'utf8'), 'small things that move, and what stands still'], [[], readFileSync(join(ROOT, 'tests/scroll-pages.js'), 'utf8'), 'pages that move when they are scrolled']];
// The Macs of GitHub have no graphics card and take six times as long: there one after the other.
test('Safari', { skip: !here && 'needs a Mac', timeout: 600000 * SLOW, concurrency: !CI }, async t => {
  const app = join(mkdtempSync(join(tmpdir(), 'loopjar-')), 'webkit'), built = spawnSync('swiftc', ['-O', join(ROOT, 'tests/webkit.swift'), '-o', app], { encoding: 'utf8' }); assert.equal(built.status, 0, built.stderr);
  let late = false;
  const parts = PARTS.map(([files, first, name]) => [name || files.join(', '), async t => {
    if (late) return t.skip('the one before took too long');
    const text = await new Promise(ok => execFile(app, [ROOT, ...files.map(f => join(ROOT, f))], { maxBuffer: 1 << 26, env: { ...process.env, LIMIT: process.env.LIMIT || (CI ? '420' : '300'), ...(first ? { FIRST: first } : {}) } }, (e, out, err) => ok(out || String(err || e)))), d = JSON.parse(text.split('\n').find(l => l.startsWith('{')) || JSON.stringify({ error: text }));
    const at = d.where ? JSON.parse(d.where) : null; if (d.agent) t.diagnostic(`${d.agent}, VideoEncoder: ${d.encoder}`);
    for (const r of d.results || at?.results || []) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`);
    if (/took too long/.test(d.error)) late = CI; if (at) { const e = at.encoder; t.diagnostic(`STOPPED at "${at.step}", ${at.doing}, for ${at.seconds} s. ${e ? `The encoder (${e.size}, ${e.state}) was given ${e.given} pictures and gave back ${e.back}; ${e.waiting} are waiting, ${e.errors} errors` : 'No encoder was in use'}`); }
    assert.equal(d.error, undefined); assert.deepEqual(d.results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); if (first === asleep && d.encoder === 'function') assert.equal(d.results.filter(r => /by own/.test(r.note)).length, 3, 'the sleeping encoder was not left');
  }]);
  if (CI) for (const [name, run] of parts) await t.test(name, run); else await Promise.all(parts.map(([name, run]) => t.test(name, run)));
});
