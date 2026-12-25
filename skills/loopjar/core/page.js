// An animated HTML page. It belongs to somebody else and may bring scripts, so it lives in a frame of its own:
// no access to this page, no internet. Its clock is ours: time only goes on when the next picture is wanted.
(function (J) {
  'use strict';
  const XHTML = 'http://www.w3.org/1999/xhtml', SVG = 'http://www.w3.org/2000/svg';
  const RULES = "default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data: blob:;font-src data:;media-src data: blob:";
  // the rules above say nothing about calls between browsers
  const SHUT = '<script>for(const n of["RTCPeerConnection","webkitRTCPeerConnection","WebTransport"])try{delete self[n]}catch{}document.currentScript.remove()</scr' + 'ipt>';

  // Runs inside the frame, before anything of the page.
  function clockwork(key) {
    const real = { setTimeout: window.setTimeout.bind(window), Date, now: performance.now.bind(performance) }, born = Date.now();
    let now = 0, creep = 0, ids = 1, seed = 7; const timers = new Map(), frames = new Map(), started = new WeakMap(), channel = new MessageChannel(), waiting = [];
    channel.port1.onmessage = () => waiting.shift()?.(); const breathe = () => new Promise(ok => { waiting.push(ok); channel.port2.postMessage(0); });
    const time = () => now + (creep += 0.004); // a script that waits by asking for the time again and again must get out
    window.setTimeout = (f, ms = 0, ...a) => { timers.set(ids, { at: now + Math.max(1, +ms || 0), f, a }); return ids++; };
    window.setInterval = (f, ms = 0, ...a) => { const every = Math.max(4, +ms || 0); timers.set(ids, { at: now + every, every, f, a }); return ids++; };
    window.clearTimeout = window.clearInterval = id => { timers.delete(id); };
    window.requestAnimationFrame = f => { frames.set(ids, f); return ids++; }; window.cancelAnimationFrame = id => { frames.delete(id); };
    window.requestIdleCallback = f => setTimeout(() => f({ didTimeout: false, timeRemaining: () => 8 }), 1); window.cancelIdleCallback = window.clearTimeout;
    performance.now = time;
    window.Date = class extends real.Date { constructor(...a) { a.length ? super(...a) : super(born + time()); } static now() { return Math.floor(born + time()); } };
    Math.random = () => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return seed / 0x7fffffff; }; // the same every time, or the end would not meet the start
    for (const n of ['RTCPeerConnection', 'webkitRTCPeerConnection', 'open', 'alert', 'confirm', 'prompt', 'print']) try { window[n] = undefined; } catch { /* fine */ }
    window.alert = () => {}; window.confirm = () => true; window.prompt = () => null; window.open = () => null;
    const context = HTMLCanvasElement.prototype.getContext; // 3D pictures are thrown away after showing, unless asked for
    HTMLCanvasElement.prototype.getContext = function (kind, more) { return context.call(this, kind, /webgl/.test(kind) ? { ...more, preserveDrawingBuffer: true } : more); };
    const errors = []; window.addEventListener('error', e => { errors.push(String(e.message || (e.target && 'could not load ' + (e.target.src || e.target.href))).slice(0, 200)); }, true); window.addEventListener('unhandledrejection', e => errors.push(String(e.reason).slice(0, 200)));
    const run = (f, ...a) => { try { typeof f === 'function' ? f.call(window, ...a) : (0, eval)(String(f)); } catch (e) { errors.push(String(e).slice(0, 200)); } };

    const LOOK = 'display position top right bottom left z-index float width height min-width min-height max-width max-height box-sizing margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left border-top border-right border-bottom border-left border-radius background-color box-shadow opacity visibility transform transform-origin translate rotate scale filter mix-blend-mode clip-path object-fit object-position vertical-align align-self justify-self grid-area flex order image-rendering'.split(' ');

    function hold() { // animations of the browser follow our clock too
      for (const a of document.getAnimations({ subtree: true })) {
        if (!started.has(a)) { if (a.playState === 'paused') { started.set(a, null); continue; } started.set(a, now); }
        const s = started.get(a); if (s === null) continue; if (a.playState !== 'paused') try { a.pause(); } catch { continue; }
        const at = (now - s) * (a.playbackRate || 1), end = a.effect?.getComputedTiming().endTime ?? Infinity;
        if (at >= end) { try { a.finish(); } catch { a.currentTime = end; } started.set(a, null); } else a.currentTime = at;
      }
    }
    async function goOn(to) {
      while (now < to - 1e-6) {
        const next = to - now < 1000 / 60 + 0.01 ? to : now + 1000 / 60; // lands on `to` exactly: a page may count (time % 2000)
        let guard = 0;
        for (;;) { let id = 0, t = null; for (const [i, x] of timers) if (x.at <= next && (!t || x.at < t.at)) { t = x; id = i; } if (!t || guard++ > 2000) break; now = Math.max(now, t.at); creep = 0; if (t.every) t.at += t.every; else timers.delete(id); run(t.f, ...t.a); }
        now = next; creep = 0; hold(); const list = [...frames.values()]; frames.clear(); for (const f of list) run(f, now);
        await breathe();
      }
      hold();
    }

    // the page as it is now, without anything that moves by itself
    const small = (c, share) => { const s = document.createElement('canvas'); s.width = Math.max(1, Math.round(c.width * share)); s.height = Math.max(1, Math.round(c.height * share)); const x = context.call(s, '2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height); return s; };
    function snapshot(share = 1) { // share: for a first look, the drawings of scripts may be smaller
      const root = document.documentElement, copy = root.cloneNode(true), a = [root, ...root.querySelectorAll('*')], b = [copy, ...copy.querySelectorAll('*')], at = new Map(a.map((e, i) => [e, b[i]])); let css = ''; const swaps = [];
      a.forEach((e, i) => {
        const c = b[i], n = e.localName;
        if (n === 'canvas') { // without scripts a canvas takes no room: a picture stands in for it
          const p = document.createElement('img'), l = getComputedStyle(e); for (const x of e.attributes) if (x.name !== 'width' && x.name !== 'height') p.setAttribute(x.name, x.value);
          for (const k of LOOK) p.style.setProperty(k, l.getPropertyValue(k), 'important'); p.setAttribute('decoding', 'sync'); try { p.src = (share < 1 && e.width && e.height ? small(e, share) : e).toDataURL(); } catch { /* not readable */ } swaps.push([c, p]);
        }
        else if (n === 'input' || n === 'textarea') { if (n === 'textarea') c.textContent = e.value; else { c.setAttribute('value', e.value); e.checked ? c.setAttribute('checked', '') : c.removeAttribute('checked'); } }
        else if (n === 'style' && e.sheet) { try { if (e.sheet.cssRules.length && !/\S/.test(e.textContent)) c.textContent = [...e.sheet.cssRules].map(r => r.cssText).join('\n'); } catch { /* fine */ } }
        if (e.scrollTop || e.scrollLeft) if (e !== root && e !== document.body) { const s = getComputedStyle(e); if (s.overflow !== 'visible') for (const k of c.children) k.style.setProperty('translate', `${-e.scrollLeft}px ${-e.scrollTop}px`); }
      });
      let n = 0;
      for (const x of document.getAnimations({ subtree: true })) {
        const e = x.effect?.target, c = at.get(e), part = x.effect?.pseudoElement; if (!c) continue;
        const names = new Set(); for (const k of x.effect.getKeyframes()) for (const p of Object.keys(k)) if (!/^(offset|computedOffset|easing|composite)$/.test(p)) names.add(p === 'cssOffset' ? 'offset' : p === 'cssFloat' ? 'float' : p.startsWith('--') ? p : p.replace(/[A-Z]/g, m => '-' + m.toLowerCase()));
        const s = getComputedStyle(e, part || null);
        if (part) { const id = c.getAttribute('data-ljp') || String(++n); c.setAttribute('data-ljp', id); css += `[data-ljp="${id}"]${part}{${[...names].map(p => `${p}:${s.getPropertyValue(p)}!important`).join(';')}}`; }
        else for (const p of names) c.style.setProperty(p, s.getPropertyValue(p), 'important');
      }
      for (const [c, p] of swaps) { for (const k of c.style) if (!p.style.getPropertyValue(k)) p.style.setProperty(k, c.style.getPropertyValue(k), 'important'); c.replaceWith(p); }
      for (const e of copy.querySelectorAll('script,noscript,template,link,iframe,object,embed')) e.remove();
      for (const s of document.adoptedStyleSheets || []) try { css += [...s.cssRules].map(r => r.cssText).join('\n'); } catch { /* fine */ }
      const still = document.createElement('style'); still.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' + css; (copy.querySelector('body') || copy).append(still);
      return new XMLSerializer().serializeToString(copy);
    }

    // Another address comes in real time, not in ours: sooner on one computer, later on the next. So the page says that it is going, before the next picture is done.
    let whole = false; const bye = () => parent.postMessage({ key, left: true }, '*'); window.addEventListener('load', () => { whole = true; });
    window.addEventListener('beforeunload', bye, true); window.addEventListener('pagehide', bye, true);
    window.addEventListener('message', async e => {
      const d = e.data; if (!d || d.key !== key) return; e.stopImmediatePropagation();
      try {
        if (d.arrived && !whole) return bye(); // Safari stops reading a page that wants to go
        if (d.type === 'ready') { await document.fonts?.ready; await breathe(); hold(); const list = [...frames.values()]; frames.clear(); for (const f of list) run(f, now); } // a page draws once before anybody sees it
        if (d.type === 'at') await goOn(d.t * 1000);
        const answer = { key, id: d.id };
        if (d.type === 'at') answer.page = snapshot(d.share);
        if (d.type === 'ready') { const r = document.documentElement; let box = document.body; for (let i = 0; i < 4 && box; i++) { const inside = [...box.children].filter(c => !/^(script|style|link|template|noscript|meta)$/.test(c.localName) && getComputedStyle(c).display !== 'none' && c.getClientRects().length); if (inside.length !== 1) break; box = inside[0]; const q = box.getBoundingClientRect(); if (q.width >= 200 && q.height >= 200 && (q.bottom > innerHeight + 1 || q.right > innerWidth + 1)) { answer.stage = [q.width, q.height]; break; } } answer.full = [r.scrollWidth, r.scrollHeight]; }
        answer.errors = errors.splice(0); parent.postMessage(answer, '*');
      } catch (x) { parent.postMessage({ key, id: d.id, failed: String(x) }, '*'); }
    }, true);
  }

  // the same page, for looking at: closed on all sides as well
  J.closedPage = (text, dark) => `<!doctype html><meta http-equiv="Content-Security-Policy" content="${RULES}">${SHUT}${asks(dark)}${text}`;
  // scripts that ask which look is wanted get the same answer as the style sheets
  const asks = dark => `<script>{const w=${J.mediaWords},m=matchMedia.bind(window);window.matchMedia=q=>m(w(q,${!!dark}));document.currentScript.remove()}</scr` + 'ipt>';

  const inline = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

  class Live {
    constructor(text, width, height, dark) { this.text = text; this.dark = dark; this.w = width; this.h = height; this.waits = new Map(); this.n = 0; this.hear = e => { const f = this.frame; if (!f || e.source !== f.contentWindow || e.data?.key !== this.key) return; if (e.data.left) return this.leave(); const w = this.waits.get(e.data.id); this.waits.delete(e.data.id); w?.(e.data); }; addEventListener('message', this.hear); }
    // It went to another address, now or between two questions: nobody is there to answer any more.
    leave() { this.gone = true; this.arrived?.(); for (const w of this.waits.values()) w({ left: true }); this.waits.clear(); }
    async start() {
      this.frame?.remove(); this.key = Math.random().toString(36).slice(2); this.t = 0; this.gone = false;
      const f = this.frame = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = `position:fixed;left:-99999px;top:0;width:${this.w}px;height:${this.h}px;border:0;pointer-events:none`;
      // first the frame with its size, then the page: a script may ask for the width of the window straight away
      const empty = new Promise(ok => f.onload = ok); f.srcdoc = '<!doctype html>'; document.body.append(f); f.getBoundingClientRect(); await Promise.race([empty, J.pause(3000)]); f.getBoundingClientRect();
      const loaded = new Promise(ok => f.onload = this.arrived = () => ok(true));
      f.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${RULES}">${SHUT}${asks(this.dark)}<script>(${inline(clockwork.toString())})(${JSON.stringify(this.key)});document.currentScript.remove()</scr` + `ipt>` + this.text;
      const arrived = await Promise.race([loaded, J.pause(8000)]);
      f.onload = () => this.leave(); // a second page in the same frame
      return this.ask('ready', { arrived });
    }
    ask(type, more = {}, patience = 15000) {
      const id = ++this.n; return new Promise((ok, no) => {
        if (this.gone) return no(new J.Trouble('left'));
        const late = setTimeout(() => { this.waits.delete(id); no(new J.Trouble('stuck')); }, patience);
        this.waits.set(id, d => { clearTimeout(late); d.left ? no(new J.Trouble('left')) : d.failed ? no(new Error(d.failed)) : ok(d); }); this.frame.contentWindow.postMessage({ key: this.key, id, type, ...more }, '*');
      });
    }
    async at(t, share) { if (t < this.t - 1e-6 || !this.frame) await this.start(); this.t = t; return this.ask('at', { t, share }); }
    stop() { removeEventListener('message', this.hear); this.frame?.remove(); this.frame = null; }
  }
  J.pause = ms => new Promise(ok => setTimeout(ok, ms));

  // html (an element, cleaned) -> a picture that holds the page
  function wrap(html, width, height, dark) {
    const body = html.querySelector('body');
    const doc = document.implementation.createDocument(SVG, 'svg', null), root = doc.documentElement, hole = doc.createElementNS(SVG, 'foreignObject');
    for (const [n, v] of Object.entries({ width, height, viewBox: `0 0 ${width} ${height}` })) root.setAttribute(n, v); root.setAttribute('style', `--lj:@LJ@s;color-scheme:only ${dark ? 'dark' : 'light'}`);
    hole.setAttribute('width', width); hole.setAttribute('height', height); const page = doc.importNode(html, true); hole.append(page); root.append(hole);
    // what a browser gives every page, and what a page inside a picture does not get by itself
    const base = doc.createElementNS(XHTML, 'style'); base.textContent = `html{display:block;width:${width}px;height:${height}px;overflow:hidden;position:relative}body{display:block;margin:8px}`; page.prepend(base);
    if (!body) page.setAttribute('style', (page.getAttribute('style') || ''));
    return root;
  }

  // the colour behind the page goes to the whole picture, as it would in a window
  function ground(win, html, body) {
    const see = s => s && (s.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor)); const h = win.getComputedStyle(html), b = body && win.getComputedStyle(body);
    return see(h) ? null : see(b) ? 'body' : 'none';
  }

  const isMoving = html => { for (const s of html.querySelectorAll('script')) if (/\S/.test(s.textContent) && !/json|importmap|template|text\/(?!javascript|babel)/i.test(s.getAttribute('type') || '')) return true; return !!html.querySelector('script[src]') || [...html.querySelectorAll('*')].some(e => [...e.attributes].some(a => /^on/i.test(a.name))); };

  J.openPage = async function (text, { dark = false, onStep, signal, seconds } = {}) {
    const doc = new DOMParser().parseFromString(text, 'text/html'), html = doc.documentElement, notes = new Set();
    const libraries = [...html.querySelectorAll('script[src]')].map(s => s.getAttribute('src')).filter(J.isOutside);
    let width = 1280, height = 720; const seen = { theme: false };
    const cleaned = (tree, win) => { const s = J.clean(tree, { dark, matches: q => win.matchMedia(q).matches, notes }); seen.theme ||= s.theme; return tree; };
    const xml = tree => new XMLSerializer().serializeToString(tree);

    if (!isMoving(html)) {
      // no scripts: everything can be worked out beforehand, like an SVG
      const room = await J.room(width, height);
      try {
        cleaned(html, room.win); const playing = html.outerHTML; let copy = room.doc.importNode(html, true); room.doc.replaceChild(copy, room.doc.documentElement);
        const stage = stageOf(room.win, copy); if (stage) { [width, height] = stage; room.frame.style.width = width + 'px'; room.frame.style.height = height + 'px'; }
        const css = J.tameCss(html, copy, room.win), kind = ground(room.win, copy, copy.querySelector('body')), smil = J.tameSmil(html), round = J.findRound([...css.rhythm, ...(smil ? smil.rhythm : [])]), extra = css.settle(round);
        if (extra) { const s = doc.createElement('style'); s.textContent = extra; html.append(s); }
        spread(html, kind); const moving = css.count + (smil ? smil.count : 0);
        const fixed = smil ? null : xml(wrap(html, width, height, dark)).split('@LJ@');
        return { kind: 'page', width, height, round, theme: seen.theme, notes, moving, playing, picture(t) { return J.picture(this.frame(t)); }, frame(t) { t = +t.toFixed(6); if (fixed) return fixed.join(t); smil.at(t, round); return xml(wrap(html, width, height, dark)).split('@LJ@').join(t); } };
      } finally { room.close(); }
    }

    for (const e of html.querySelectorAll('meta[http-equiv],base,iframe,object,embed,link')) { if (e.localName === 'link' && /stylesheet/i.test(e.rel)) notes.add(/font/i.test(e.getAttribute('href')) ? 'fonts' : 'styles'); if (e.localName === 'iframe') notes.add('frames'); e.remove(); }
    for (const s of html.querySelectorAll('style')) s.textContent = J.walkCss(s.textContent, { media: q => J.mediaWords(q, dark) + ' ', url: () => null, atImport: () => {} });
    const theme = /prefers-color-scheme/i.test(text); text = html.outerHTML;
    const live = new Live(text, width, height, dark), room = await J.room(width, height); let first;
    try {
      first = await live.start();
      if (first.stage) { [width, height] = first.stage.map(v => Math.round(Math.min(4096, v))); live.w = width; live.h = height; room.frame.style.width = width + 'px'; room.frame.style.height = height + 'px'; first = await live.start(); }
      let kind; const sheets = new Map();
      const film = {
        kind: 'live', width, height, round: { from: 0, length: 10, loops: false, speeds: new Map() }, notes, moving: 1, playing: text, errors: first.errors || [], libraries, theme,
        async frame(t, share) {
          const d = await live.at(t, share); film.errors.push(...d.errors);
          const page = new DOMParser().parseFromString(d.page, 'application/xhtml+xml'); if (page.getElementsByTagName('parsererror').length) throw new J.Trouble('broken');
          const tree = page.documentElement;
          for (const s of tree.querySelectorAll('style')) { const c = sheets.get(s.textContent); if (c != null) { s.textContent = c; s.setAttribute('data-done', ''); } }
          const fresh = [...tree.querySelectorAll('style:not([data-done])')].map(s => [s, s.textContent]); cleaned(tree, room.win); for (const [s, was] of fresh) if (was.length < 4e5) sheets.set(was, s.textContent);
          if (kind === undefined) { const copy = room.doc.importNode(tree, true); room.doc.replaceChild(copy, room.doc.documentElement); kind = ground(room.win, copy, copy.querySelector('body')); }
          spread(tree, kind); const smil = tree.querySelector('animate,animateTransform,animateMotion,set') && J.tameSmil(tree); if (smil) smil.at(t, { speeds: new Map() });
          return xml(wrap(tree, width, height, dark)).split('@LJ@').join(0);
        },
        async picture(t) { return J.picture(await this.frame(t)); },
        close() { live.stop(); room.close(); },
      };
      if (seconds) film.round = { from: 0, length: seconds, loops: true, chosen: true, speeds: new Map() };
      await watch(film, { onStep, signal, seconds });
      await J.pause(50); if (live.gone) throw new J.Trouble('left'); // Safari says so a moment later
      return film;
    } catch (e) { live.stop(); room.close(); throw e; }
  };

  // a page made for one size (a 1080×1920 poster) says so by not fitting into the window
  function stageOf(win, html) {
    let box = html.querySelector('body'); for (let i = 0; i < 4 && box; i++) { const inside = [...box.children].filter(c => win.getComputedStyle(c).display !== 'none' && c.getClientRects().length && !/^(style|script)$/.test(c.localName)); if (inside.length !== 1) return null; box = inside[0]; const q = box.getBoundingClientRect(); if (q.width >= 200 && q.height >= 200 && (q.bottom > win.innerHeight + 1 || q.right > win.innerWidth + 1)) return [q.width, q.height].map(v => Math.round(Math.min(4096, v))); }
    return null;
  }
  function spread(html, kind) { if (kind === 'body') { const b = html.querySelector('body'); b.style.setProperty('min-height', '100%'); b.style.setProperty('box-sizing', 'border-box'); b.style.setProperty('box-shadow', '0 0 0 100vmax var(--lj-ground, transparent)'); } }

  // Nobody says how long a script goes on. Watch it for a while: does anything move, does a picture come back, does it stop?
  // Only the places that change are compared, so that a cursor on a large page counts as much as a ball that fills it.
  // What nobody can see (soft edges that shimmer, the noise of a camera) is no change: a small spot has to change
  // clearly, a large one (a tile of 8×8) may be faint. All numbers are of 765, the three colours together.
  const SPOT = 50, TILE = 5, off = (a, b, p) => Math.abs(a[p] - b[p]) + Math.abs(a[p + 1] - b[p + 1]) + Math.abs(a[p + 2] - b[p + 2]);
  class Changes { // since the picture number `from`
    constructor(from, w, h) { this.from = from; this.w = w; this.h = h; this.at = new Uint8Array(w * h); this.places = []; this.most = 0; }
    add(p, v) { if (!this.at[p >> 2]) { this.at[p >> 2] = 1; this.places.push(p); } if (v > this.most) this.most = v; }
    look(d, n) {
      if (n <= this.from) { this.first = d; return; } const { first, w, h } = this; if (d === first) return; const whole = new Uint32Array(d.buffer), was = new Uint32Array(first.buffer);
      for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
        const right = Math.min(w, x + 8), down = Math.min(h, y + 8), size = (right - x) * (down - y); let r = 0, g = 0, b = 0;
        for (let q = y; q < down; q++) for (let i = q * w + x, end = q * w + right; i < end; i++) if (whole[i] !== was[i]) { const p = i * 4, dr = d[p] - first[p], dg = d[p + 1] - first[p + 1], db = d[p + 2] - first[p + 2], v = Math.abs(dr) + Math.abs(dg) + Math.abs(db); r += dr; g += dg; b += db; if (v > SPOT) this.add(p, v); }
        const v = (Math.abs(r) + Math.abs(g) + Math.abs(b)) / size; if (v > TILE) for (let q = y; q < down; q++) for (let p = (q * w + x) * 4, end = (q * w + right) * 4; p < end; p += 4) this.add(p, v);
      }
    }
    // how far two pictures are apart, looking at no more than a thousand places; faint: less than that is nothing
    measure(seen) {
      const step = Math.ceil(this.places.length / 1000), few = this.places.filter((_, i) => i % step === 0), known = new Map(), all = seen.map(d => { let e = known.get(d); if (!e) { e = new Uint8ClampedArray(few.length * 3); few.forEach((p, i) => { e[i * 3] = d[p]; e[i * 3 + 1] = d[p + 1]; e[i * 3 + 2] = d[p + 2]; }); known.set(d, e); } return e; });
      return (i, k, faint = Math.min(12, this.most * 0.08)) => { const a = all[i], b = all[k]; let s = 0; if (a !== b) for (let p = 0; p < a.length; p += 3) { const v = off(a, b, p); if (v > faint) s += v; } return s; };
    }
  }
  async function watch(film, { onStep, signal, seconds }) {
    const fps = 10, most = 24, size = Math.min(1, Math.sqrt(40000 / (film.width * film.height))), w = Math.max(8, Math.round(film.width * size)), h = Math.max(8, Math.round(film.height * size)), c = J.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    const seen = [], since = [0, 1, 5, 10].map(from => new Changes(from, w, h)), began = performance.now(); let was = null;
    // The shortest time after which everything is back where it was, having been somewhere else. Something slow is never far
    // from where it was a moment ago: that alone is no round.
    const back = () => {
      const n = seen.length;
      for (const s of since) if (s.from <= n / 4 && s.places.length) {
        const { from } = s, gap = s.measure(seen), worst = (k, faint) => { let most = 0; for (let i = from; i + k < n; i++) most = Math.max(most, gap(i, i + k, faint)); return most; }, top = (n - from) / 1.7;
        for (let k = 1, far = 0; k <= top; k++) { let v = worst(k); if (k < 4 || v >= far * 0.06) { far = Math.max(far, v); continue; } for (v = worst(k, 0); v && k + 1 <= top; k++) { const next = worst(k + 1, 0); if (next >= v) break; v = next; } return { from: from / fps, length: k / fps }; }
      }
      return null;
    };
    for (let i = 0; i <= most * fps; i++) {
      J.check(signal); const now = await film.frame(i / fps, size * 2);
      // see-through parts get a colour that nothing is likely to have
      if (now !== was) { const img = await J.picture(now); x.fillStyle = '#8a7a96'; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data; seen.push(d); was = now; } else seen.push(seen[i - 1]);
      for (const s of since) if (i <= s.from || seen[i] !== seen[i - 1]) s.look(seen[i], i); onStep?.(i, most * fps);
      if (seconds) { if (since[1].places.length || i / fps >= seconds) break; continue; } // how long is known, only not whether it moves
      const late = performance.now() - began > (since[1].places.length || i < 100 ? 20000 : 8000); if (i === 30 || i === 60 || i === 100 || i === 150 || i === most * fps || late) { const r = back(); if (r) { film.round = { ...r, loops: true, speeds: new Map() }; return; } if (late) break; }
    }
    // what is there after the first moment and stays was only being drawn
    if (!since[1].places.length) film.moving = 0; if (!film.moving || seconds) return;
    const gap = since[1].measure(seen), end = seen.length - 1; let last = end; while (last > 0 && !gap(last, end)) last--;
    for (let more = 0; more < 10 && last < end && gap(last + 1, end, 1); more++) last++; // the soft end of a movement
    film.round = last < end - 15 ? { from: 0, length: (last + 1) / fps, loops: false, speeds: new Map() } : { from: 0, length: 10, loops: true, unsure: true, speeds: new Map() };
  }

  // whatever was dropped
  J.open = async function (text, given = {}) {
    if (!/\S/.test(text)) throw new J.Trouble('empty');
    const head = text.replace(/^\uFEFF/, '').replace(/<!--[^]*?-->/g, '').replace(/<\?xml[^]*?\?>/g, '').replace(/<!doctype\s+svg[^>[]*(\[[^\]]*\])?[^>]*>/i, '').trim().slice(0, 4000);
    if (/^<svg[\s>]/i.test(head)) {
      const film = await J.openSvg(text, given); if (film.moving || !film.notes.has('script')) return film;
      // moved by its own script: treat it as a page with one drawing on it
      return J.openPage(`<!doctype html><style>html,body{margin:0;height:100%;overflow:hidden}body>svg{display:block;width:100vw;height:100vh}</style>${text.replace(/<\?xml[^]*?\?>/, '')}`, given);
    }
    if (/<(html|body|head|div|style|script|canvas|main|section|!doctype html)[\s>]/i.test(head)) return J.openPage(text, given);
    if (/<svg[\s>]/i.test(text)) return J.openSvg(text, given);
    throw new J.Trouble('no-svg');
  };
})(globalThis.Loopjar ||= {});
