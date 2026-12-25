// Our pictures against the same file played by the browser itself and stopped at the same moment.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chrome, CHROME, LONG, ROOT, SLOW } from '../tools/chrome.mjs';
import { comparer } from '../tools/compare.mjs';

const DIR = join(ROOT, 'tests/samples');
// nosy shows a frame we take out, untidy is not well-formed and only we open it, css-use cannot be stopped from outside
const LEAVE = new Set(['nosy.svg', 'untidy.svg', 'css-use.svg']);
const files = readdirSync(DIR).filter(f => f.endsWith('.svg') && !LEAVE.has(f));

// each part has a Chrome of its own: only the tab in front is drawn
const parts = [...[0, 1, 2, 3].map(k => ['light ' + (k + 1), false, files.filter((_, i) => i % 4 === k)]), ['dark', true, files.filter(f => /theme|real/.test(f))]];
test('frames are the same picture', { timeout: 240000 * LONG, concurrency: true }, async t => {
  for (const [name, dark, list] of parts) t.test(name, () => chrome(async open => {
    const compare = await comparer(open, { dark }), bad = [];
    for (const f of list) for (const r of (await compare(join(DIR, f), { times: 5 })).results) if (r.off > 0.004 || r.mean > 1.2) bad.push(`${f} at ${r.t}s: ${JSON.stringify(r)}`);
    assert.deepEqual(bad, []);
  }, { patience: 30000 * SLOW, limit: 100000 * SLOW }));
});

// One Chrome that stops answering must not hold up everything else for ever: it is shut, and it is said what it was doing.
test('a Chrome that gets stuck is shut, and named', { timeout: 60000 * LONG, concurrency: true }, async t => {
  const there = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const stuck = (name, says, use, given) => t.test(name, async () => {
    let pid; await assert.rejects(chrome(async open => { pid = open.pid; await use(open, await open('data:text/html,<title>x</title>')); }, given), e => { for (const s of says) assert.match(e.message, s); return true; });
    assert.ok(pid); assert.ok(!there(pid), 'it is still running');
  });
  const ask = (p, expression) => p.send('Runtime.evaluate', { expression, awaitPromise: true }, 1500);
  stuck('something that never comes', [/^stuck: Runtime\.evaluate new Promise/, /on data:text\/html/, /no answer after 1\.5 s/, /the page itself still answers \(visible, complete\)/, /while: fish\.svg/], (open, p) => { open.note = 'fish.svg'; return ask(p, 'new Promise(()=>{})'); });
  stuck('a script without an end', [/^stuck: Runtime\.evaluate for\(;;\);/, /the page does not answer anything any more/], (open, p) => ask(p, 'for(;;);'));
  stuck('nothing asked, and not done', [/^stuck: not done after \d+ s \| while: thinking \| waiting for: nothing from Chrome$/], open => { open.note = 'thinking'; return new Promise(() => {}); }, { limit: 5000 * SLOW });
  stuck('it is gone', [/^Chrome ended by itself \(.+\): Runtime\.evaluate/], (open, p) => { const job = p.js('new Promise(()=>{})'); process.kill(open.pid, 'SIGKILL'); return job; });
  stuck('its page crashes', [/^the page crashed: /], (open, p) => { const job = p.js('new Promise(()=>{})'); p.send('Page.navigate', { url: 'chrome://crash' }); return job; });
  if (process.platform !== 'win32') stuck('it is frozen', [/^stuck: Page\.captureScreenshot/, /the page does not answer anything any more/, /while: a photo/], (open, p) => { open.note = 'a photo'; process.kill(open.pid, 'SIGSTOP'); return p.send('Page.captureScreenshot', {}, 1500); });
});

// It may fail to start once: that is said, and it is started again. Whatever goes wrong afterwards counts at once.
test('a Chrome that does not start gets one more chance, and nothing else does', { skip: process.platform === 'win32' && 'needs a shell', timeout: 60000 * LONG }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'loopjar-')), fake = (name, text) => { const f = join(dir, name); writeFileSync(f, '#!/bin/sh\n' + text); chmodSync(f, 0o755); return f; }, mark = join(dir, 'tried');
  const said = [], speak = console.error, times = () => readFileSync(mark, 'utf8').trim().split('\n'); console.error = m => { said.push(m); };
  try {
    let used = 0; const run = (program, use = async open => { used++; return (await open()).js('6*7'); }) => chrome(use, { program, start: 4000 * SLOW });
    assert.equal(await run(fake('once', `for a in "$@"; do case "$a" in --user-data-dir=*) echo "$a" >> '${mark}';; esac; done\n[ "$(wc -l < '${mark}')" -gt 1 ] || exec sleep 100\nexec '${CHROME}' "$@"\n`)), 42);
    assert.equal(used, 1); assert.equal(said.length, 1); assert.match(said[0], /Chrome did not start \(no word after \d+ s.*Once more, in a new folder/); assert.equal(times().length, 2); assert.notEqual(times()[0], times()[1]);
    await assert.rejects(run(fake('never', 'echo no display >&2; exit 3\n')), /^Error: Chrome did not start, twice: it ended: .*no display.* \| it ended: /); assert.equal(used, 1); assert.equal(said.length, 2);
    let tried = 0; await assert.rejects(run(undefined, async open => { tried++; await (await open()).js('nobody.home'); }), /nobody is not defined/); assert.equal(tried, 1); assert.equal(said.length, 2);
  } finally { console.error = speak; rmSync(dir, { recursive: true, force: true }); }
});
