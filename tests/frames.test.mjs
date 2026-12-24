// Our pictures against the same file played by the browser itself and stopped at the same moment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { chrome, ROOT, SLOW } from '../tools/chrome.mjs';
import { comparer } from '../tools/compare.mjs';

const DIR = join(ROOT, 'tests/samples');
// nosy shows a frame we take out, untidy is not well-formed and only we open it, css-use cannot be stopped from outside
const LEAVE = new Set(['nosy.svg', 'untidy.svg', 'css-use.svg']);
const files = readdirSync(DIR).filter(f => f.endsWith('.svg') && !LEAVE.has(f));

// each part has a Chrome of its own: only the tab in front is drawn
const parts = [...[0, 1, 2, 3].map(k => ['light ' + (k + 1), false, files.filter((_, i) => i % 4 === k)]), ['dark', true, files.filter(f => /theme|real/.test(f))]];
test('frames are the same picture', { timeout: 240000 * SLOW, concurrency: true }, async t => {
  for (const [name, dark, list] of parts) t.test(name, () => chrome(async open => {
    const compare = await comparer(open, { dark }), bad = [];
    for (const f of list) for (const r of (await compare(join(DIR, f), { times: 5 })).results) if (r.off > 0.004 || r.mean > 1.2) bad.push(`${f} at ${r.t}s: ${JSON.stringify(r)}`);
    assert.deepEqual(bad, []);
  }));
});
