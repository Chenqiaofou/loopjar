// Pages that are longer than a screen: what rolls, how fast it goes by, and what a page waits for that does not move at all.
// Most of these are also sent into the frame of a page, so each of them stands on its own.
(function (J) {
  'use strict';

  // Is it a poster, a box with a size of its own (1080×1920) that does not fit into the window? Then the window takes its size.
  // A page that simply goes on below is none: the more there is in it, the longer it gets.
  J.stageOf = function (win) {
    const W = win.innerWidth, H = win.innerHeight, size = e => e.getBoundingClientRect(), tried = (e, css, see) => { const old = e.getAttribute('style'); e.style.cssText += ';transition:none!important;' + css; const got = see(); e.style.cssText = (old || '') + ';transition:none!important'; size(e); old === null ? e.removeAttribute('style') : e.setAttribute('style', old); return got; };
    let box = win.document.body, page = false;
    for (let i = 0; i < 4 && box; i++) {
      const inside = [...box.children].filter(c => !/^(script|style|link|template|noscript|meta)$/.test(c.localName) && win.getComputedStyle(c).display !== 'none' && c.getClientRects().length); if (inside.length !== 1) return null;
      const around = box; box = inside[0]; const { width, height, right, bottom } = size(box); if (width < 200 || height < 200 || (right <= W + 1 && bottom <= H + 1)) continue;
      const drawn = /^(svg|canvas|img|video)$/.test(box.localName), high = drawn || tried(box, 'height:auto!important;min-height:0!important;aspect-ratio:auto!important', () => size(box).height) < height - 2;
      if (right <= W + 1) {
        if (width > W * 0.9) { if (!drawn && !(high && height % H && tried(around, `width:${W / 2}px!important;min-width:0!important`, () => size(box).width) > width - 2)) { page = true; continue; } }
        else if (!high && (page || height > width * 2.3)) { page = true; continue; }
      }
      return [width, height].map(v => Math.round(Math.min(4096, v)));
    }
    return null;
  };

  // What goes up when somebody scrolls: the page, or a box that fills it. null: everything is on the screen already.
  J.rollOf = function (win) {
    const doc = win.document, page = doc.scrollingElement || doc.documentElement, W = win.innerWidth, H = win.innerHeight, flow = e => win.getComputedStyle(e).overflowY, least = 40; // a margin that hangs over is no second screen
    const all = flow(doc.documentElement), shut = /hidden|clip/.test(all === 'visible' && doc.body ? flow(doc.body) : all);
    if (!shut && page.scrollHeight - H > least) return { box: page, page: true, far: page.scrollHeight - H, view: H };
    let best = null;
    for (const e of doc.body ? [doc.body, ...doc.body.querySelectorAll('*')] : []) if (e !== page && e.scrollHeight - e.clientHeight > least && e.clientWidth > W * 0.6 && e.clientHeight > H * 0.6 && /auto|scroll/.test(flow(e)) && !(e === doc.body && all === 'visible')) if (!best || e.clientHeight * e.clientWidth > best.box.clientHeight * best.box.clientWidth) best = { box: e, page: false, far: e.scrollHeight - e.clientHeight, view: e.clientHeight };
    return best;
  };

  // One way down: a moment at the top, an even pace that starts and ends softly, a moment at the bottom.
  J.glideFor = function (far, view, seconds) {
    const screens = far / view, wait = 1, rest = 1.5, go = seconds ? Math.max(0.5, seconds - wait - rest) : Math.max(1, Math.min(screens * 2.4, Math.max(45, screens)));
    return { far, wait, go, length: seconds || wait + go + rest };
  };
  // where the page is after t seconds
  J.glide = function (t, g) {
    if (g.steps) { const k = Math.floor(t / g.each + 1e-6); return g.far * Math.min(1, (k + Math.min(1, (t / g.each - k) * 2)) / g.steps); } // from screen to screen, only to try it out
    const u = Math.min(g.go, Math.max(0, t - g.wait)), soft = Math.min(0.6, g.go / 3), pace = 1 / (g.go - soft);
    return g.far * (u < soft ? pace * u * u / (2 * soft) : u > g.go - soft ? 1 - pace * (g.go - u) ** 2 / (2 * soft) : pace * (u - soft / 2));
  };

  // Nothing moves. What is it waiting for? 'wheel', 'click', 'mouse', 'inside' (a GIF or a video), or '' if nobody knows.
  J.waitsFor = function (win, heard = [], rolls = false) {
    const doc = win.document, names = new Set(heard), all = [win, doc, ...doc.querySelectorAll('*')], begins = [...doc.querySelectorAll('[begin]')].map(e => e.getAttribute('begin')).join(' '), some = re => [...names].some(n => re.test(n)); let over = false, down = false;
    for (const n of ['click', 'mousedown', 'pointerdown', 'touchstart', 'keydown', 'mousemove', 'mouseover', 'mouseenter', 'pointermove', 'pointerenter', 'wheel']) if (all.some(e => typeof e['on' + n] === 'function')) names.add(n);
    const read = rules => { for (const r of rules) { if (r.selectorText && /(^|;)\s*(transform|translate|rotate|scale|animation|offset|stroke-dash|width|height|left|right|top|bottom|clip-path)[\w-]*\s*:/.test(r.style.cssText)) { over ||= /:hover/.test(r.selectorText); down ||= /:(active|focus|checked|target)/.test(r.selectorText); } if (r.cssRules?.length) read(r.cssRules); } };
    for (const s of doc.styleSheets) try { read(s.cssRules); } catch { /* not ours to read */ }
    if (doc.querySelector('video,img[src^="data:image/gif"],image[href^="data:image/gif"]')) return 'inside';
    if (!rolls && some(/^(wheel|mousewheel|DOMMouseScroll|touchmove)$/)) return 'wheel';
    if (down || /click|mousedown|accessKey/.test(begins) || some(/^(dbl)?click$|^(mouse|pointer|key|touch)(down|up|press|start|end)$/)) return 'click';
    return over || /mouse(over|enter|move)/.test(begins) || some(/^(mouse|pointer)(move|enter|over)$/) ? 'mouse' : '';
  };
})(globalThis.Loopjar ||= {});
