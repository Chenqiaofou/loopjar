// The jar: one opened animation, and the ways to take it along.
(function (J) {
  'use strict';
  const hex = c => c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();

  // What is around the animation? Looks at the four sides and at the see-through parts of a few moments.
  J.lookAround = async function (film) {
    const k = Math.min(1, 160 / Math.max(film.width, film.height)), w = Math.max(8, Math.round(film.width * k)), h = Math.max(8, Math.round(film.height * k)), c = J.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
    const sides = { top: [], bottom: [], left: [], right: [] }, light = []; let clear = 0, total = 0, empty = true, first = null, moved = 0;
    for (let i = 0; i < 6; i++) {
      x.clearRect(0, 0, w, h); x.drawImage(await film.picture(film.round.from + film.round.length * i / 6), 0, 0, w, h);
      const d = x.getImageData(0, 0, w, h).data, note = (side, q, y) => { const p = (y * w + q) * 4; if (d[p + 3] > 250) sides[side].push([d[p], d[p + 1], d[p + 2]]); };
      for (let p = 0; p < d.length; p += 4) { const a = d[p + 3]; total++; if (a < 200) clear++; else light.push((d[p] * 2 + d[p + 1] * 5 + d[p + 2]) / 8); if (a > 8) empty = false; }
      for (let q = Math.ceil(w * 0.06); q < w * 0.94; q++) { note('top', q, 1); note('bottom', q, h - 2); }
      for (let y = Math.ceil(h * 0.06); y < h * 0.94; y++) { note('left', 1, y); note('right', w - 2, y); }
      if (!first) first = d; else for (let p = 0; p < d.length; p += 4) if (Math.abs(d[p] - first[p]) + Math.abs(d[p + 1] - first[p + 1]) + Math.abs(d[p + 2] - first[p + 2]) + Math.abs(d[p + 3] - first[p + 3]) > 24) moved++;
    }
    const seeThrough = clear / total > 0.06; // more than rounded corners
    // light things need a dark ground: most of what is there would vanish on white
    const pale = light.length > 0 && light.filter(l => l > 200).length / light.length > 0.6, plain = pale ? '1C1C1E' : 'FFFFFF';
    const look = { empty, moves: moved > 0, seeThrough };
    for (const [side, list] of Object.entries(sides)) {
      if (seeThrough || !list.length) { look[side] = plain; continue; }
      const main = [0, 1, 2].map(a => list.map(v => v[a]).sort((p, q) => p - q)[list.length >> 1]);
      look[side] = hex(main);
    }
    return look;
  };
  // the person chose a ground
  J.onGround = (look, color) => ({ ...look, ...Object.fromEntries(['top', 'bottom', 'left', 'right'].map(s => [s, color])) });

  // A wide animation is small on an upright screen. Often its sides are empty: only sky and floor. They may stay outside.
  // Gives the part from left to right (0…1) in which something is ever to be seen, or null.
  J.middle = async function (film, look, { signal } = {}) {
    const w = 240, h = Math.max(8, Math.round(w * film.height / film.width)), c = J.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true }), n = Math.min(48, Math.max(16, Math.round(film.round.length * 3))); let left = w, right = -1;
    if (look.seeThrough && look.top !== look.bottom) return null;
    for (let i = 0; i < n; i++) {
      J.check(signal); x.fillStyle = '#' + look.top; x.fillRect(0, 0, w, h); x.drawImage(await film.picture(film.round.from + film.round.length * i / n), 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data;
      // round corners do not count, and a side that is not the same all the way down does not matter: each row has its own colour
      for (let y = 0; y < h; y++) { const e = (y * w + (y < h * 0.1 || y > h * 0.9 ? Math.round(w * 0.06) : 2)) * 4, far = q => Math.abs(d[q] - d[e]) + Math.abs(d[q + 1] - d[e + 1]) + Math.abs(d[q + 2] - d[e + 2]) > 20, skip = y < h * 0.1 || y > h * 0.9 ? Math.round(w * 0.06) : 0; for (let a = skip; a < left; a++) if (far((y * w + a) * 4)) { left = a; break; } for (let b = w - 1 - skip; b > right; b--) if (far((y * w + b) * 4)) { right = b; break; } }
      if (left <= 2 && right >= w - 3) return null;
    }
    if (right < left) return null;
    const pad = 0.07, a = Math.max(0, left / w - pad), b = Math.min(1, (right + 1) / w + pad), half = Math.max(0.5 - a, b - 0.5);
    // the middle stays in the middle if that costs little
    const [from, to] = half * 2 < (b - a) * 1.25 ? [Math.max(0, 0.5 - half), Math.min(1, 0.5 + half)] : [a, b];
    return to - from < 0.9 ? { from, to } : null;
  };

  // One moment on a canvas of w×h. Where the canvas is larger, the sky goes on upwards and the floor downwards.
  J.compose = function (ctx, w, h, img, film, look, box = false) {
    const part = box && look.part || { from: 0, to: 1 }, k = Math.min(w / (film.width * (part.to - part.from)), h / film.height), iw = box ? film.width * k : w, ih = box ? film.height * k : h, x = w / 2 - iw * (part.from + part.to) / 2, y = (h - ih) / 2, tall = y >= x;
    const paint = (side, a, b, c, d) => { ctx.fillStyle = '#' + look[side]; ctx.fillRect(a, b, c, d); };
    if (tall) { paint('top', 0, 0, w, Math.ceil(h / 2)); paint('bottom', 0, Math.ceil(h / 2), w, h); } else { paint('left', 0, 0, Math.ceil(w / 2), h); paint('right', Math.ceil(w / 2), 0, w, h); }
    ctx.drawImage(img, x, y, iw, ih);
  };

  // which moments: n of them, evenly spread, so that the last one meets the first
  J.moments = function (film, fps, hold = 0) {
    const { from, length, loops } = film.round, body = Math.max(1, Math.round(length * fps)), extra = loops ? 0 : Math.round(hold * fps);
    return { count: body + extra, at: i => from + (loops ? length * i / body : length * Math.min(1, i / Math.max(1, body - 1))) };
  };

  // shapes: [width, height] of the video
  function shape(film, want, long = 1920) {
    if (want === 'tall') return [long * 9 / 16, long];
    let a = film.width / film.height; if (want === 'post') a = Math.min(2.39, Math.max(9 / 16, a));
    const wide = a >= 1, short = long * 9 / 16; let w = wide ? long : long * a, h = wide ? long / a : long; if (h > short && wide) { h = short; w = short * a; } if (w > short && !wide) { w = short; h = short / a; }
    return [J.even(w), J.even(h)];
  }

  async function video(film, look, want, { onStep, onOwn, signal, own, fps = 30 }) {
    // our own encoder is slower: it gets smaller pictures
    if (!own) { const c = await J.pickEncoder(...shape(film, want), fps, 4e6); own = !c || !(await J.rightColours(c)); J.check(signal); } if (own) onOwn?.();
    const [width, height] = shape(film, want, own ? 1280 : 1920), m = J.moments(film, fps, want === 'slide' ? 0.5 : 1.5), box = Math.abs(width / height - film.width / film.height) > 0.01;
    // a one-second spinner is repeated, or players would do nothing but start again
    const rounds = film.round.loops ? Math.max(1, Math.ceil(8 / (m.count / fps))) : 1;
    if (want === 'tall' && film.width > film.height) look = { ...look, part: await J.middle(film, look, { signal }) };
    let last = null, lastT = -1;
    const draw = async (ctx, i) => { const t = m.at(i); if (t !== lastT) { last = await film.picture(t); lastT = t; } J.compose(ctx, width, height, last, film, look, box); };
    let made; try { made = await J.makeVideo({ width, height, fps, frames: m.count, rounds, draw, onStep, signal, own }); } catch (e) {
      if (own || e instanceof J.Stopped || e instanceof J.Trouble) throw e;
      console.warn('loopjar: the encoder of this browser gave up, using our own.', e); return video(film, look, want, { onStep, onOwn, signal, fps, own: true });
    }
    return { ...made, look, width, height, seconds: m.count * rounds / fps, frames: m.count, rounds, fps };
  }

  async function slide(film, look, name, { title, ...given }) {
    const v = await video(film, look, 'slide', given), c = J.canvas(v.width, v.height);
    J.compose(c.getContext('2d'), v.width, v.height, await film.picture(film.round.cover ?? (film.round.loops ? film.round.from : film.round.from + film.round.length)), film, look);
    const cover = new Uint8Array(await (await new Promise(ok => c.toBlob(ok, 'image/png'))).arrayBuffer());
    const small = Math.max(film.width, film.height) <= 400;
    return { ...v, pptx: J.pptx({ video: v.mp4, cover, width: v.width, height: v.height, seconds: v.seconds, loops: film.round.loops, share: small ? 0.6 : 1, ground: v.width / v.height >= 16 / 9 ? { from: look.top, to: look.bottom } : { from: look.left, to: look.right, across: true }, name, title }) };
  }

  async function chat(film, look, { onStep, signal, limit = 5e6, most = 300 }) {
    const long = Math.max(film.width, film.height); let size = 640;
    const { length, loops, from } = film.round; let wait = Math.max(4, Math.ceil(length * 100 / most));
    for (let attempt = 0; ; attempt++) {
      const w = Math.max(16, Math.round(film.width * size / long)), h = Math.max(16, Math.round(film.height * size / long)), n = Math.max(1, Math.round(length * 100 / wait)), c = J.canvas(w, h), x = c.getContext('2d', { willReadFrequently: true });
      const at = i => from + (loops ? length * i / n : length * Math.min(1, i / Math.max(1, n - 1)));
      const shot = async i => { J.check(signal); J.compose(x, w, h, await film.picture(at(i)), film, look); return x.getImageData(0, 0, w, h).data; };
      const some = [], few = Math.min(n, 20); for (let i = 0; i < few; i++) { some.push(await shot(Math.floor(i * n / few))); onStep?.(i * 0.1 * n / few, n); await J.breathe(); }
      const gif = new J.Gif(w, h, J.palette(some)); let tooBig = false;
      for (let i = 0; i < n; i++) {
        gif.add(await shot(i), !loops && i === n - 1 ? 200 : wait); onStep?.(n * 0.1 + (i + 1) * 0.9, n, c); if (i % 2) await J.breathe();
        const share = (i + 1) / n; if (attempt < 9 && (share > 0.25 && gif.size / share > limit * 1.25 || gif.size > limit * 0.99)) { tooBig = gif.size / share / limit; break; }
      }
      if (!tooBig) return { gif: gif.end(), width: w, height: h, frames: n, wait: wait / 100, seconds: length };
      // too heavy to send: a little smaller, and a little fewer pictures
      size = Math.max(120, Math.round(size * Math.max(0.5, Math.pow(tooBig, -0.38)) * 0.97)); if (tooBig > 1.6 || size === 120) wait = Math.min(size === 120 ? 40 : 12, Math.round(wait * 1.3));
    }
  }

  // where: 'slide' | 'tall' | 'post' | 'chat'  ->  { files: [{ name, type, bytes }], ... }
  J.take = async function (film, look, where, { name = 'animation', onStep, ...given } = {}) {
    let far = 0; given.onStep = (i, n, picture) => { far = Math.max(far, i / n); onStep?.(far, 1, picture); }; // a second try does not send the bar back
    // whoever says stop during the last step means it, too
    if (where === 'chat') { const g = await chat(film, look, given); J.check(given.signal); return { ...g, by: 'own', files: [{ name: name + '.gif', type: 'image/gif', bytes: g.gif }] }; }
    if (where === 'slide') { const s = await slide(film, look, name, given); J.check(given.signal); return { ...s, files: [{ name: name + '.pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', bytes: s.pptx }, { name: name + '.mp4', type: 'video/mp4', bytes: s.mp4 }] }; }
    const v = await video(film, look, where, given); J.check(given.signal); return { ...v, files: [{ name: name + (where === 'tall' ? '-9x16' : '') + '.mp4', type: 'video/mp4', bytes: v.mp4 }] };
  };
})(globalThis.Loopjar ||= {});
