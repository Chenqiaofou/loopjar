// Drives the Chrome that is on this computer, without a window. Used by the tests and the tools.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CHROME = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync) || 'chrome';
export const SLOW = process.env.CI ? 4 : 1; // the machines of GitHub take their time
export const ROOT = resolve(import.meta.dirname, '..');
export const HOME = pathToFileURL(join(ROOT, 'index.html')).href;

export async function chrome(use, { args = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'loopjar-'));
  const app = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio', ...(process.env.CI ? ['--no-sandbox'] : []), ...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const sockets = [];
  try {
    const url = await new Promise((ok, no) => {
      let text = ''; const late = setTimeout(() => no(new Error('Chrome did not start: ' + text.slice(-400))), 40000 * SLOW);
      app.stderr.on('data', d => { text += d; const m = text.match(/ws:\/\/\S+/); if (m) { clearTimeout(late); ok(m[0]); } });
    });
    const port = new URL(url).port;
    const open = async (address = 'about:blank', { width = 1200, height = 800, scale = 1, dark = false, still = false, lang, mobile = false, before } = {}) => {
      const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
      const ws = new WebSocket(tab.webSocketDebuggerUrl); sockets.push(ws); await new Promise(r => ws.onopen = r);
      let n = 0; const waiting = new Map(), events = [], hear = new Set();
      ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { const [ok, no] = waiting.get(d.id); waiting.delete(d.id); d.error ? no(new Error(d.error.message)) : ok(d.result); } else { events.push(d); for (const f of hear) f(d); } };
      const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++n, [ok, no]); ws.send(JSON.stringify({ id: n, method, params })); });
      await Promise.all(['Page', 'Runtime', 'Log', 'Network', 'DOM'].map(d => send(d + '.enable')));
      await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: join(dir, 'downloads') }); // never into the real downloads folder of whoever runs this
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
      if (mobile) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
      if (lang) await send('Emulation.setUserAgentOverride', { userAgent: (await send('Runtime.evaluate', { expression: 'navigator.userAgent' })).result.value, acceptLanguage: lang });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: still ? 'reduce' : 'no-preference' }] });
      if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before });
      const js = async (code, ...given) => {
        const expression = typeof code === 'function' ? `(${code})(${given.map(g => JSON.stringify(g)).join(',')})` : code;
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.exception?.value || r.exceptionDetails.text); return r.result.value;
      };
      const go = async to => { await send('Page.navigate', { url: to }); for (let i = 0; i < 400; i++) { if (await js(`document.readyState==='complete'&&location.href!=='about:blank'`).catch(() => 0)) return; await new Promise(r => setTimeout(r, 25)); } throw new Error('did not open: ' + to); };
      if (address !== 'about:blank') await go(address);
      const shot = async clip => (await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { scale: 1, ...clip } } : {}) })).data;
      const close = () => { ws.close(); return fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`).catch(() => {}); };
      return { js, go, shot, send, events, hear, close };
    };
    return await use(open);
  } finally {
    for (const s of sockets) s.close();
    const gone = new Promise(r => app.once('exit', r)); app.kill(); await Promise.race([gone, new Promise(r => setTimeout(r, 3000).unref())]); app.stderr.destroy(); app.unref();
    try { rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch { /* Chrome is still letting go */ }
  }
}
