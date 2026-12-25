// Drives the Chrome that is on this computer, without a window. Used by the tests and the tools.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync) || 'chrome';
export const SLOW = process.env.CI ? 4 : 1; // the machines of GitHub take their time
// So many at once. Two on the computer of whoever runs this, who wants to go on using it. Two on the Macs of GitHub as well,
// which have no graphics card: with five at a time, the tests there sometimes never came to an end.
export const CHROMES = +process.env.CHROMES || (process.env.CI && process.platform !== 'darwin' ? 4 : 2);
export const LONG = SLOW * 3; // for whole tests, which also wait for each other
export const ROOT = resolve(import.meta.dirname, '..');
export const HOME = pathToFileURL(join(ROOT, 'index.html')).href;

// Nobody is left behind: when this program ends, for whatever reason, its Chromes end too.
const alive = new Set(); process.once('exit', () => { for (const a of alive) a.kill('SIGKILL'); });
for (const s of ['SIGINT', 'SIGTERM']) process.once(s, () => process.exit(1));

let running = 0; const line = [];
const turn = () => running < CHROMES ? void running++ : new Promise(ok => line.push(ok)), done = () => { const next = line.shift(); if (next) next(); else running--; };
// waits for something, but not for ever; late() says what to complain about
const within = (job, ms, late) => { let t; return Promise.race([job, new Promise((ok, no) => { t = setTimeout(async () => no(new Error(await late())), ms); })]).finally(() => clearTimeout(t)); };
const seconds = ms => Math.round(ms / 100) / 10 + ' s';

