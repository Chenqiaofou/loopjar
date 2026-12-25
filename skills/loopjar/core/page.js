// An animated HTML page. It belongs to somebody else and may bring scripts, so it lives in a frame of its own:
// no access to this page, no internet. Its clock is ours: time only goes on when the next picture is wanted.
(function (J) {
  'use strict';
  const XHTML = 'http://www.w3.org/1999/xhtml', SVG = 'http://www.w3.org/2000/svg';
  const RULES = "default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline';img-src data: blob:;font-src data:;media-src data: blob:";
  // the rules above say nothing about calls between browsers
  const SHUT = '<script>for(const n of["RTCPeerConnection","webkitRTCPeerConnection","WebTransport"])try{delete self[n]}catch{}document.currentScript.remove()</scr' + 'ipt>';

  // Runs inside the frame, before anything of the page.
  function clockwork(key, born, sized, { stageOf, rollOf, glide, waitsFor }) {
    // A new page in a frame may have no size yet (now and then, and always in a tab that nobody looks at), and its scripts would work with a window of nothing.
    if (!sized && (!innerWidth || !innerHeight)) { parent.postMessage({ key, small: true }, '*'); return window.stop(); }
    const real = { Date };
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
    // libraries that find these let the browser follow the scrolling, which it does not do where nobody looks; without them they do it by themselves
    for (const n of ['ScrollTimeline', 'ViewTimeline']) try { delete window[n]; } catch { /* fine */ }
    window.alert = () => {}; window.confirm = () => true; window.prompt = () => null; window.open = () => null;
    const context = HTMLCanvasElement.prototype.getContext; // 3D pictures are thrown away after showing, unless asked for
    HTMLCanvasElement.prototype.getContext = function (kind, more) { return context.call(this, kind, /webgl/.test(kind) ? { ...more, preserveDrawingBuffer: true } : more); };
    const errors = []; window.addEventListener('error', e => { errors.push(String(e.message || (e.target && 'could not load ' + (e.target.src || e.target.href))).slice(0, 200)); }, true); window.addEventListener('unhandledrejection', e => errors.push(String(e.reason).slice(0, 200)));
    const run = (f, ...a) => { try { typeof f === 'function' ? f.call(window, ...a) : (0, eval)(String(f)); } catch (e) { errors.push(String(e).slice(0, 200)); } };

    const heard = new Set(), listen = EventTarget.prototype.addEventListener; EventTarget.prototype.addEventListener = function (n, ...a) { heard.add(String(n)); return listen.call(this ?? window, n, ...a); };

    // ---- scrolling. This frame is never on the screen, so the browser does not say what comes into view. That is worked out here,
    // in the order a browser keeps: the page moves, scripts hear of it, animations follow, then observers are told.
    const styles = css => { try { const s = new CSSStyleSheet(); s.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; return s; } catch { const e = document.createElement('style'); e.textContent = css; document.head.append(e); return e.sheet; } }; // Safari 16.3 and older cannot make them
    const sheet = styles('*{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}'); const loose = styles('[data-ljs]{position:relative!important;inset:auto!important}'); loose.disabled = true;
    let roll = null, plan = null, lines = false, wasAt = 0; const where = () => !roll || roll.page ? window.scrollY : roll.box.scrollTop, put = y => (!roll || roll.page ? window : roll.box).scrollTo({ top: y, behavior: 'instant' });
    for (const n of ['scroll', 'scrollend']) listen.call(window, n, e => { if (e.isTrusted && (e.target === document || e.target === roll?.box)) e.stopImmediatePropagation(); }, true); // these come late, or never: ours are in time
    const told = () => { const y = where(); if (y === wasAt) return; wasAt = y; (!roll || roll.page ? document : roll.box).dispatchEvent(new Event('scroll', { bubbles: !roll || roll.page })); };

    const lookers = new Set(), sizers = new Set(), box = (l, t, r, b) => new DOMRectReadOnly(l, t, Math.max(0, r - l), Math.max(0, b - t));
    window.IntersectionObserver = class IntersectionObserver {
      #f; #seen = new Map(); #list = []; #sides;
      constructor(f, { root = null, rootMargin = '0px', threshold = 0 } = {}) {
        if (typeof f !== 'function') throw new TypeError('IntersectionObserver needs a function'); const m = String(rootMargin || '0px').trim().split(/\s+/), all = [m[0], m[1] ?? m[0], m[2] ?? m[0], m[3] ?? m[1] ?? m[0]];
        this.#f = f; this.root = root; this.rootMargin = all.join(' '); this.#sides = all.map(v => whole => parseFloat(v) * (/%$/.test(v) ? whole / 100 : 1) || 0); this.thresholds = [threshold].flat().map(Number).sort((a, b) => a - b); if (!this.thresholds.length) this.thresholds = [0];
      }
      observe(e) { if (!(e instanceof Element)) throw new TypeError('not an element'); if (!this.#seen.has(e)) this.#seen.set(e, null); lookers.add(this); }
      unobserve(e) { this.#seen.delete(e); this.#list = this.#list.filter(x => x.target !== e); }
      disconnect() { this.#seen.clear(); this.#list = []; lookers.delete(this); }
      takeRecords() { return this.#list.splice(0); }
      look() {
        const own = this.root instanceof Element ? this.root : null, q = own ? own.getBoundingClientRect() : box(0, 0, innerWidth, innerHeight), [t, r, b, l] = this.#sides, all = box(q.left - l(q.width), q.top - t(q.height), q.right + r(q.width), q.bottom + b(q.height));
        for (const [e, was] of this.#seen) {
          const z = e.getBoundingClientRect(); let left = Math.max(z.left, all.left), top = Math.max(z.top, all.top), right = Math.min(z.right, all.right), bottom = Math.min(z.bottom, all.bottom), on = left <= right && top <= bottom && e.getClientRects().length > 0;
          for (let p = e.parentElement; on && p && p !== own && p !== document.body && p !== document.documentElement; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') { const c = p.getBoundingClientRect(); left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom); on = left <= right && top <= bottom; }
          const area = z.width * z.height, share = !on ? 0 : area ? Math.min(1, (right - left) * (bottom - top) / area) : 1, step = on ? this.thresholds.filter(v => v <= share + 1e-9).length : 0; if (step === was) continue; this.#seen.set(e, step);
          this.#list.push({ target: e, isIntersecting: step > 0, intersectionRatio: share, boundingClientRect: z, intersectionRect: on ? box(left, top, right, bottom) : box(0, 0, 0, 0), rootBounds: all, time: performance.now(), isVisible: step > 0 });
        }
        if (this.#list.length) { const list = this.takeRecords(); run(() => this.#f.call(this, list, this)); }
      }
    };
    // the same for those who wait to hear how large something is, before they draw
    window.ResizeObserver = class ResizeObserver {
      #f; #seen = new Map();
      constructor(f) { if (typeof f !== 'function') throw new TypeError('ResizeObserver needs a function'); this.#f = f; }
      observe(e) { if (!(e instanceof Element)) throw new TypeError('not an element'); if (!this.#seen.has(e)) this.#seen.set(e, '0 0'); sizers.add(this); }
      unobserve(e) { this.#seen.delete(e); }
      disconnect() { this.#seen.clear(); sizers.delete(this); }
      look() {
        const list = [];
        for (const [e, was] of this.#seen) {
          const s = getComputedStyle(e), n = k => parseFloat(s[k]) || 0, html = e.offsetWidth !== undefined, z = html ? null : e.getBoundingClientRect(), W = html ? e.offsetWidth : z.width, H = html ? e.offsetHeight : z.height, w = Math.max(0, W - (html ? n('borderLeftWidth') + n('borderRightWidth') + n('paddingLeft') + n('paddingRight') : 0)), h = Math.max(0, H - (html ? n('borderTopWidth') + n('borderBottomWidth') + n('paddingTop') + n('paddingBottom') : 0));
          if (`${w} ${h}` === was) continue; this.#seen.set(e, `${w} ${h}`); const x = html ? n('paddingLeft') : 0, y = html ? n('paddingTop') : 0, size = (a, b) => [{ inlineSize: a, blockSize: b }];
          list.push({ target: e, contentRect: box(x, y, x + w, y + h), contentBoxSize: size(w, h), borderBoxSize: size(W, H), devicePixelContentBoxSize: size(Math.round(w * devicePixelRatio), Math.round(h * devicePixelRatio)) });
        }
        if (list.length) run(() => this.#f.call(this, list, this));
      }
    };
    const look = () => { for (const l of [...sizers, ...lookers]) l.look(); };

    // animations that follow the scrolling instead of the clock (animation-timeline): they are given a second of their own, and we say how far in it they are
    const tied = new Map(), split = v => { const out = []; let depth = 0, from = 0; v += ','; for (let i = 0; i < v.length; i++) { if (v[i] === '(') depth++; else if (v[i] === ')') depth--; else if (v[i] === ',' && !depth) { out.push(v.slice(from, i).trim()); from = i + 1; } } return out; };
    const much = (v, whole) => { let s = 0; for (const [, n, unit] of String(v).replace(/([+-])\s+/g, '$1').matchAll(/([+-]?[\d.]+)(%|px)?/g)) s += unit === '%' ? n * whole / 100 : +n; return s; };
    const scroller = e => { for (let p = e.parentElement; p; p = p.parentElement) { if (p === document.body || p === document.documentElement) return p === roll?.box ? p : document.scrollingElement; if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowY)) return p; } return document.scrollingElement; };
    function follows(e, line, from, to) { // -> how far it is, 0…1, or null if nothing rolls
      const m = line.match(/^(scroll|view)\((.*)\)$/); let kind = m?.[1], words = m?.[2] || '', source, inset = 'auto';
      if (!m) { // a name that somebody else carries
        const has = x => { const s = getComputedStyle(x); if (split(s.scrollTimelineName || '').includes(line)) { kind = 'scroll'; words = s.scrollTimelineAxis; source = x; } else if (split(s.viewTimelineName || '').includes(line)) { kind = 'view'; words = s.viewTimelineAxis; inset = s.viewTimelineInset; } return kind; };
        let x = e; while (x && !has(x)) x = x.parentElement; x ||= [...document.querySelectorAll('*')].find(has); if (!x) return null; if (kind === 'view') { e = x; source = scroller(x); }
      } else if (kind === 'scroll') source = /root/.test(words) ? document.scrollingElement : /self/.test(words) ? e : scroller(e); else { source = scroller(e); inset = words.replace(/\b(block|inline|x|y)\b/g, '').trim() || 'auto'; }
      const page = source === document.scrollingElement || source === document.documentElement, across = /inline|\bx\b/.test(words), at = page ? (across ? scrollX : scrollY) : across ? source.scrollLeft : source.scrollTop, view = page ? (across ? innerWidth : innerHeight) : across ? source.clientWidth : source.clientHeight, far = (across ? source.scrollWidth : source.scrollHeight) - view;
      const main = !across && (page ? !roll || roll.page : source === roll?.box);
      if (kind === 'scroll') { if (far <= 0) return () => null; const a = from === 'normal' ? 0 : much(from, far), b = to === 'normal' ? far : much(to, far); return Object.assign(() => ((page ? (across ? scrollX : scrollY) : across ? source.scrollLeft : source.scrollTop) - a) / (b - a || 1), { main }); }
      const html = x => { let v = 0; for (; x; x = x.offsetParent) v += across ? x.offsetLeft + (x.offsetParent?.clientLeft || 0) : x.offsetTop + (x.offsetParent?.clientTop || 0); return v; }, z = e.getBoundingClientRect(), y = page ? null : source.getBoundingClientRect();
      const size = e.offsetHeight === undefined ? (across ? z.width : z.height) : across ? e.offsetWidth : e.offsetHeight, off = e.offsetHeight === undefined ? (across ? z.left - (y?.left || 0) : z.top - (y?.top || 0)) + at : html(e) - (page ? 0 : html(source) + (across ? source.clientLeft : source.clientTop));
      const [i, k = i] = inset.split(/\s+/), start = i === 'auto' ? 0 : much(i, view), end = k === 'auto' ? 0 : much(k, view), c0 = off - view + end, c1 = off + size - start, a = off + size - view + end, b = off - start, lo = Math.min(a, b), hi = Math.max(a, b), RANGE = { cover: [c0, c1], contain: [lo, hi], entry: [c0, lo], exit: [hi, c1], 'entry-crossing': [c0, a], 'exit-crossing': [b, c1], scroll: [0, far] };
      const edge = (v, last) => { const [, name, rest] = v.match(/^(cover|contain|entry-crossing|exit-crossing|entry|exit|scroll)?\s*(.*)$/), [p, q] = RANGE[name || 'cover']; return !rest || rest === 'normal' ? (last ? q : p) : p + much(rest, q - p); }, p = edge(from, false), q = edge(to, true);
      return Object.assign(() => ((page ? (across ? scrollX : scrollY) : across ? source.scrollLeft : source.scrollTop) - p) / (q - p || 1), { main });
    }
    let followers = 0;
    function tie() {
      if (!lines) return; const fresh = [];
      for (const e of document.querySelectorAll('html,body,body *')) for (const part of ['', '::before', '::after']) {
        if (tied.get(e)?.[part]) continue; const s = getComputedStyle(e, part || null); if (!s.animationTimeline || s.animationName === 'none' || (part && s.content === 'none') || split(s.animationTimeline).every(l => l === 'auto')) continue;
        const col = (v, i) => { const l = split(v || 'normal'); return l[i % l.length]; }, list = split(s.animationName).map((name, i) => { const line = col(s.animationTimeline, i); return { name, line, far: /^(auto|none)$/.test(line) ? null : follows(e, line, col(s.animationRangeStart, i), col(s.animationRangeEnd, i)) || (() => null), time: col(s.animationDuration, i), wait: col(s.animationDelay, i), count: col(s.animationIterationCount, i) }; });
        fresh.push([e, part, list]);
      }
      const rules = [];
      for (const [e, part, list] of fresh) {
        const id = e.getAttribute('data-ljt') || String(tied.size + 1); e.setAttribute('data-ljt', id); tied.set(e, { ...tied.get(e), [part]: list }); followers += list.filter(x => x.far?.main).length;
        rules.push([`[data-ljt="${id}"]${part}`, `animation-timeline:auto!important;animation-duration:${list.map(x => x.far ? '1s' : x.time)}!important;animation-delay:${list.map(x => x.far ? '0s' : x.wait)}!important;animation-iteration-count:${list.map(x => x.far && x.count === 'infinite' ? 1 : x.count)}!important`]);
      }
      if (!rules.length) return; // Safari loses an animation that changes from one to the other: it has to go and come back
      for (const [who] of rules) sheet.insertRule(who + '{animation:none!important}'); document.getAnimations(); for (const _ of rules) sheet.deleteRule(0);
      for (const [who, what] of rules) sheet.insertRule(`${who}{${what}}`);
    }

    const LOOK = 'display position top right bottom left z-index float width height min-width min-height max-width max-height box-sizing margin-top margin-right margin-bottom margin-left padding-top padding-right padding-bottom padding-left border-top border-right border-bottom border-left border-radius background-color box-shadow opacity visibility transform transform-origin translate rotate scale filter mix-blend-mode clip-path object-fit object-position vertical-align align-self justify-self grid-area flex order image-rendering'.split(' ');

    function hold() { // animations of the browser follow our clock too
      for (const a of document.getAnimations({ subtree: true })) {
        const line = tied.size && a.animationName && tied.get(a.effect?.target)?.[a.effect.pseudoElement || '']?.find(x => x.far && x.name === a.animationName);
        if (line) { const far = line.far(), end = a.effect.getComputedTiming().endTime; if (far === null) a.cancel(); else { a.pause(); a.currentTime = far < 0 ? -1 : far > 1 ? end + 1 : Math.min(end - 0.001, far * end); } continue; }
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
        now = next; creep = 0; if (plan) put(glide(now / 1000, plan)); told(); hold(); const list = [...frames.values()]; frames.clear(); for (const f of list) run(f, now); look();
        await breathe();
      }
      hold();
    }

    // the page as it is now, without anything that moves by itself
    const small = (c, share) => { const s = document.createElement('canvas'); s.width = Math.max(1, Math.round(c.width * share)); s.height = Math.max(1, Math.round(c.height * share)); const x = context.call(s, '2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s.width, s.height); return s; };
    function snapshot(share = 1, whole = !!plan) { // share: for a first look, the drawings of scripts may be smaller; whole: the page may have been scrolled
      const root = document.documentElement, copy = root.cloneNode(true), a = [root, ...root.querySelectorAll('*')], b = [copy, ...copy.querySelectorAll('*')], at = new Map(a.map((e, i) => [e, b[i]])); let css = ''; const swaps = [], stuck = [], far = whole || window.scrollY > 0 || where() > 0;
      if (far) { // what stays on the screen while the page goes on: how far it has been carried along
        for (const e of a) if (e.parentElement && getComputedStyle(e).position === 'sticky') { e.setAttribute('data-ljs', ''); stuck.push(e); }
        if (stuck.length) { const see = () => stuck.map(e => { const z = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return [z.left - p.left, z.top - p.top]; }), now = see(); loose.disabled = false; const own = see(); loose.disabled = true; now.forEach((v, i) => { stuck[i] = [stuck[i], v[0] - own[i][0], v[1] - own[i][1]]; }); }
      }
      a.forEach((e, i) => {
        const c = b[i], n = e.localName;
        if (n === 'canvas') { // without scripts a canvas takes no room: a picture stands in for it
          const p = document.createElement('img'), l = getComputedStyle(e); for (const x of e.attributes) if (x.name !== 'width' && x.name !== 'height') p.setAttribute(x.name, x.value);
          for (const k of LOOK) p.style.setProperty(k, l.getPropertyValue(k), 'important'); p.setAttribute('decoding', 'sync'); try { p.src = (share < 1 && e.width && e.height ? small(e, share) : e).toDataURL(); } catch { /* not readable */ } swaps.push([c, p]);
        }
        else if (n === 'input' || n === 'textarea') { if (n === 'textarea') c.textContent = e.value; else { c.setAttribute('value', e.value); e.checked ? c.setAttribute('checked', '') : c.removeAttribute('checked'); } }
        else if (n === 'style' && e.sheet) { try { if (e.sheet.cssRules.length && !/\S/.test(e.textContent)) c.textContent = [...e.sheet.cssRules].map(r => r.cssText).join('\n'); } catch { /* fine */ } }
        if (e.scrollTop || e.scrollLeft) if (e !== document.scrollingElement) { const s = getComputedStyle(e); if (s.overflow !== 'visible') for (const k of c.children) k.style.setProperty('translate', `${-e.scrollLeft}px ${-e.scrollTop}px`); }
      });
      let n = 0;
      for (const x of document.getAnimations({ subtree: true })) {
        const e = x.effect?.target, c = at.get(e), part = x.effect?.pseudoElement; if (!c) continue;
        const names = new Set(); for (const k of x.effect.getKeyframes()) for (const p of Object.keys(k)) if (!/^(offset|computedOffset|easing|composite)$/.test(p)) names.add(p === 'cssOffset' ? 'offset' : p === 'cssFloat' ? 'float' : p.startsWith('--') ? p : p.replace(/[A-Z]/g, m => '-' + m.toLowerCase()));
        const s = getComputedStyle(e, part || null);
        if (part) { const id = c.getAttribute('data-ljp') || String(++n); c.setAttribute('data-ljp', id); css += `[data-ljp="${id}"]${part}{${[...names].map(p => `${p}:${s.getPropertyValue(p)}!important`).join(';')}}`; }
        else for (const p of names) c.style.setProperty(p, s.getPropertyValue(p), 'important');
      }
      for (const [e, dx, dy] of stuck) { const c = at.get(e), p = swaps.find(x => x[0] === c)?.[1] || c; for (const [k, v] of [['position', 'relative'], ['top', dy + 'px'], ['left', dx + 'px'], ['right', 'auto'], ['bottom', 'auto']]) p.style.setProperty(k, v, 'important'); }
      if (far) { // the page moves up behind the window; what is fixed to the window stays
        const s = getComputedStyle(root); css += `html{margin-top:${-window.scrollY}px!important;display:flow-root!important;overflow:visible!important${s.backgroundImage === 'none' ? '' : `;height:${root.offsetHeight}px!important`}}`; if (s.overflow === 'visible') css += 'body{overflow:visible!important}';
      }
      for (const [c, p] of swaps) { for (const k of c.style) if (!p.style.getPropertyValue(k)) p.style.setProperty(k, c.style.getPropertyValue(k), 'important'); c.replaceWith(p); }
      for (const e of copy.querySelectorAll('script,noscript,template,link,iframe,object,embed')) e.remove();
      for (const s of document.adoptedStyleSheets || []) if (!s.disabled) try { css += [...s.cssRules].map(r => r.cssText).join('\n'); } catch { /* fine */ }
      const still = document.createElement('style'); still.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' + css; (copy.querySelector('body') || copy).append(still);
      return new XMLSerializer().serializeToString(copy);
    }

    // Another address comes in real time, not in ours: sooner on one computer, later on the next. So the page says that it is going, before the next picture is done.
    let whole = false; const bye = () => parent.postMessage({ key, left: true }, '*'); window.addEventListener('load', () => { whole = true; });
    window.addEventListener('beforeunload', bye, true); window.addEventListener('pagehide', bye, true);
    let last = 0;
    window.addEventListener('message', async e => {
      const d = e.data; if (!d || d.key !== key) return; e.stopImmediatePropagation(); if (d.id === last) return; last = d.id;
      try {
        if (d.arrived && !whole) return bye(); // Safari stops reading a page that wants to go
        const answer = { key, id: d.id };
        if (d.type === 'ready') {
          await document.fonts?.ready; await breathe(); if (d.probe) answer.stage = stageOf(window);
          roll = rollOf(window); plan = d.plan || null; lines = d.lines; if (plan && roll) { roll.box.setAttribute('data-ljr', ''); sheet.insertRule('[data-ljr]{scroll-snap-type:none!important}'); }
          tie(); hold(); const list = [...frames.values()]; frames.clear(); for (const f of list) run(f, now); look(); // a page draws once before anybody sees it
          Object.assign(answer, { far: roll?.far || 0, view: roll?.view || 0, followers });
        }
        if (d.type === 'at') { await goOn(d.t * 1000); if (lines) { tie(); hold(); } }
        if (d.type === 'at' && d.look === undefined) answer.page = snapshot(d.share);
        else if (d.type === 'at') { const y = where(); put(d.look); answer.page = snapshot(d.share, true); put(y); } // further down, and nobody in the page hears of it
        if (d.type === 'at') { const see = e => { const c = e && getComputedStyle(e).backgroundColor; return !c || /^(transparent|rgba\(.*, 0\))$/.test(c) ? null : c; }; answer.behind = see(document.documentElement) || see(document.body); }
        if (d.type === 'why') answer.why = waitsFor(window, [...heard], !!roll);
        answer.errors = errors.splice(0); parent.postMessage(answer, '*');
      } catch (x) { parent.postMessage({ key, id: d.id, failed: String(x) }, '*'); }
    }, true);
  }

  // the same page, for looking at: closed on all sides as well. g: it goes down by itself
  J.closedPage = (text, dark, g) => `<!doctype html><meta http-equiv="Content-Security-Policy" content="${RULES}">${SHUT}${asks(dark)}${g ? `<script>(${inline(down.toString())})(${J.rollOf},${J.glide},${JSON.stringify(g)});document.currentScript.remove()</scr` + 'ipt>' : ''}${text}`;
  function down(rollOf, glide, g) {
    addEventListener('load', () => {
      const s = document.createElement('style'); s.textContent = '*{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}[data-ljr]{scroll-snap-type:none!important}'; document.head.append(s);
      let r = null, began = null, tries = 0;
      const go = t => { r ??= rollOf(window); if (!r) { if (tries++ < 300) requestAnimationFrame(go); return; } if (began === null) { began = t; r.box.setAttribute('data-ljr', ''); } const s = (t - began) / 1000; r.box.scrollTo({ top: glide(s, g), behavior: 'instant' }); if (s < g.length) requestAnimationFrame(go); }; requestAnimationFrame(go);
    });
  }
  // scripts that ask which look is wanted get the same answer as the style sheets
  const asks = dark => `<script>{const w=${J.mediaWords},m=matchMedia.bind(window);window.matchMedia=q=>m(w(q,${!!dark}));document.currentScript.remove()}</scr` + 'ipt>';

  const inline = s => s.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');

  class Live {
    constructor(text, width, height, dark, born, lines) { this.born = born; this.lines = lines; this.plan = null; this.text = text; this.dark = dark; this.w = width; this.h = height; this.waits = new Map(); this.n = 0; this.hear = e => { const f = this.frame; if (!f || e.source !== f.contentWindow || e.data?.key !== this.key) return; if (e.data.left) return this.leave(); if (e.data.small) return this.again?.(); const w = this.waits.get(e.data.id); this.waits.delete(e.data.id); w?.(e.data); }; addEventListener('message', this.hear); }
    // It went to another address, now or between two questions: nobody is there to answer any more.
    leave() { this.gone = true; this.arrived?.(); for (const w of this.waits.values()) w({ left: true }); this.waits.clear(); }
    async start(probe) {
      this.frame?.remove(); this.key = Math.random().toString(36).slice(2); this.t = 0; this.gone = false;
      const f = this.frame = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
      f.style.cssText = `position:fixed;left:-99999px;top:0;width:${this.w}px;height:${this.h}px;border:0;pointer-events:none`;
      // first the frame with its size, then the page: a script may ask for the width of the window straight away
      const empty = new Promise(ok => f.onload = ok); f.srcdoc = '<!doctype html>'; document.body.append(f); f.getBoundingClientRect(); await Promise.race([empty, J.pause(10000)]); f.getBoundingClientRect();
      const text = sized => `<!doctype html><meta http-equiv="Content-Security-Policy" content="${RULES}">${SHUT}${asks(this.dark)}<script>(${inline(clockwork.toString())})(${JSON.stringify(this.key)},${this.born},${sized},{stageOf:${J.stageOf},rollOf:${J.rollOf},glide:${J.glide},waitsFor:${inline(J.waitsFor.toString())}});document.currentScript.remove()</scr` + `ipt>` + this.text;
      const come = go => { const there = new Promise(ok => { this.again = () => ok('small'); f.onload = this.arrived = () => ok(true); }); go(); return Promise.race([there, J.pause(8000)]); };
      let arrived = await come(() => { f.srcdoc = text(false); });
      if (arrived === 'small') { // then an empty page first, and when that has its size, this one is written into it
        await come(() => { f.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${RULES}"><script>addEventListener('message',e=>{if(e.data?.key!==${JSON.stringify(this.key)}||!e.data.text)return;const t=e.data.text;document.open();document.write(t);document.close()})</scr` + 'ipt>'; });
        for (const w of [this.w - 1, this.w]) { f.style.width = w + 'px'; f.getBoundingClientRect(); }
        arrived = await come(() => f.contentWindow.postMessage({ key: this.key, text: text(true) }, '*'));
      }
      // The next one is a second page in the same frame. Or the first one, on a very slow computer: perhaps nobody was there yet to hear the question.
      let late = !arrived; f.onload = () => { if (!late) return this.leave(); late = false; f.contentWindow.postMessage({ ...this.asked, arrived: true }, '*'); };
      return this.ask('ready', { arrived, probe, plan: this.plan, lines: this.lines }, 30000); // on a slow computer a page may work for a long time before it is there
    }
    ask(type, more = {}, patience = 15000) {
      const id = ++this.n; return new Promise((ok, no) => {
        if (this.gone) return no(new J.Trouble('left'));
        const enough = J.awake(patience, () => { this.waits.delete(id); no(new J.Trouble('stuck')); });
        this.waits.set(id, d => { enough(); d.left ? no(new J.Trouble('left')) : d.failed ? no(new Error(d.failed)) : ok(d); }); this.frame.contentWindow.postMessage(this.asked = { key: this.key, id, type, ...more }, '*');
      });
    }
    async at(t, share, look) { if (t < this.t - 1e-6 || !this.frame) await this.start(); this.t = t; return this.ask('at', { t, share, look }); }
    stop() { removeEventListener('message', this.hear); this.frame?.remove(); this.frame = null; }
  }
  J.pause = ms => new Promise(ok => setTimeout(ok, ms));
  // After so many ms in which we were awake -> a function that calls it off. While the computer sleeps, or the page keeps the whole
  // browser busy (Safari, Firefox), no answer can be heard: that is no reason to give up in the moment it is over.
  J.awake = (ms, done) => { let was = performance.now(), t; const go = () => { const now = performance.now(); ms -= Math.min(1000, now - was); was = now; ms > 0 ? next() : done(); }, next = () => { t = setTimeout(go, Math.min(500, ms)); }; next(); return () => clearTimeout(t); };

  // html (an element, cleaned) -> a picture that holds the page
  function wrap(html, width, height, dark, behind) {
    const body = html.querySelector('body');
    const doc = document.implementation.createDocument(SVG, 'svg', null), root = doc.documentElement, hole = doc.createElementNS(SVG, 'foreignObject');
    for (const [n, v] of Object.entries({ width, height, viewBox: `0 0 ${width} ${height}` })) root.setAttribute(n, v); root.setAttribute('style', `--lj:@LJ@s;color-scheme:only ${dark ? 'dark' : 'light'}`);
    hole.setAttribute('width', width); hole.setAttribute('height', height); const page = doc.importNode(html, true); hole.append(page); if (behind) { const r = doc.createElementNS(SVG, 'rect'); r.setAttribute('width', width); r.setAttribute('height', height); r.setAttribute('fill', behind); root.append(r); } root.append(hole);
    // what a browser gives every page, and what a page inside a picture does not get by itself
    const base = doc.createElementNS(XHTML, 'style'); base.textContent = `:where(html){display:block;width:${width}px;height:${height}px;overflow:hidden;position:relative}:where(body){display:block;margin:8px}`; page.prepend(base);
    if (!body) page.setAttribute('style', (page.getAttribute('style') || ''));
    return root;
  }

  // the colour behind the page goes to the whole picture, as it would in a window
  function ground(win, html, body) {
    const see = s => s && (s.backgroundImage !== 'none' || !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor)); const h = win.getComputedStyle(html), b = body && win.getComputedStyle(body);
    return see(h) ? null : see(b) ? 'body' : 'none';
  }

  const isMoving = html => { for (const s of html.querySelectorAll('script')) if (/\S/.test(s.textContent) && !/json|importmap|template|text\/(?!javascript|babel)/i.test(s.getAttribute('type') || '')) return true; return !!html.querySelector('script[src]') || [...html.querySelectorAll('*')].some(e => [...e.attributes].some(a => /^on/i.test(a.name))); };

  J.openPage = async function (text, { dark = false, onStep, signal, seconds, part } = {}) {
    const doc = new DOMParser().parseFromString(text, 'text/html'), html = doc.documentElement, notes = new Set();
    const libraries = [...html.querySelectorAll('script[src]')].map(s => s.getAttribute('src')).filter(J.isOutside);
    let width = 1280, height = 720; const seen = { theme: false };
    const cleaned = (tree, win) => { const s = J.clean(tree, { dark, matches: q => win.matchMedia(q).matches, notes }); seen.theme ||= s.theme; return tree; };
    const xml = tree => new XMLSerializer().serializeToString(tree);

    const lines = /(animation|scroll|view)-timeline|animationTimeline/.test(text), known = globalThis.CSS?.supports('animation-timeline', 'view()'), WHY = ['wheel', 'click', 'mouse', 'inside'];
    const why = found => lines && !known ? 'browser' : WHY.includes(found) ? found : notes.has('styles') ? 'styles' : '';
    if (!isMoving(html) && part !== 'whole' && !(lines && known)) {
      // no scripts: everything can be worked out beforehand, like an SVG
      const room = await J.room(width, height);
      try {
        cleaned(html, room.win); const playing = html.outerHTML; let copy = room.doc.importNode(html, true); room.doc.replaceChild(copy, room.doc.documentElement);
        const stage = J.stageOf(room.win); if (stage) { [width, height] = stage; room.frame.style.width = width + 'px'; room.frame.style.height = height + 'px'; }
        const css = J.tameCss(html, copy, room.win), kind = ground(room.win, copy, copy.querySelector('body')), smil = J.tameSmil(html), round = J.findRound([...css.rhythm, ...(smil ? smil.rhythm : [])]), extra = css.settle(round);
        if (extra) { const s = doc.createElement('style'); s.textContent = extra; html.append(s); }
        const roll = J.rollOf(room.win), moving = round.length ? css.count + (smil ? smil.count : 0) : 0, waits = moving ? '' : why(J.waitsFor(room.win, [], !!roll)); spread(html, kind);
        const fixed = smil ? null : xml(wrap(html, width, height, dark)).split('@LJ@');
        return { kind: 'page', width, height, round, theme: seen.theme, notes, moving, why: waits, ...partOf(roll), playing, picture(t) { return J.picture(this.frame(t)); }, frame(t) { t = +t.toFixed(6); if (fixed) return fixed.join(t); smil.at(t, round); return xml(wrap(html, width, height, dark)).split('@LJ@').join(t); } };
      } finally { room.close(); }
    }

    for (const e of html.querySelectorAll('meta[http-equiv],base,iframe,object,embed,link')) { if (e.localName === 'link' && /stylesheet/i.test(e.rel)) notes.add(/font/i.test(e.getAttribute('href')) ? 'fonts' : 'styles'); if (e.localName === 'iframe') notes.add('frames'); e.remove(); }
    for (const s of html.querySelectorAll('style')) s.textContent = J.walkCss(s.textContent, { media: q => J.mediaWords(q, dark) + ' ', url: () => null, atImport: () => {} });
    const theme = /prefers-color-scheme/i.test(text); text = html.outerHTML;
    const born = Date.now(), live = new Live(text, width, height, dark, born, lines && known), room = await J.room(width, height); let first, twin;
    try {
      first = await live.start(true);
      if (first.stage) { [width, height] = first.stage.map(v => Math.max(16, Math.min(4096, +v || 0))); live.w = width; live.h = height; room.frame.style.width = width + 'px'; room.frame.style.height = height + 'px'; first = await live.start(); }
      let kind; const sheets = new Map(), far = Math.min(4e5, +first.far || 0), roll = far > 0 && { far, view: Math.max(100, +first.view || height) };
      async function draw(live, t, share, look) {
        const d = await live.at(t, share, look); film.errors.push(...d.errors);
        const page = new DOMParser().parseFromString(d.page, 'application/xhtml+xml'); if (page.getElementsByTagName('parsererror').length) throw new J.Trouble('broken');
        const tree = page.documentElement;
        for (const s of tree.querySelectorAll('style')) { const c = sheets.get(s.textContent); if (c != null) { s.textContent = c; s.setAttribute('data-done', ''); } }
        const fresh = [...tree.querySelectorAll('style:not([data-done])')].map(s => [s, s.textContent]); cleaned(tree, room.win); for (const [s, was] of fresh) if (was.length < 4e5) sheets.set(was, s.textContent);
        if (kind === undefined) { const copy = room.doc.importNode(tree, true); room.doc.replaceChild(copy, room.doc.documentElement); kind = ground(room.win, copy, copy.querySelector('body')); }
        spread(tree, kind); const smil = tree.querySelector('animate,animateTransform,animateMotion,set') && J.tameSmil(tree); if (smil) smil.at(t, { speeds: new Map() });
        return xml(wrap(tree, width, height, dark, d.behind)).split('@LJ@').join(0);
      }
      const film = {
        kind: 'live', width, height, round: { from: 0, length: 10, loops: false, speeds: new Map() }, notes, moving: 1, playing: text, errors: first.errors || [], libraries, theme,
        frame: (t, share) => draw(live, t, share),
        async picture(t) { return J.picture(await this.frame(t)); },
        close() { live.stop(); room.close(); },
      };
      // Longer than a screen: does it do something when it is scrolled? Then all of it goes by. Otherwise the first screen is enough, as long as something moves there.
      if (roll) {
        if (!part) {
          part = first.followers > 0 ? 'whole' : 'top';
          if (part === 'top') { twin = new Live(text, width, height, dark, born, false); if (await answers(film, draw, live, twin, roll, { onStep, signal })) part = 'whole'; twin.stop(); }
        }
        live.t = Infinity; live.plan = null; // from the start again
        if (part === 'whole') { film.glide = live.plan = J.glideFor(roll.far, roll.view, seconds); film.round = { from: 0, length: film.glide.length, loops: false, cover: film.glide.wait, speeds: new Map() }; }
      }
      Object.assign(film, partOf(roll, part));
      if (seconds && !film.glide) film.round = { from: 0, length: seconds, loops: true, chosen: true, speeds: new Map() };
      if (!film.glide) await watch(film, { onStep, signal, seconds });
      if (!film.moving) film.why = film.errors.some(e => !/^could not load /.test(e)) ? 'error' : why((await live.ask('why')).why);
      await J.pause(50); if (live.gone) throw new J.Trouble('left'); // Safari says so a moment later
      return film;
    } catch (e) { twin?.stop(); live.stop(); room.close(); throw e; }
  };

  const partOf = (roll, part = 'top') => roll ? { part, screens: 1 + roll.far / roll.view } : {};

  // Two of the same page, at the same time by the same clock. One is scrolled and knows it, the other is only looked at further down.
  // Where they differ, the page has answered.
  async function answers(film, draw, live, twin, roll, { onStep, signal }) {
    const steps = Math.min(12, Math.ceil(roll.far / roll.view)), each = 0.7, { size, w, h, see } = eye(film); live.t = Infinity; live.plan = { far: roll.far, steps, each };
    for (let k = 1; k <= steps; k++) {
      J.check(signal); onStep?.(k, steps); const t = k * each - 0.05, both = await Promise.all([draw(live, t, size * 2), draw(twin, t, size * 2, roll.far * k / steps)]), seen = new Changes(0, w, h);
      if (both[0] !== both[1]) { for (let i = 0; i < 2; i++) seen.look(await see(both[i]), i); if (seen.places.length > w * h * 0.003) return true; }
    }
    return false;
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
  // looks at pictures from a little further away: 40000 points are enough
  function eye(film, fine) {
    const size = Math.min(1, Math.sqrt(40000 / (film.width * film.height))), w = Math.max(8, Math.round(film.width * size)), h = Math.max(8, Math.round(film.height * size)), x = J.canvas(w, h).getContext('2d', { willReadFrequently: true });
    // Firefox leaves out what is thinner than a point, also a cursor. fine: large first, then half of it until it fits, which loses nothing
    const steps = []; for (let k = 2 ** Math.ceil(Math.log2(1 / size)); fine && k > 1; k /= 2) steps.push(J.canvas(w * k, h * k).getContext('2d'));
    const halve = img => { for (const c of steps) { const { width, height } = c.canvas; c.clearRect(0, 0, width, height); c.drawImage(img, 0, 0, width, height); img = c.canvas; } x.drawImage(img, 0, 0, w, h); };
    // see-through parts get a colour that nothing is likely to have
    return { size, w, h, async see(svg) { const img = await J.picture(svg); x.fillStyle = '#8a7a96'; x.fillRect(0, 0, w, h); halve(img); return x.getImageData(0, 0, w, h).data; } };
  }
  async function watch(film, { onStep, signal, seconds }, fine) {
    const fps = 10, most = 24, { size, w, h, see } = eye(film, fine), seen = [], since = [0, 1, 5, 10, 20].map(from => new Changes(from, w, h)), began = performance.now(); let was = null, changed = 0;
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
      if (now !== was) { seen.push(await see(now)); was = now; if (i > 1) changed++; } else seen.push(seen[i - 1]);
      for (const s of since) if (i <= s.from || seen[i] !== seen[i - 1]) s.look(seen[i], i); onStep?.(i, most * fps);
      if (fine && i === 50 && !since[1].places.length) break;
      if (seconds) { if (since[1].places.length || i / fps >= seconds) break; continue; } // how long is known, only not whether it moves
      const late = performance.now() - began > (since[1].places.length || i < 100 ? 20000 : 8000); if (i === 30 || i === 60 || i === 100 || i === 150 || i === most * fps || late) { const r = back(); if (r) { film.round = { ...(r.from > 1 ? { from: 0, length: r.from + r.length, entrance: r.from } : r), loops: true, speeds: new Map() }; return; } if (late) break; }
    }
    // what is there after the first moment and stays was only being drawn. Something changes and nothing is seen: once more with better eyes
    if (!since[1].places.length) { if (changed && !fine) return watch(film, { onStep, signal, seconds }, true); film.moving = 0; } if (!film.moving || seconds) return;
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
