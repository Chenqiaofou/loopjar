// An animated SVG, opened: how big, how long, and what it looks like at any moment.
// The file belongs to somebody else. It is looked at in a frame where scripts cannot run, and drawn as a picture,
// where the browser itself allows neither scripts nor the internet.
(function (J) {
  'use strict';
  const SVG = 'http://www.w3.org/2000/svg', XLINK = 'http://www.w3.org/1999/xlink';

  J.Trouble = class extends Error { constructor(word, detail) { super(word); this.word = word; this.detail = detail; } };

  // text -> <svg> element. Repairs what browsers would also forgive in a page (missing xmlns, &nbsp;, open tags).
  J.parseSvg = function (text) {
    text = text.replace(/^\uFEFF/, '').trim();
    const at = text.search(/<svg[\s>]/i); if (at < 0) throw new J.Trouble('no-svg');
    const xml = t => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'); return d.getElementsByTagName('parsererror').length || d.documentElement.localName !== 'svg' || d.documentElement.namespaceURI !== SVG ? null : d.documentElement; };
    let root = xml(text);
    if (!root) {
      const found = new DOMParser().parseFromString(text.slice(at), 'text/html').querySelector('svg');
      if (found) { for (const a of [...found.attributes]) if (/^xmlns:(?!xlink)/.test(a.name)) found.removeAttribute(a.name); root = xml(new XMLSerializer().serializeToString(found)); }
    }
    if (!root) throw new J.Trouble('broken');
    return root;
  };

  const UNIT = { '': 1, px: 1, pt: 4 / 3, pc: 16, mm: 96 / 25.4, cm: 96 / 2.54, in: 96, em: 16, rem: 16, ex: 8, q: 96 / 101.6 };
  J.svgSize = function (root) {
    const len = v => { const m = String(v ?? '').trim().match(/^\+?(\d*\.?\d+(?:e[+-]?\d+)?)\s*([a-z]*)$/i); return m && m[2].toLowerCase() in UNIT ? parseFloat(m[1]) * UNIT[m[2].toLowerCase()] : 0; };
    const box = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number), boxed = box.length === 4 && box[2] > 0 && box[3] > 0;
    let w = len(root.getAttribute('width')) || len(root.style?.width), h = len(root.getAttribute('height')) || len(root.style?.height);
    if (boxed) { if (w && !h) h = w * box[3] / box[2]; else if (h && !w) w = h * box[2] / box[3]; else if (!w) { w = box[2]; h = box[3]; } }
    w = w || 300; h = h || 150;
    return { width: w, height: h, boxed };
  };

  // A quiet room: a frame where nothing can run and nothing can be fetched, but styles are worked out.
  J.room = async function (width, height) {
    const f = document.createElement('iframe');
    f.setAttribute('sandbox', 'allow-same-origin'); f.setAttribute('aria-hidden', 'true'); f.tabIndex = -1;
    f.style.cssText = `position:fixed;left:-99999px;top:0;width:${Math.ceil(width)}px;height:${Math.ceil(height)}px;border:0;visibility:hidden;pointer-events:none`;
    f.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';img-src data:;font-src data:"><body style="margin:0">`;
    const ready = new Promise(ok => f.onload = ok); document.body.append(f); await ready;
    return { frame: f, doc: f.contentDocument, win: f.contentWindow, close: () => f.remove() };
  };

  const list = v => { const out = []; let depth = 0, from = 0; for (let i = 0; i <= v.length; i++) { const c = v[i]; if (c === '(') depth++; else if (c === ')') depth--; else if (i === v.length || (c === ',' && !depth)) { out.push(v.slice(from, i).trim()); from = i + 1; } } return out; };
  const seconds = v => parseFloat(v) * (/ms$/.test(v) ? 0.001 : 1) || 0;
  // the CSS animations on one element (or its ::before / ::after), from its worked-out style
  J.cssAnimations = function (style) {
    const names = list(style.animationName || 'none'); if (names.every(n => n === 'none')) return null;
    const col = (v, i) => { const l = list(v); return l[i % l.length]; };
    return names.map((name, i) => {
      const count = col(style.animationIterationCount, i), dir = col(style.animationDirection, i), dur = seconds(col(style.animationDuration, i));
      return { name, delay: seconds(col(style.animationDelay, i)), dur, count: count === 'infinite' ? Infinity : parseFloat(count), swing: /alternate/.test(dir), paused: col(style.animationPlayState, i) === 'paused' };
    });
  };
  J.cssRhythm = a => a.name === 'none' || a.paused || !(a.dur > 0) ? null : J.goesOn(a.count, a.dur) ? { start: Math.max(0, a.delay), period: a.dur * (a.swing ? 2 : 1) } : { end: a.delay + a.dur * a.count };

  // Cleans one tree (not on screen) in place. notes collects what will be missing.
  J.clean = function (root, { dark, matches, notes }) {
    const answer = q => J.mediaAnswer(q, { dark, matches: x => { try { return matches(x); } catch { return false; } } });
    const seen = { theme: false };
    const css = text => J.walkCss(text, {
      media: q => { if (/prefers-color-scheme/i.test(q)) seen.theme = true; return answer(q) ? 'all ' : 'not all '; },
      url: (u, at) => { if (!J.isOutside(u)) return null; notes.add(/@font-face[^}]*$/i.test(text.slice(Math.max(0, at - 2000), at)) ? 'fonts' : 'pictures'); return 'data:,'; },
      atImport: t => { notes.add(/font/i.test(t) ? 'fonts' : 'styles'); },
    });
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const name = el.localName.toLowerCase();
      if (name === 'script') { if (/\S/.test(el.textContent) || el.hasAttribute('src') || el.hasAttribute('href')) notes.add('script'); el.remove(); continue; }
      if (/^(iframe|object|embed|base|link|frame|portal)$/.test(name) || (name === 'meta' && el.hasAttribute('http-equiv'))) {
        if (name === 'link' && /stylesheet/i.test(el.getAttribute('rel') || '')) notes.add(/font/i.test(el.getAttribute('href') || '') ? 'fonts' : 'styles');
        if (name === 'iframe') notes.add('frames');
        el.remove(); continue;
      }
      if (name === 'style') {
        const m = el.getAttribute('media'); if (m) { if (/prefers-color-scheme/i.test(m)) seen.theme = true; if (answer(m)) el.removeAttribute('media'); else { el.textContent = ''; } }
        el.textContent = css(el.textContent); continue;
      }
      if (name === 'img') el.setAttribute('decoding', 'sync'); // or Safari draws the frame before the picture is there
      for (const a of [...el.attributes]) {
        const n = a.localName.toLowerCase();
        if (/^on/.test(n)) { el.removeAttributeNode(a); continue; }
        if (n === 'style') { if (/url\(/i.test(a.value)) a.value = css(a.value); continue; }
        if (/^(href|src|poster|data|srcset)$/.test(n) && name !== 'a') { if (n === 'srcset' ? !/^\s*data:/.test(a.value) : J.isOutside(a.value)) { notes.add(name === 'use' ? 'pictures' : /^(video|audio|source)$/.test(name) ? 'videos' : 'pictures'); el.removeAttributeNode(a); } }
        else if (/url\(/i.test(a.value) && !/url\(\s*['"]?#/i.test(a.value)) a.value = css(a.value);
      }
    }
    return seen;
  };

  // Everything that moves in `tree`, measured on `copy`, the same tree inside the room.
  // Afterwards the tree waits for one number: --lj, the time in seconds.
  J.tameCss = function (tree, copy, win) {
    const a = [tree, ...tree.querySelectorAll('*')], b = [copy, ...copy.querySelectorAll('*')], found = []; let extra = '';
    b.forEach((el, i) => {
      if (/^(style|title|desc|metadata|head|meta)$/i.test(el.localName)) return;
      for (const part of [null, '::before', '::after']) {
        if (part && el.namespaceURI === SVG) continue;
        const style = win.getComputedStyle(el, part); if (part && (style.content === 'none' || style.content === 'normal')) continue;
        const anims = J.cssAnimations(style); if (anims) found.push({ el: a[i], part, anims, n: i });
      }
    });
    return {
      rhythm: found.flatMap(f => f.anims.map(J.cssRhythm)).filter(Boolean),
      count: found.length,
      settle(round) {
        for (const f of found) {
          const delay = f.anims.map(x => { if (x.paused || x.name === 'none') return `${x.delay}s`; const s = J.goesOn(x.count, x.dur) ? J.speedOf(round, x.dur * (x.swing ? 2 : 1)) : 1; return `calc(${x.delay}s - var(--lj)${s === 1 ? '' : ' * ' + s})`; }).join(',');
          const rule = `animation-delay:${delay}!important;animation-play-state:paused!important`;
          if (f.part) { f.el.setAttribute('data-lj', f.n); extra += `[data-lj="${f.n}"]${f.part}{${rule}}`; }
          else { const old = (f.el.getAttribute('style') || '').trim(); f.el.setAttribute('style', old + (old && !old.endsWith(';') ? ';' : '') + rule); }
        }
        return extra;
      },
    };
  };

  // <animate> and friends: which ones, and a way to stop them at any time
  J.tameSmil = function (tree) {
    const all = [...tree.querySelectorAll('*')].filter(J.isSmil).map((el, i) => J.readSmil(el, i)); if (!all.length) return null;
    J.playSmil(all);
    const groups = new Map();
    for (const x of all) {
      const ref = x.el.getAttribute('href') ?? x.el.getAttributeNS(XLINK, 'href');
      const what = ref || (x.el.parentNode.__lj ||= 'n' + x.order), key = what + '|' + (/transform/i.test(x.el.localName) ? 'transform' : /motion/i.test(x.el.localName) ? 'motion' : x.el.getAttribute('attributeName'));
      if (!groups.has(key)) groups.set(key, []); groups.get(key).push(x);
    }
    for (const x of all) x.kept = Object.fromEntries(['begin', 'dur', 'end', 'min', 'max', 'repeatCount', 'repeatDur', 'fill', 'restart', 'id'].map(n => [n, x.el.getAttribute(n)]));
    return {
      rhythm: all.map(x => J.smilRhythm(x)).filter(Boolean), count: all.length,
      at(t, round) {
        for (const group of groups.values()) {
          const on = [];
          for (const x of group) {
            for (const n of ['begin', 'dur', 'end', 'min', 'max', 'repeatCount', 'repeatDur', 'fill', 'restart']) x.el.removeAttribute(n);
            const r = x.spans.length && x.spans[x.spans.length - 1].end === Infinity && x.dur !== Infinity ? J.speedOf(round, x.dur) : 1;
            const state = J.smilAt(x, t * r); if (state) on.push({ x, state }); else x.el.setAttribute('begin', 'indefinite');
          }
          on.sort((p, q) => p.state.begin - q.state.begin || p.x.order - q.x.order);
          on.forEach(({ x, state }, i) => { for (const [n, v] of Object.entries(J.still(x, state, i, on.length))) x.el.setAttribute(n, v); });
        }
      },
    };
  };

  // -> film: { width, height, round, theme, notes, frame(t) -> SVG text }
  J.openSvg = async function (text, { dark = false } = {}) {
    const root = J.parseSvg(text), { width, height, boxed } = J.svgSize(root), notes = new Set();
    const room = await J.room(width, height);
    try {
      const { theme } = J.clean(root, { dark, matches: q => room.win.matchMedia(q).matches, notes });
      if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', SVG);
      if (!boxed) root.setAttribute('viewBox', `0 0 ${width} ${height}`);
      root.setAttribute('width', width); root.setAttribute('height', height);
      const playing = new XMLSerializer().serializeToString(root), copy = room.doc.importNode(root, true);
      room.doc.replaceChild(copy, room.doc.documentElement);
      const css = J.tameCss(root, copy, room.win), smil = J.tameSmil(root);
      const round = J.findRound([...css.rhythm, ...(smil ? smil.rhythm : [])]);
      css.settle(round);
      const moving = round.length ? css.count + (smil ? smil.count : 0) : 0, why = moving ? '' : J.waitsFor(room.win, [], true);
      const old = (root.getAttribute('style') || '').trim();
      root.setAttribute('style', `${old}${old && !old.endsWith(';') ? ';' : ''}--lj:@LJ@s;color-scheme:only ${dark ? 'dark' : 'light'}`);
      const write = () => new XMLSerializer().serializeToString(root);
      const fixed = smil ? null : write().split('@LJ@');
      return {
        kind: 'svg', playing, width, height, round, theme, notes, moving, why, hasFonts: /@font-face/i.test(text), hasPictures: /<image|url\(["']?data:/i.test(text),
        picture(t) { return J.picture(this.frame(t)); },
        frame(t) { t = +t.toFixed(6); if (fixed) return fixed.join(t); smil.at(t, round); return write().split('@LJ@').join(t); },
      };
    } finally { room.close(); }
  };
})(globalThis.Loopjar ||= {});