// Starts Chrome, lets use(open) work with it, and shuts it again, also when it does not answer any more.
// answer: how long it may take over one command, patience: over one piece of code in a page, limit: over everything.
// open.note: what is being done, for the message when something gets stuck.
export async function chrome(use, { args = [], answer = 30000 * SLOW, patience = 90000 * SLOW, limit = 200000 * SLOW, program = CHROME, start = 25000 * SLOW } = {}) {
  await turn();
  let dir, app; const tabs = []; let said = '', over = '';
  const at = () => open.note ? ` | while: ${open.note}` : '', waits = () => tabs.flatMap((t, i) => [...t.waiting.values()].map(w => `tab ${i + 1} (${t.at}): ${w.what}, for ${seconds(Date.now() - w.since)}`)).join(' | ') || 'nothing from Chrome';
  const end = why => { over ||= why; for (const t of tabs) t.end(over); };
  const open = async (address = 'about:blank', { width = 1200, height = 800, scale = 1, dark = false, still = false, lang, mobile = false, before } = {}) => {
    if (over) throw new Error(over + at());
    const tab = await (await fetch(`http://127.0.0.1:${app.port}/json/new?about:blank`, { method: 'PUT', signal: AbortSignal.timeout(answer) }).catch(e => { throw new Error(`Chrome does not open a tab: ${e.message}${at()}`); })).json();
    const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map(), events = [], hear = new Set(); let n = 0, gone = '';
    const me = { at: address, waiting, end(why) { gone ||= why; for (const w of waiting.values()) w.no(new Error(`${gone}: ${w.what}${at()}`)); waiting.clear(); ws.close(); } }; tabs.push(me);
    await within(new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('Chrome does not talk about its tab' + at())); }), answer, () => 'Chrome does not talk about its tab' + at());
    ws.onclose = () => setTimeout(() => me.end(over || 'the tab is gone'), 300); // if all of Chrome is gone, that comes a moment later, and says why ws.onerror = () => {};
    ws.onmessage = m => {
      const d = JSON.parse(m.data); if (d.id) { const w = waiting.get(d.id); waiting.delete(d.id); if (d.error) w?.no(new Error(d.error.message)); else w?.ok(d.result); return; }
      events.push(d); for (const f of hear) f(d); if (d.method === 'Inspector.targetCrashed') me.end('the page crashed');
    };
    const ask = (method, params, ms, what) => {
      if (gone) return Promise.reject(new Error(`${gone}: ${what}${at()}`)); const id = ++n;
      return within(new Promise((ok, no) => { waiting.set(id, { ok, no, what, since: Date.now() }); ws.send(JSON.stringify({ id, method, params })); }), ms, async () => {
        // Is it the page that is busy or waits for something, or is it Chrome?
        const page = what === 'how it is' ? '' : await ask('Runtime.evaluate', { expression: `document.visibilityState+', '+document.readyState`, returnByValue: true }, 5000 * SLOW, 'how it is').then(r => `the page itself still answers (${r.result.value})`, () => 'the page does not answer anything any more');
        const all = waits(); waiting.delete(id); return `stuck: ${what} on ${me.at}, no answer after ${seconds(ms)}; ${page}${at()} | waiting for: ${all}`;
      });
    };
    // an answer that nobody waits for any more is no accident
    const handled = job => { job.catch(() => {}); return job; };
    const send = (method, params = {}, ms = method === 'Runtime.evaluate' ? patience : answer) => { if (method === 'Page.navigate') me.at = params.url; return handled(ask(method, params, ms, method + (params.expression ? ' ' + params.expression.replace(/\s+/g, ' ').slice(0, 120) : ''))); };
    await Promise.all(['Page', 'Runtime', 'Log', 'Network', 'DOM', 'Inspector'].map(d => send(d + '.enable')));
    await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: join(dir, 'downloads') }); // never into the real downloads folder of whoever runs this
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
    if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    if (lang) await send('Emulation.setUserAgentOverride', { userAgent: (await send('Runtime.evaluate', { expression: 'navigator.userAgent' })).result.value, acceptLanguage: lang });
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: still ? 'reduce' : 'no-preference' }] });
    if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before });
    const js = (code, ...given) => handled((async () => {
      const expression = typeof code === 'function' ? `(${code})(${given.map(g => JSON.stringify(g)).join(',')})` : code;
      const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.exception?.value || r.exceptionDetails.text); return r.result.value;
    })());
    const go = async to => { await send('Page.navigate', { url: to }); for (const end = Date.now() + 10000 * SLOW; Date.now() < end;) { if (await js(`document.readyState==='complete'&&location.href!=='about:blank'`).catch(() => 0)) return; await new Promise(r => setTimeout(r, 25)); } throw new Error('did not open: ' + to); };
    if (address !== 'about:blank') await go(address);
    const shot = async clip => (await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { scale: 1, ...clip } } : {}) })).data;
    const close = () => { me.end('the tab was closed'); return fetch(`http://127.0.0.1:${app.port}/json/close/${tab.id}`, { signal: AbortSignal.timeout(answer) }).catch(() => {}); };
    return { js, go, shot, send, events, hear, close };
  };
  const shut = async () => {
    const off = ms => { let t; return Promise.race([app.off, new Promise(ok => { t = setTimeout(ok, ms, false); })]).finally(() => clearTimeout(t)); };
    if (app?.pid) { app.kill(); if (!await off(3000)) { app.kill('SIGKILL'); await off(3000); } app.stderr.destroy(); app.unref(); }
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Chrome is still letting go */ }
  };
  // Now and then a Chrome does not come up at all. That says nothing about loopjar: it gets one more chance, in a folder of its own,
  // and this is said aloud. What goes wrong after it has started is never tried again.
  const begin = async () => {
    dir = mkdtempSync(join(tmpdir(), 'loopjar-')); said = over = '';
    const me = app = spawn(program, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', ...(process.env.CI ? ['--no-sandbox'] : []), ...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    alive.add(me); open.pid = me.pid; me.off = new Promise(ok => me.once('exit', (code, signal) => { alive.delete(me); if (me === app) end(`Chrome ended by itself (${signal || code})`); ok(true); }));
    me.port = await within(new Promise((ok, no) => {
      me.once('error', no); me.off.then(() => no(new Error(`it ended: ${over} ${said.slice(-400)}`)));
      me.stderr.on('data', d => { said = (said + d).slice(-2000); const m = said.match(/ws:\/\/\S+:(\d+)\//); if (m) ok(m[1]); });
    }), start, () => `no word after ${seconds(start)}: ${said.slice(-400)}`);
  };
  try {
    try { await begin(); } catch (e) {
      if (e.code === 'ENOENT') throw e; const why = e.message.trim(); console.error(`${process.env.CI ? '::warning title=Chrome::' : ''}Chrome did not start (${why.replace(/\s+/g, ' ')}). Once more, in a new folder.`);
      await shut(); try { await begin(); } catch (again) { throw new Error(`Chrome did not start, twice: ${why} | ${again.message}`); }
    }
    const job = (async () => use(open))(); job.catch(() => {}); // it may still complain after it was cut off
    return await within(job, limit, () => `stuck: not done after ${seconds(limit)}${at()} | waiting for: ${waits()}`);
  } finally {
    end('Chrome was shut'); await shut(); done();
  }
}
