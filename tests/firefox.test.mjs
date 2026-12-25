// The same as places.test.mjs in Firefox. Needs geckodriver, which the machines of GitHub have; skipped where it is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME, ROOT, SLOW } from '../tools/chrome.mjs';

const driver = process.env.GECKOWEBDRIVER ? join(process.env.GECKOWEBDRIVER, 'geckodriver') : 'geckodriver', here = spawnSync(driver, ['--version']).status === 0;
test('Firefox', { skip: !here && 'needs geckodriver', timeout: 600000 * SLOW }, async t => {
  const port = 4500 + process.pid % 400, app = spawn(driver, ['--port', String(port)], { stdio: 'ignore' }), at = `http://127.0.0.1:${port}/session`;
  const ask = async (path, body, method = 'POST') => { const r = await (await fetch(at + path, { method, ...(method === 'POST' ? { body: JSON.stringify(body || {}), headers: { 'Content-Type': 'application/json' } } : {}) })).json(); if (r.value?.error) throw new Error(r.value.error + ': ' + r.value.message); return r.value; };
  let id = null;
  try {
    for (let i = 0; ; i++) try { await fetch(`http://127.0.0.1:${port}/status`); break; } catch (e) { if (i > 100 * SLOW) throw e; await new Promise(ok => setTimeout(ok, 100)); }
    const s = await ask('', { capabilities: { alwaysMatch: { 'moz:firefoxOptions': { args: ['-headless'] } } } }); id = '/' + s.sessionId; t.diagnostic('Firefox ' + s.capabilities.browserVersion);
    await ask(id + '/timeouts', { script: 500000 }); await ask(id + '/url', { url: HOME });
    const samples = Object.fromEntries(['samples/flat-colours.svg', 'samples/smil-story.svg', 'samples/picture-inside.svg', 'samples/both-kinds.svg', 'samples/css-paints.svg', 'pages/css-card.html', 'pages/script-canvas.html', 'pages/script-dom.html'].map(f => [f, readFileSync(join(ROOT, 'tests', f), 'utf8')]));
    const results = JSON.parse(await ask(id + '/execute/async', { script: readFileSync(join(ROOT, 'tests/small-things.js'), 'utf8') + readFileSync(join(ROOT, 'tests/scroll-pages.js'), 'utf8') + readFileSync(join(ROOT, 'tests/in-page.js'), 'utf8') + ';const done=arguments[1];checkLoopjar(arguments[0]).then(r=>done(JSON.stringify(r)),e=>done(JSON.stringify([{name:"start",ok:false,note:String(e)}])));', args: [samples] }));
    for (const r of results) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`);
    assert.deepEqual(results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); assert.ok(results.length >= 89);
  } finally { if (id) await ask(id, null, 'DELETE').catch(() => {}); app.kill(); }
});
