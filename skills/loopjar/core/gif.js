// Pictures one after another -> an animated GIF, small enough to send. Written from the GIF89a description; no library.
(function (J) {
  'use strict';

  // The 255 colours that suit these pictures best. counts: how often each of 32×64×32 rough colours is there, with sums for the exact mean
  const BINS = 65536, bin = (r, g, b) => (r >> 3) << 11 | (g >> 2) << 5 | b >> 3;
  J.palette = function (pictures, most = 255) {
    const n = new Float64Array(BINS), s = [new Float64Array(BINS), new Float64Array(BINS), new Float64Array(BINS)];
    for (const d of pictures) for (let i = 0; i < d.length; i += 4) { const k = bin(d[i], d[i + 1], d[i + 2]); n[k]++; s[0][k] += d[i]; s[1][k] += d[i + 1]; s[2][k] += d[i + 2]; }
    const total = n.reduce((m, x) => m + x, 0), mean = k => [s[0][k] / n[k], s[1][k] / n[k], s[2][k] / n[k]], used = []; for (let k = 0; k < BINS; k++) if (n[k]) used.push(k);
    // Large flat areas get exactly their own colour, whatever else is in the picture.
    const own = used.filter(k => n[k] > total * 0.004).sort((p, q) => n[q] - n[p]).slice(0, 96), taken = new Set(own);
    const all = used.filter(k => !taken.has(k)).map(k => [...mean(k), Math.sqrt(n[k])]); // the root: small things keep their colour too
    most -= own.length;
    const measure = list => { let w = 0; const m = [0, 0, 0], q = [0, 0, 0]; for (const c of list) { w += c[3]; for (let a = 0; a < 3; a++) { m[a] += c[a] * c[3]; q[a] += c[a] * c[a] * c[3]; } } const v = m.map((x, a) => (q[a] - x * x / w) * [0.6, 1, 0.45][a]); const axis = v.indexOf(Math.max(...v)); return { list, mean: m.map(x => x / w), axis, spread: list.length > 1 ? v[axis] : 0 }; };
    const boxes = all.length ? [measure(all)] : [];
    while (boxes.length < most) {
      let k = 0; for (let i = 1; i < boxes.length; i++) if (boxes[i].spread > boxes[k].spread) k = i;
      const b = boxes[k]; if (!b || b.spread < 1e-3) break;
      const low = b.list.filter(c => c[b.axis] <= b.mean[b.axis]), high = b.list.filter(c => c[b.axis] > b.mean[b.axis]); if (!low.length || !high.length) { b.spread = 0; continue; }
      boxes.splice(k, 1, measure(low), measure(high));
    }
    const colors = [...own.map(mean), ...boxes.map(b => b.mean)].map(c => c.map(x => Math.round(x)));
    return { colors, middle: k => n[k] ? mean(k) : [(k >> 11) * 8.226, (k >> 5 & 63) * 4.048, (k & 31) * 8.226] };
  };

  // an 8×8 pattern that stays where it is, so that gradients do not flicker
  const BAYER = Float32Array.from({ length: 64 }, (_, i) => { let x = i & 7, y = i >> 3, v = 0; for (let b = 0; b < 3; b++) v = v << 2 | ((x >> b ^ y >> b) & 1) << 1 | y >> b & 1; return (v + 0.5) / 64 - 0.5; });

  J.Gif = class {
    constructor(width, height, { colors, middle }) {
      this.middle = middle; this.w = width; this.h = height; this.colors = colors; this.shown = null; this.parts = []; this.size = 0;
      this.near = new Int16Array(BINS).fill(-1); this.miss = new Float32Array(BINS);
      let bits = 1; while (1 << bits < colors.length + 1) bits++; this.bits = Math.max(2, bits); this.clear = colors.length; // the see-through colour
      const table = new Uint8Array(3 << this.bits); colors.forEach((c, i) => table.set(c, i * 3));
      this.put(Uint8Array.from([71, 73, 70, 56, 57, 97, width & 255, width >> 8, height & 255, height >> 8, 0xf0 | this.bits - 1, 0, 0]), table, Uint8Array.from([33, 255, 11, ...[...'NETSCAPE2.0'].map(c => c.charCodeAt(0)), 3, 1, 0, 0, 0]));
    }
    put(...p) { for (const x of p) { this.parts.push(x); this.size += x.length; } }
    find(k) {
      if (this.near[k] >= 0) return this.near[k];
      const [r, g, b] = this.middle(k); let best = 1e9, at = 0;
      for (let i = 0; i < this.colors.length; i++) { const c = this.colors[i], x = c[0] - r, y = c[1] - g, z = c[2] - b, d = x * x * 0.6 + y * y + z * z * 0.45; if (d < best) { best = d; at = i; } }
      this.miss[k] = Math.sqrt(best); return this.near[k] = at;
    }
    // d: RGBA of the whole picture; hundredths: how long it stays
    add(d, hundredths) {
      const { w, h, shown, clear, colors } = this, out = new Uint8Array(w * h), now = shown || new Int16Array(w * h).fill(-1);
      let x0 = w, x1 = -1, y0 = h, y1 = -1;
      const lim = v => v < 0 ? 0 : v > 255 ? 255 : v;
      for (let y = 0, p = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, p++, i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2], was = now[p];
        // what is there already is close enough: leave it alone, that is what makes the file small
        if (was >= 0) { const c = colors[was]; if (Math.abs(c[0] - r) < 4 && Math.abs(c[1] - g) < 3 && Math.abs(c[2] - b) < 5) { out[p] = clear; continue; } }
        let k = bin(r, g, b), c = this.find(k);
        if (this.miss[k] > 1.5) { const m = BAYER[(y & 7) << 3 | x & 7] * Math.min(28, 3 + this.miss[k] * 2.4); k = bin(lim(r + m), lim(g + m), lim(b + m)); c = this.find(k); }
        if (c === was) { out[p] = clear; continue; }
        out[p] = c; now[p] = c; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      this.shown = now;
      if (x1 < 0) { if (this.control && this.stays + hundredths < 65000) { this.stays += hundredths; this.control[4] = this.stays & 255; this.control[5] = this.stays >> 8; return; } x0 = y0 = x1 = y1 = 0; }
      const cw = x1 - x0 + 1, ch = y1 - y0 + 1, cut = new Uint8Array(cw * ch); for (let y = 0; y < ch; y++) cut.set(out.subarray((y + y0) * w + x0, (y + y0) * w + x0 + cw), y * cw);
      this.control = Uint8Array.from([33, 249, 4, 1 << 2 | 1, hundredths & 255, hundredths >> 8, clear, 0]); this.stays = hundredths;
      this.put(this.control, Uint8Array.from([44, x0 & 255, x0 >> 8, y0 & 255, y0 >> 8, cw & 255, cw >> 8, ch & 255, ch >> 8, 0]), J.lzw(cut, this.bits));
    }
    end() { this.put(Uint8Array.from([59])); return J.join(this.parts); }
  };

  J.lzw = function (pixels, bits) {
    const CLEAR = 1 << bits, STOP = CLEAR + 1; let out = new Uint8Array(4096), n = 0, acc = 0, have = 0, width = bits + 1, next = STOP + 1;
    const SIZE = 1 << 14, keys = new Int32Array(SIZE).fill(-1), codes = new Int16Array(SIZE);
    const byte = b => { if (n === out.length) { const more = new Uint8Array(n * 2); more.set(out); out = more; } out[n++] = b; };
    const emit = c => { acc |= c << have; have += width; while (have >= 8) { byte(acc & 255); acc >>>= 8; have -= 8; } };
    emit(CLEAR); let cur = pixels[0];
    for (let i = 1; i < pixels.length; i++) {
      const p = pixels[i], key = cur << 8 | p; let slot = (key * 40503 >>> 4) & SIZE - 1;
      while (keys[slot] !== -1 && keys[slot] !== key) slot = slot + 1 & SIZE - 1;
      if (keys[slot] === key) { cur = codes[slot]; continue; }
      emit(cur);
      if (next < 4096) { keys[slot] = key; codes[slot] = next; if (next === 1 << width && width < 12) width++; next++; }
      else { emit(CLEAR); keys.fill(-1); width = bits + 1; next = STOP + 1; }
      cur = p;
    }
    emit(cur); if (next === 1 << width && width < 12) width++; emit(STOP); if (have) byte(acc & 255);
    const blocks = Math.ceil(n / 255), packed = new Uint8Array(1 + n + blocks + 1); packed[0] = bits; let at = 1;
    for (let i = 0; i < n; i += 255) { const len = Math.min(255, n - i); packed[at++] = len; packed.set(out.subarray(i, i + len), at); at += len; }
    return packed;
  };
})(globalThis.Loopjar ||= {});
