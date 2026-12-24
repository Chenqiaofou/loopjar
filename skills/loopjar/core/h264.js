// A small H.264 encoder (baseline, CAVLC), for browsers that have none of their own.
// Written from the standard, ITU-T H.264. Drawings stand still in most places, so it is good at exactly that:
// what did not change costs nothing, what moved as a whole is moved, the rest is sent again.
(function (J) {
  'use strict';

  // ---- bits
  class Bits {
    constructor() { this.a = new Uint8Array(1 << 16); this.n = 0; this.acc = 0; this.have = 0; }
    u(bits, v) { while (bits > 16) { bits -= 16; this.u(16, v >>> bits); v &= (1 << bits) - 1; } this.acc = this.acc << bits | v; this.have += bits; while (this.have >= 8) { this.have -= 8; if (this.n === this.a.length) { const b = new Uint8Array(this.n * 2); b.set(this.a); this.a = b; } this.a[this.n++] = this.acc >>> this.have; this.acc &= (1 << this.have) - 1; } }
    ue(v) { v++; const len = 32 - Math.clz32(v); if (len > 1) this.u(len - 1, 0); this.u(len, v); }
    se(v) { this.ue(v > 0 ? 2 * v - 1 : -2 * v); }
    // ends the unit and hides byte patterns that look like a start code
    nal(head) { this.u(1, 1); if (this.have) this.u(8 - this.have, 0); const out = new Uint8Array(this.n * 1.5 + 8 | 0); out[0] = head; let k = 1, zeros = 0; for (let i = 0; i < this.n; i++) { const b = this.a[i]; if (zeros === 2 && b < 4) { out[k++] = 3; zeros = 0; } out[k++] = b; zeros = b ? 0 : zeros + 1; } return out.slice(0, k); }
  }

  // ---- tables of the standard: 9-5 (coeff_token), 9-7 and 9-8 (total_zeros), 9-9, 9-10 (run_before). [length, bits]
  const L0 = [1, 0, 0, 0, 6, 2, 0, 0, 8, 6, 3, 0, 9, 8, 7, 5, 10, 9, 8, 6, 11, 10, 9, 7, 13, 11, 10, 8, 13, 13, 11, 9, 13, 13, 13, 10, 14, 14, 13, 11, 14, 14, 14, 13, 15, 15, 14, 14, 15, 15, 15, 14, 16, 15, 15, 15, 16, 16, 16, 15, 16, 16, 16, 16, 16, 16, 16, 16];
  const B0 = [1, 0, 0, 0, 5, 1, 0, 0, 7, 4, 1, 0, 7, 6, 5, 3, 7, 6, 5, 3, 7, 6, 5, 4, 15, 6, 5, 4, 11, 14, 5, 4, 8, 10, 13, 4, 15, 14, 9, 4, 11, 10, 13, 12, 15, 14, 9, 12, 11, 10, 13, 8, 15, 1, 9, 12, 11, 14, 13, 8, 7, 10, 9, 12, 4, 6, 5, 8];
  const L1 = [2, 0, 0, 0, 6, 2, 0, 0, 6, 5, 3, 0, 7, 6, 6, 4, 8, 6, 6, 4, 8, 7, 7, 5, 9, 8, 8, 6, 11, 9, 9, 6, 11, 11, 11, 7, 12, 11, 11, 9, 12, 12, 12, 11, 12, 12, 12, 11, 13, 13, 13, 12, 13, 13, 13, 13, 13, 14, 13, 13, 14, 14, 14, 13, 14, 14, 14, 14];
  const B1 = [3, 0, 0, 0, 11, 2, 0, 0, 7, 7, 3, 0, 7, 10, 9, 5, 7, 6, 5, 4, 4, 6, 5, 6, 7, 6, 5, 8, 15, 6, 5, 4, 11, 14, 13, 4, 15, 10, 9, 4, 11, 14, 13, 12, 8, 10, 9, 8, 15, 14, 13, 12, 11, 10, 9, 12, 7, 11, 6, 8, 9, 8, 10, 1, 7, 6, 5, 4];
  const L2 = [4, 0, 0, 0, 6, 4, 0, 0, 6, 5, 4, 0, 6, 5, 5, 4, 7, 5, 5, 4, 7, 5, 5, 4, 7, 6, 6, 4, 7, 6, 6, 4, 8, 7, 7, 5, 8, 8, 7, 6, 9, 8, 8, 7, 9, 9, 8, 8, 9, 9, 9, 8, 10, 9, 9, 9, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10];
  const B2 = [15, 0, 0, 0, 15, 14, 0, 0, 11, 15, 13, 0, 8, 12, 14, 12, 15, 10, 11, 11, 11, 8, 9, 10, 9, 14, 13, 9, 8, 10, 9, 8, 15, 14, 13, 13, 11, 14, 10, 12, 15, 10, 13, 12, 11, 14, 9, 12, 8, 10, 13, 8, 13, 7, 9, 12, 9, 12, 11, 10, 5, 8, 7, 6, 1, 4, 3, 2];
  const L3 = Array(68).fill(6), B3 = Array.from({ length: 68 }, (_, i) => i < 4 ? 3 : i - 4);
  const TOKEN = [[L0, B0], [L1, B1], [L2, B2], [L3, B3], [[2, 0, 0, 0, 6, 1, 0, 0, 6, 6, 3, 0, 6, 7, 7, 6, 6, 8, 8, 7], [1, 0, 0, 0, 7, 1, 0, 0, 4, 6, 1, 0, 3, 3, 2, 5, 2, 3, 2, 0]]];
  const ZL = [[1, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9], [3, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 6, 6, 6, 6], [4, 3, 3, 3, 4, 4, 3, 3, 4, 5, 5, 6, 5, 6], [5, 3, 4, 4, 3, 3, 3, 4, 3, 4, 5, 5, 5], [4, 4, 4, 3, 3, 3, 3, 3, 4, 5, 4, 5], [6, 5, 3, 3, 3, 3, 3, 3, 4, 3, 6], [6, 5, 3, 3, 3, 2, 3, 4, 3, 6], [6, 4, 5, 3, 2, 2, 3, 3, 6], [6, 6, 4, 2, 2, 3, 2, 5], [5, 5, 3, 2, 2, 2, 4], [4, 4, 3, 3, 1, 3], [4, 4, 2, 1, 3], [3, 3, 1, 2], [2, 2, 1], [1, 1]];
  const ZB = [[1, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 1], [7, 6, 5, 4, 3, 5, 4, 3, 2, 3, 2, 3, 2, 1, 0], [5, 7, 6, 5, 4, 3, 4, 3, 2, 3, 2, 1, 1, 0], [3, 7, 5, 4, 6, 5, 4, 3, 3, 2, 2, 1, 0], [5, 4, 3, 7, 6, 5, 4, 3, 2, 1, 1, 0], [1, 1, 7, 6, 5, 4, 3, 2, 1, 1, 0], [1, 1, 5, 4, 3, 3, 2, 1, 1, 0], [1, 1, 1, 3, 3, 2, 2, 1, 0], [1, 0, 1, 3, 2, 1, 1, 1], [1, 0, 1, 3, 2, 1, 1], [0, 1, 1, 2, 1, 3], [0, 1, 1, 1, 1], [0, 1, 1, 1], [0, 1, 1], [0, 1]];
  const CZL = [[1, 2, 3, 3], [1, 2, 2], [1, 1]], CZB = [[1, 1, 1, 0], [1, 1, 0], [1, 0]];
  const RL = [[1, 1], [1, 2, 2], [2, 2, 2, 2], [2, 2, 2, 3, 3], [2, 2, 3, 3, 3, 3], [2, 3, 3, 3, 3, 3, 3], [3, 3, 3, 3, 3, 3, 3, 4, 5, 6, 7, 8, 9, 10, 11]];
  const RB = [[1, 0], [1, 1, 0], [3, 2, 1, 0], [3, 2, 1, 1, 0], [3, 2, 3, 2, 1, 0], [3, 0, 1, 3, 2, 5, 4], [7, 6, 5, 4, 3, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1]];
  J.h264Tables = { TOKEN, ZL, ZB, CZL, CZB, RL, RB };
  const CBP = [0, 16, 1, 2, 4, 8, 32, 3, 5, 10, 12, 15, 47, 7, 11, 13, 14, 6, 9, 31, 35, 37, 42, 44, 33, 34, 36, 40, 39, 43, 45, 46, 17, 18, 20, 24, 19, 21, 26, 28, 23, 27, 29, 30, 22, 25, 38, 41], CODE = []; CBP.forEach((c, i) => CODE[c] = i);
  const ZIG = [0, 1, 4, 8, 5, 2, 3, 6, 9, 12, 13, 10, 7, 11, 14, 15], BX = [0, 1, 0, 1, 2, 3, 2, 3, 0, 1, 0, 1, 2, 3, 2, 3], BY = [0, 0, 1, 1, 0, 0, 1, 1, 2, 2, 3, 3, 2, 2, 3, 3];
  const MF = [[13107, 5243, 8066], [11916, 4660, 7490], [10082, 4194, 6554], [9362, 3647, 5825], [8192, 3355, 5243], [7282, 2893, 4559]], VV = [[10, 16, 13], [11, 18, 14], [13, 20, 16], [14, 23, 18], [16, 25, 20], [18, 29, 23]];
  const KIND = Uint8Array.from({ length: 16 }, (_, i) => { const x = i & 1, y = i >> 2 & 1; return x && y ? 1 : x || y ? 2 : 0; });
  const CQP = [29, 30, 31, 32, 32, 33, 34, 34, 35, 35, 36, 36, 37, 37, 37, 38, 38, 38, 39, 39, 39, 39], chromaQp = q => q < 30 ? q : CQP[q - 30];

  // One block of numbers, in zigzag order. returns how many are not zero.
  const lev = new Int32Array(16), run = new Int32Array(16);
  function block(b, c, from, count, nC) {
    let n = 0, zeros = 0, gap = 0; // collect from the highest one down
    for (let i = from + count - 1; i >= from; i--) { if (c[i]) { if (n) run[n - 1] = gap; lev[n++] = c[i]; gap = 0; } else if (n) gap++; }
    if (n) { run[n - 1] = gap; for (let i = 0; i < n; i++) zeros += run[i]; }
    let ones = 0; while (ones < n && ones < 3 && (lev[ones] === 1 || lev[ones] === -1)) ones++;
    const t = TOKEN[nC < 0 ? 4 : nC < 2 ? 0 : nC < 4 ? 1 : nC < 8 ? 2 : 3], at = n * 4 + ones; b.u(t[0][at], t[1][at]);
    if (!n) return 0;
    for (let i = 0; i < ones; i++) b.u(1, lev[i] < 0 ? 1 : 0);
    let s = n > 10 && ones < 3 ? 1 : 0;
    for (let i = ones; i < n; i++) {
      const v = lev[i]; let code = v > 0 ? 2 * v - 2 : -2 * v - 1; if (i === ones && ones < 3) code -= 2;
      if (!s) { if (code < 14) b.u(code + 1, 1); else if (code < 30) { b.u(15, 1); b.u(4, code - 14); } else { b.u(16, 1); b.u(12, Math.min(4095, code - 30)); } }
      else if (code < 15 << s) { b.u((code >> s) + 1, 1); b.u(s, code & (1 << s) - 1); }
      else { b.u(16, 1); b.u(12, Math.min(4095, code - (15 << s))); }
      if (!s) s = 1; if ((v < 0 ? -v : v) > 3 << s - 1 && s < 6) s++;
    }
    if (n < count) { if (nC < 0) b.u(CZL[n - 1][zeros], CZB[n - 1][zeros]); else b.u(ZL[n - 1][zeros], ZB[n - 1][zeros]); }
    for (let i = 0; i < n - 1 && zeros > 0; i++) { const r = Math.min(zeros, 7) - 1; b.u(RL[r][run[i]], RB[r][run[i]]); zeros -= run[i]; }
    return n;
  }

  function forward(d, o) { // 4×4, in place
    for (let i = o; i < o + 16; i += 4) { const a = d[i] + d[i + 3], b = d[i + 1] + d[i + 2], c = d[i + 1] - d[i + 2], e = d[i] - d[i + 3]; d[i] = a + b; d[i + 1] = 2 * e + c; d[i + 2] = a - b; d[i + 3] = e - 2 * c; }
    for (let i = o; i < o + 4; i++) { const a = d[i] + d[i + 12], b = d[i + 4] + d[i + 8], c = d[i + 4] - d[i + 8], e = d[i] - d[i + 12]; d[i] = a + b; d[i + 4] = 2 * e + c; d[i + 8] = a - b; d[i + 12] = e - 2 * c; }
  }
  function backward(d, o) {
    for (let i = o; i < o + 16; i += 4) { const a = d[i] + d[i + 2], b = d[i] - d[i + 2], c = (d[i + 1] >> 1) - d[i + 3], e = d[i + 1] + (d[i + 3] >> 1); d[i] = a + e; d[i + 1] = b + c; d[i + 2] = b - c; d[i + 3] = a - e; }
    for (let i = o; i < o + 4; i++) { const a = d[i] + d[i + 8], b = d[i] - d[i + 8], c = (d[i + 4] >> 1) - d[i + 12], e = d[i + 4] + (d[i + 12] >> 1); d[i] = a + e + 32 >> 6; d[i + 4] = b + c + 32 >> 6; d[i + 8] = b - c + 32 >> 6; d[i + 12] = a - e + 32 >> 6; }
  }
  function hadamard(d) {
    for (let i = 0; i < 16; i += 4) { const a = d[i] + d[i + 3], b = d[i + 1] + d[i + 2], c = d[i + 1] - d[i + 2], e = d[i] - d[i + 3]; d[i] = a + b; d[i + 1] = e + c; d[i + 2] = a - b; d[i + 3] = e - c; }
    for (let i = 0; i < 4; i++) { const a = d[i] + d[i + 12], b = d[i + 4] + d[i + 8], c = d[i + 4] - d[i + 8], e = d[i] - d[i + 12]; d[i] = a + b; d[i + 4] = e + c; d[i + 8] = a - b; d[i + 12] = e - c; }
  }

  J.H264 = class {
    constructor(width, height, fps, qp = 21) {
      this.width = width; this.height = height; this.mw = width + 15 >> 4; this.mh = height + 15 >> 4; const n = this.mw * this.mh; this.sy = this.mw * 16; this.sc = this.mw * 8;
      const planes = () => [new Uint8Array(n * 256), new Uint8Array(n * 64), new Uint8Array(n * 64)]; this.src = planes(); this.now = planes(); this.old = planes(); this.was = planes();
      this.nY = new Uint8Array(n * 16); this.nC = [new Uint8Array(n * 4), new Uint8Array(n * 4)]; this.mx = new Int16Array(n); this.my = new Int16Array(n); this.ref = new Int8Array(n);
      this.fps = fps; this.base = qp; this.qp = qp; this.level = J.level(width, height, fps); this.frame = 0; this.id = 0; this.hot = [];
      const s = new Bits(); s.u(8, 66); s.u(8, 0xc0); s.u(8, this.level); s.ue(0); s.ue(4); s.ue(2); s.ue(1); s.u(1, 0); s.ue(this.mw - 1); s.ue(this.mh - 1); s.u(1, 1); s.u(1, 1);
      const cx = this.mw * 16 - width >> 1, cy = this.mh * 16 - height >> 1; s.u(1, cx || cy ? 1 : 0); if (cx || cy) { s.ue(0); s.ue(cx); s.ue(0); s.ue(cy); }
      s.u(1, 1); s.u(1, 0); s.u(1, 0); s.u(1, 1); s.u(3, 5); s.u(1, 0); s.u(1, 1); s.u(8, 1); s.u(8, 1); s.u(8, 1); s.u(1, 0); s.u(1, 1); s.u(16, 0); s.u(16, 1); s.u(16, 0); s.u(16, fps * 2); s.u(1, 1); s.u(1, 0); s.u(1, 0); s.u(1, 0);
      s.u(1, 1); s.u(1, 1); s.ue(0); s.ue(0); s.ue(12); s.ue(12); s.ue(0); s.ue(1);
      const p = new Bits(); p.ue(0); p.ue(0); p.u(1, 0); p.u(1, 0); p.ue(0); p.ue(0); p.ue(0); p.u(1, 0); p.u(2, 0); p.se(0); p.se(0); p.se(0); p.u(1, 1); p.u(1, 0); p.u(1, 0);
      const sps = s.nal(0x67), pps = p.nal(0x68); this.avcC = J.join([Uint8Array.from([1, 66, 0xc0, this.level, 0xff, 0xe1, sps.length >> 8, sps.length & 255]), sps, Uint8Array.from([1, pps.length >> 8, pps.length & 255]), pps]);
      this.res = new Int32Array(256); this.cres = [new Int32Array(64), new Int32Array(64)]; this.lv = new Int32Array(256); this.clv = [new Int32Array(64), new Int32Array(64)]; this.dc = new Int32Array(16); this.dz = new Int32Array(16); this.cdc = [new Int32Array(4), new Int32Array(4)]; this.cz = [new Int32Array(4), new Int32Array(4)];
      this.pY = new Uint8Array(256); this.pC = [new Uint8Array(64), new Uint8Array(64)]; this.unseen = true; this.seen = new Int32Array(256);
    }

    // RGBA (the size given above) -> the three planes, BT.709, video range
    read(d) {
      const { width: w, height: h, sy, sc, mw, mh } = this, [Y, U, V] = this.src, W = mw * 16, H = mh * 16;
      for (let y = 0; y < h; y++) { let i = y * w * 4, o = y * sy; for (let x = 0; x < w; x++, i += 4) Y[o++] = 1048576 + 32768 + 11966 * d[i] + 40254 * d[i + 1] + 4064 * d[i + 2] >> 16; for (let x = w; x < W; x++, o++) Y[o] = Y[o - 1]; }
      for (let y = h; y < H; y++) Y.copyWithin(y * sy, (y - 1) * sy, y * sy);
      for (let y = 0; y < H / 2; y++) { const y0 = Math.min(h - 1, y * 2) * w, y1 = Math.min(h - 1, y * 2 + 1) * w; let o = y * sc; for (let x = 0; x < W / 2; x++, o++) { const x0 = Math.min(w - 1, x * 2), x1 = Math.min(w - 1, x * 2 + 1), a = (y0 + x0) * 4, b = (y0 + x1) * 4, c = (y1 + x0) * 4, e = (y1 + x1) * 4, r = d[a] + d[b] + d[c] + d[e], g = d[a + 1] + d[b + 1] + d[c + 1] + d[e + 1], l = d[a + 2] + d[b + 2] + d[c + 2] + d[e + 2];
        U[o] = 33554432 + 131072 - 6596 * r - 22189 * g + 28784 * l >> 18; V[o] = 33554432 + 131072 + 28784 * r - 26145 * g - 2639 * l >> 18; } }
    }

    near(a, w, x, y, any) { // how full the blocks to the left and above are
      const l = x > 0 ? a[y * w + x - 1] : -1, t = y > 0 ? a[(y - 1) * w + x] : -1; return l >= 0 && t >= 0 ? l + t + 1 >> 1 : l >= 0 ? l : t >= 0 ? t : 0;
    }

    // Quantises one 4×4 block (start: 1 leaves the first number alone), keeps the levels in zigzag order, rebuilds what a player will see
    squeeze(r, o, l, start, qp, intra) {
      const m = MF[qp % 6], v = VV[qp % 6], q = 15 + (qp / 6 | 0), f = (1 << q) / (intra ? 3 : 6) | 0, up = qp / 6 | 0; let any = 0;
      for (let k = start; k < 16; k++) { const i = ZIG[k], x = r[o + i], z = (x < 0 ? -x : x) * m[KIND[i]] + f >> q; const s = x < 0 ? -z : z; l[o + k] = s; r[o + i] = s * v[KIND[i]] << up; if (z) any = 1; }
      return any;
    }

    // picks a guess for the macroblock from its neighbours in the same picture: straight down, across, or the average
    intra(x, y, o) {
      const p = this.now[0], s = this.src[0], g = this.pY, w = this.sy, up = y > 0, left = x > 0; let sum = 0;
      if (up) for (let i = 0; i < 16; i++) sum += p[o - w + i]; if (left) for (let i = 0; i < 16; i++) sum += p[o + i * w - 1];
      const flat = up && left ? sum + 16 >> 5 : up || left ? sum + 8 >> 4 : 128; let a = 0, b = up ? 24 : 1e9, c = left ? 24 : 1e9;
      for (let j = 0, k = o; j < 16; j++, k += w) { const l = left ? p[k - 1] : 0; for (let i = 0; i < 16; i++) { const v = s[k + i]; let e = v - flat; a += e < 0 ? -e : e; if (up) { e = v - p[o - w + i]; b += e < 0 ? -e : e; } if (left) { e = v - l; c += e < 0 ? -e : e; } } }
      const mode = a <= b && a <= c ? 2 : b <= c ? 0 : 1;
      for (let j = 0, k = 0; j < 16; j++) for (let i = 0; i < 16; i++, k++) g[k] = mode === 2 ? flat : mode ? p[o + j * w - 1] : p[o - w + i];
      return [mode, Math.min(a, b, c)];
    }

    // -> { data, key }: one picture, ready for the file
    encode(rgba, key) {
      const { mw, mh, sy, sc } = this, b = new Bits(), n = mw * mh; this.read(rgba); if (this.unseen) { key = true; this.unseen = false; }
      [this.now, this.old] = [this.old, this.now]; if (key) { this.frame = 0; this.id ^= 1; }
      b.ue(0); b.ue(key ? 7 : 5); b.ue(0); b.u(8, this.frame & 255); if (key) b.ue(this.id); else { b.u(1, 0); b.u(1, 0); } if (key) b.u(2, 0); else b.u(1, 0); b.se(this.qp - 26); b.ue(1);
      this.b = b; this.skipped = 0; const heat = new Map();
      for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) this.macro(x, y, key, heat);
      if (!key && this.skipped) b.ue(this.skipped);
      this.hot = [...heat].sort((p, q) => q[1] - p[1]).slice(0, 3).map(([k]) => [(k >> 12) - 2048, (k & 4095) - 2048]);
      const unit = b.nal(key ? 0x65 : 0x41); this.frame++; [this.src, this.was] = [this.was, this.src];
      return { data: J.join([Uint8Array.from([unit.length >>> 24, unit.length >>> 16 & 255, unit.length >>> 8 & 255, unit.length & 255]), unit]), key };
    }

    sad(o, r, least) { const s = this.src[0], p = this.old[0], w = this.sy; let c = 0; for (let j = 0; j < 16; j++, o += w, r += w) { for (let i = 0; i < 16; i++) { const e = s[o + i] - p[r + i]; c += e < 0 ? -e : e; } if (c >= least) return c; } return c; }

    macro(x, y, key, heat) {
      const { mw, mh, sy, sc, qp, b, now, old, src, was, pY, pC } = this, at = y * mw + x, oy = y * 16 * sy + x * 16, oc = y * 8 * sc + x * 8, cqp = chromaQp(qp);
      let mvx = 0, mvy = 0, px = 0, py = 0, sx = 0, sy2 = 0, inter = !key;
      if (!key) {
        // the guess of the standard for how this block moved (8.4.1.3), and for skipped ones (8.4.1.1)
        const L = x > 0 ? at - 1 : -1, T = y > 0 ? at - mw : -1, C = y > 0 && x < mw - 1 ? at - mw + 1 : y > 0 && x > 0 ? at - mw - 1 : -1;
        const ok = k => k >= 0 && this.ref[k] === 0, X = k => ok(k) ? this.mx[k] : 0, Y = k => ok(k) ? this.my[k] : 0, mid = (p, q, r) => Math.max(Math.min(p, q), Math.min(Math.max(p, q), r)), count = ok(L) + ok(T) + ok(C);
        if (T < 0 && C < 0 && L >= 0) { px = X(L); py = Y(L); } else if (count === 1) { const k = ok(L) ? L : ok(T) ? T : C; px = X(k); py = Y(k); } else { px = mid(X(L), X(T), X(C)); py = mid(Y(L), Y(T), Y(C)); }
        if (L < 0 || T < 0 || (ok(L) && !this.mx[L] && !this.my[L]) || (ok(T) && !this.mx[T] && !this.my[T])) { sx = 0; sy2 = 0; } else { sx = px; sy2 = py; }
        const inside = (u, v) => x * 16 + u >= 0 && y * 16 + v >= 0 && x * 16 + u + 16 <= mw * 16 && y * 16 + v + 16 <= mh * 16;
        // unchanged since the last picture, and shown well already: nothing to say
        let same = !sx && !sy2; if (same) { const S = src[0], W = was[0]; for (let j = 0, o = oy; j < 16 && same; j++, o += sy) for (let i = 0; i < 16; i++) if (S[o + i] !== W[o + i]) { same = false; break; } for (let c = 1; c < 3 && same; c++) { const S = src[c], W = was[c]; for (let j = 0, o = oc; j < 8 && same; j++, o += sc) for (let i = 0; i < 8; i++) if (S[o + i] !== W[o + i]) { same = false; break; } } }
        if (same) { this.skip(at, 0, 0, oy, oc); return; }
        let best = this.sad(oy, oy, 1e9); const seen = this.seen; let ns = 1; seen[0] = 0;
        const attempt = (u, v) => { const k = u * 4096 + v; for (let i = 0; i < ns; i++) if (seen[i] === k) return false; if (!inside(u, v) || u > 500 || u < -500 || v > 100 || v < -100) return false; if (ns < 256) seen[ns++] = k; const c = this.sad(oy, oy + v * sy + u, best - 24) + 24; if (c < best) { best = c; mvx = u; mvy = v; return true; } return false; };
        if (best > 300) {
          attempt(px >> 2, py >> 2); if (L >= 0) attempt(this.mx[L] >> 2, this.my[L] >> 2); if (T >= 0) attempt(this.mx[T] >> 2, this.my[T] >> 2); for (const [u, v] of this.hot) attempt(u, v);
          for (let step = best > 1500 ? 8 : 2; step; step >>= 1) for (let go = 0; go < 6; go++) { const u = mvx, v = mvy; if (!(attempt(u + step, v) | attempt(u - step, v) | attempt(u, v + step) | attempt(u, v - step))) break; }
        }
        if (mvx || mvy) { const k = mvx + 2048 << 12 | mvy + 2048; heat.set(k, (heat.get(k) || 0) + 1); }
        if (best > 2600) { const [, c] = this.intra(x, y, oy); if (c < best * 0.7) inter = false; }
      }
      let mode = 0, cmode = 0;
      if (inter) {
        const r = oy + mvy * sy + mvx, O = old[0]; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) pY[j * 16 + i] = O[r + j * sy + i];
        const hx = mvx & 1, hy = mvy & 1, q = oc + (mvy >> 1) * sc + (mvx >> 1); for (let c = 0; c < 2; c++) { const P = old[c + 1], g = pC[c]; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const k = q + j * sc + i; g[j * 8 + i] = hx && hy ? P[k] + P[k + 1] + P[k + sc] + P[k + sc + 1] + 2 >> 2 : hx ? P[k] + P[k + 1] + 1 >> 1 : hy ? P[k] + P[k + sc] + 1 >> 1 : P[k]; } }
        mvx *= 4; mvy *= 4;
      } else {
        mvx = mvy = 0; [mode] = this.intra(x, y, oy);
        // colour: the average of each quarter's neighbours, as 8.3.4 wants it
        for (let c = 0; c < 2; c++) { const P = now[c + 1], g = pC[c]; for (let k = 0; k < 4; k++) { const bx = k & 1, by = k >> 1, o = oc + by * 4 * sc + bx * 4; let t = 0, l = 0; const up = y > 0, left = x > 0; if (up) for (let i = 0; i < 4; i++) t += P[oc - sc + bx * 4 + i]; if (left) for (let i = 0; i < 4; i++) l += P[oc + (by * 4 + i) * sc - 1]; const v = bx === by ? up && left ? t + l + 4 >> 3 : up ? t + 2 >> 2 : left ? l + 2 >> 2 : 128 : bx ? up ? t + 2 >> 2 : left ? l + 2 >> 2 : 128 : left ? l + 2 >> 2 : up ? t + 2 >> 2 : 128; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) g[(by * 4 + j) * 8 + bx * 4 + i] = v; } }
      }

      // what is left after the guess
      const { res, cres, lv, clv, dc, dz, cdc, cz } = this; let luma = 0, chroma = 0;
      for (let k = 0; k < 16; k++) { const ox = BX[k] * 4, o4 = BY[k] * 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) res[k * 16 + j * 4 + i] = src[0][oy + (o4 + j) * sy + ox + i] - pY[(o4 + j) * 16 + ox + i]; forward(res, k * 16); if (!inter) dc[BY[k] * 4 + BX[k]] = res[k * 16]; if (this.squeeze(res, k * 16, lv, inter ? 0 : 1, qp, !inter)) luma |= 1 << (k >> 2); }
      if (!inter) {
        hadamard(dc); const m = MF[qp % 6][0], q = 16 + (qp / 6 | 0), f = 2 * ((1 << q - 1) / 3 | 0), t = new Int32Array(16);
        for (let k = 0; k < 16; k++) { const i = ZIG[k], v = dc[i] >> 1, z = (v < 0 ? -v : v) * m + f; const s = Math.floor(z / (1 << q)); dz[k] = v < 0 ? -s : s; t[i] = dz[k]; }
        hadamard(t); const ls = 16 * VV[qp % 6][0], e = qp / 6 | 0; for (let k = 0; k < 16; k++) { const v = t[BY[k] * 4 + BX[k]] * ls; res[k * 16] = e >= 6 ? v << e - 6 : v + (1 << 5 - e) >> 6 - e; }
        if (luma) luma = 15;
      }
      for (let c = 0; c < 2; c++) {
        const r = cres[c], d = cdc[c], S = src[c + 1]; for (let k = 0; k < 4; k++) { const ox = (k & 1) * 4, o4 = (k >> 1) * 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) r[k * 16 + j * 4 + i] = S[oc + (o4 + j) * sc + ox + i] - pC[c][(o4 + j) * 8 + ox + i]; forward(r, k * 16); d[k] = r[k * 16]; if (this.squeeze(r, k * 16, clv[c], 1, cqp, !inter)) chroma = 2; }
        const h = [d[0] + d[1] + d[2] + d[3], d[0] - d[1] + d[2] - d[3], d[0] + d[1] - d[2] - d[3], d[0] - d[1] - d[2] + d[3]], m = MF[cqp % 6][0], q = 16 + (cqp / 6 | 0), f = 2 * ((1 << q - 1) / (inter ? 6 : 3) | 0), z = cz[c];
        for (let k = 0; k < 4; k++) { const s = Math.floor(((h[k] < 0 ? -h[k] : h[k]) * m + f) / (1 << q)); z[k] = h[k] < 0 ? -s : s; if (s && !chroma) chroma = 1; }
        const ls = 16 * VV[cqp % 6][0], e = cqp / 6 | 0, g = [z[0] + z[1] + z[2] + z[3], z[0] - z[1] + z[2] - z[3], z[0] + z[1] - z[2] - z[3], z[0] - z[1] - z[2] + z[3]]; for (let k = 0; k < 4; k++) r[k * 16] = (g[k] * ls << e) >> 5;
      }

      if (inter && !luma && !chroma && mvx === sx && mvy === sy2) { this.skip(at, mvx, mvy, oy, oc, true); return; }
      if (!key) { b.ue(this.skipped); this.skipped = 0; }
      if (inter) { b.ue(0); b.se(mvx - px); b.se(mvy - py); b.ue(CODE[luma | chroma << 4]); if (luma || chroma) b.se(0); }
      else { b.ue((key ? 1 : 6) + mode + 4 * chroma + (luma ? 12 : 0)); b.ue(cmode); b.se(0); }
      this.mx[at] = mvx; this.my[at] = mvy; this.ref[at] = inter ? 0 : -1;
      // the numbers, and the picture as a player will have it
      const w4 = mw * 4, w2 = mw * 2, Y = now[0]; if (!inter) block(b, dz, 0, 16, this.near(this.nY, w4, x * 4, y * 4));
      for (let k = 0; k < 16; k++) {
        const bx = x * 4 + BX[k], by = y * 4 + BY[k]; let c = 0; if (luma >> (k >> 2) & 1) c = inter ? block(b, lv, k * 16, 16, this.near(this.nY, w4, bx, by)) : block(b, lv, k * 16 + 1, 15, this.near(this.nY, w4, bx, by)); else for (let i = inter ? 0 : 1; i < 16; i++) res[k * 16 + i] = 0;
        this.nY[by * w4 + bx] = c; backward(res, k * 16); const o = oy + BY[k] * 4 * sy + BX[k] * 4, p = BY[k] * 64 + BX[k] * 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = pY[p + j * 16 + i] + res[k * 16 + j * 4 + i]; Y[o + j * sy + i] = v < 0 ? 0 : v > 255 ? 255 : v; }
      }
      if (chroma) for (let c = 0; c < 2; c++) block(b, cz[c], 0, 4, -1);
      for (let c = 0; c < 2; c++) for (let k = 0; k < 4; k++) {
        const bx = x * 2 + (k & 1), by = y * 2 + (k >> 1), r = cres[c], P = now[c + 1]; let v = 0; if (chroma === 2) v = block(b, clv[c], k * 16 + 1, 15, this.near(this.nC[c], w2, bx, by)); else for (let i = 1; i < 16; i++) r[k * 16 + i] = 0; if (!chroma) r[k * 16] = 0;
        this.nC[c][by * w2 + bx] = v; backward(r, k * 16); const o = oc + (k >> 1) * 4 * sc + (k & 1) * 4, p = (k >> 1) * 32 + (k & 1) * 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = pC[c][p + j * 8 + i] + r[k * 16 + j * 4 + i]; P[o + j * sc + i] = v < 0 ? 0 : v > 255 ? 255 : v; }
      }
    }

    skip(at, mvx, mvy, oy, oc, guessed) {
      const { mw, sy, sc, now, old, pY, pC } = this, x = at % mw, y = at / mw | 0; this.skipped++; this.mx[at] = mvx; this.my[at] = mvy; this.ref[at] = 0;
      for (let j = 0; j < 4; j++) this.nY.fill(0, (y * 4 + j) * mw * 4 + x * 4, (y * 4 + j) * mw * 4 + x * 4 + 4); for (let c = 0; c < 2; c++) for (let j = 0; j < 2; j++) this.nC[c].fill(0, (y * 2 + j) * mw * 2 + x * 2, (y * 2 + j) * mw * 2 + x * 2 + 2);
      for (let j = 0, o = oy; j < 16; j++, o += sy) now[0].set(guessed ? pY.subarray(j * 16, j * 16 + 16) : old[0].subarray(o, o + 16), o);
      for (let c = 0; c < 2; c++) for (let j = 0, o = oc; j < 8; j++, o += sc) now[c + 1].set(guessed ? pC[c].subarray(j * 8, j * 8 + 8) : old[c + 1].subarray(o, o + 8), o);
    }
  };

  J.encodeByHand = async function ({ width, height, frames, fps, draw, canvas, onStep, signal }) {
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true }), film = new J.H264(width, height, fps), samples = []; let spent = 0, last = performance.now();
    for (let i = 0; i < frames; i++) {
      J.check(signal); await draw(ctx, i);
      const { data, key } = film.encode(ctx.getImageData(0, 0, width, height).data, i % (fps * 5) === 0); samples.push({ data, key, pts: i }); spent += data.length;
      // about 8 megabits a second is plenty: be a little less exact when a film needs more
      const rate = spent * 8 / ((i + 1) / fps); if (i > 3) film.qp = Math.max(film.base, Math.min(34, film.qp + (rate > 9e6 ? 1 : rate < 7e6 ? -1 : 0)));
      onStep?.(i + 1, frames, canvas); if (performance.now() - last > 40) { await J.breathe(); last = performance.now(); }
    }
    return { samples, avcC: film.avcC };
  };
})(globalThis.Loopjar ||= {});
