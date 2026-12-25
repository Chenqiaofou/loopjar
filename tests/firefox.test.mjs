// The same as places.test.mjs in Firefox. Needs geckodriver, which the machines of GitHub have; skipped where it is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ask as call } from '../tools/ask.mjs';
import { HOME, ROOT, SLOW } from '../tools/chrome.mjs';

const driver = process.env.GECKOWEBDRIVER ? join(process.env.GECKOWEBDRIVER, 'geckodriver') : 'geckodriver', here = spawnSync(driver, ['--version']).status === 0;
test('Firefox', { skip: !here && 'needs geckodriver', timeout: 1200000 }, async t => {
  const port = 4500 + process.pid % 400, app = spawn(driver, ['--port', String(port)], { stdio: 'ignore' }), at = `http://127.0.0.1:${port}/session`;
  const LONGEST = 1000000; // all checks in a row: the Macs of GitHub take more than five minutes
  const ask = async (path, body, method = 'POST', limit) => { const r = await call(at + path, { method, limit, ...(method === 'POST' ? { body: body || {} } : {}) }); if (r.value?.error) throw new Error(r.value.error + ': ' + r.value.message); return r.value; };
  let id = null;
  try {
    for (let i = 0; ; i++) try { await call(`http://127.0.0.1:${port}/status`); break; } catch (e) { if (i > 100 * SLOW) throw e; await new Promise(ok => setTimeout(ok, 100)); }
    const s = await ask('', { capabilities: { alwaysMatch: { 'moz:firefoxOptions': { args: ['-headless'] } } } }); id = '/' + s.sessionId; t.diagnostic('Firefox ' + s.capabilities.browserVersion);
    await ask(id + '/timeouts', { script: LONGEST }); await ask(id + '/url', { url: HOME });
    const samples = Object.fromEntries(['samples/flat-colours.svg', 'samples/smil-story.svg', 'samples/picture-inside.svg', 'samples/both-kinds.svg', 'samples/css-paints.svg', 'pages/css-card.html', 'pages/script-canvas.html', 'pages/script-dom.html'].map(f => [f, readFileSync(join(ROOT, 'tests', f), 'utf8')]));
    const results = JSON.parse(await ask(id + '/execute/async', { script: readFileSync(join(ROOT, 'tests/small-things.js'), 'utf8') + readFileSync(join(ROOT, 'tests/scroll-pages.js'), 'utf8') + readFileSync(join(ROOT, 'tests/in-page.js'), 'utf8') + ';const done=arguments[1];setInterval(()=>{document.documentElement.dataset.where=whereIsIt()},1000);checkLoopjar(arguments[0]).then(r=>done(JSON.stringify(r)),e=>done(JSON.stringify([{name:"start",ok:false,note:String(e)}])));', args: [samples] }, 'POST', LONGEST + 60000).catch(async e => { // how far did it come?
      const d = JSON.parse(await ask(id + '/execute/sync', { script: 'return document.documentElement.dataset.where||"{}"', args: [] }).catch(() => '{}')); for (const r of d.results || []) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`);
      throw new Error(`${e.message} | it was at "${d.step}", ${d.doing}, for ${d.seconds} s`);
    }));
    for (const r of results) t.diagnostic(`${r.ok ? 'ok' : 'NOT OK'} ${r.name}: ${r.note} (${r.ms} ms)`);
    assert.deepEqual(results.filter(r => !r.ok).map(r => `${r.name}: ${r.note}`), []); assert.ok(results.length >= 91);
  } finally { if (id) await ask(id, null, 'DELETE').catch(() => {}); app.kill(); }
});
