// Puts H.264 pictures into an .mp4 file. Written from the ISO base media file format; no library.
(function (J) {
  'use strict';
  const bytes = parts => { let n = 0; for (const p of parts) n += p.length; const out = new Uint8Array(n); n = 0; for (const p of parts) { out.set(p, n); n += p.length; } return out; };
  J.join = bytes;
  const u8 = (...v) => Uint8Array.from(v), u16 = (...v) => u8(...v.flatMap(x => [x >> 8 & 255, x & 255])), u32 = (...v) => u8(...v.flatMap(x => [x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255]));
  const many = v => { const out = new Uint8Array(v.length * 4), d = new DataView(out.buffer); v.forEach((x, i) => d.setUint32(i * 4, x)); return out; };
  const text = s => Uint8Array.from(s, c => c.charCodeAt(0));
  const box = (type, ...parts) => { const body = bytes(parts); return bytes([u32(body.length + 8), text(type), body]); };
  const full = (type, version, flags, ...parts) => box(type, u8(version, flags >> 16 & 255, flags >> 8 & 255, flags & 255), ...parts);
  const runs = values => { const out = []; for (const v of values) { const l = out[out.length - 1]; if (l && l[1] === v) l[0]++; else out.push([1, v]); } return out; };
  const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);

  // samples: [{ data, key, pts (in frames) }] in decoding order; avcC: the decoder description; rounds: how often the film is repeated in the file
  J.mp4 = function ({ samples, avcC, width, height, fps, rounds = 1, color = [1, 13, 1, 0] }) {
    const scale = fps * 1000, step = 1000, n = samples.length, all = []; for (let r = 0; r < rounds; r++) for (let i = 0; i < n; i++) all.push({ ...samples[i], pts: samples[i].pts + r * n });
    const late = all.reduce((m, s, i) => Math.max(m, i - s.pts), 0), length = all.length * step, seconds = Math.round(all.length / fps * 1000);
    const offsets = all.map((s, i) => s.pts - i + late), keys = all.flatMap((s, i) => s.key ? [i + 1] : []);
    const table = at => box('stbl',
      full('stsd', 0, 0, u32(1), box('avc1', u8(0, 0, 0, 0, 0, 0), u16(1, 0, 0), u32(0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1), new Uint8Array(32), u16(24, 0xffff),
        box('avcC', avcC), box('colr', text('nclx'), u16(color[0], color[1], color[2]), u8(color[3])), box('pasp', u32(1, 1)))),
      full('stts', 0, 0, u32(1, all.length, step)),
      ...(offsets.some(o => o) ? [full('ctts', 0, 0, u32(runs(offsets).length), many(runs(offsets).flatMap(([c, o]) => [c, o * step])))] : []),
      full('stss', 0, 0, u32(keys.length), many(keys)),
      full('stsc', 0, 0, u32(1, 1, all.length, 1)),
      full('stsz', 0, 0, u32(0, all.length), many(all.map(s => s.data.length))),
      full('stco', 0, 0, u32(1, at)));
    const moov = at => box('moov',
      full('mvhd', 0, 0, u32(0, 0, 1000, seconds, 0x10000), u16(0x100, 0), u32(0, 0), MATRIX, new Uint8Array(24), u32(2)),
      box('trak', full('tkhd', 0, 3, u32(0, 0, 1, 0, seconds, 0, 0), u16(0, 0, 0, 0), MATRIX, u32(width * 65536, height * 65536)),
        box('edts', full('elst', 0, 0, u32(1, seconds, late * step, 0x10000))),
        box('mdia', full('mdhd', 0, 0, u32(0, 0, scale, length), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), text('vide'), u32(0, 0, 0), text('VideoHandler\0')),
          box('minf', full('vmhd', 0, 1, u16(0, 0, 0, 0)), box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), table(at)))));
    const ftyp = box('ftyp', text('isom'), u32(512), text('isomiso2avc1mp41')), size = all.reduce((m, s) => m + s.data.length, 0);
    const head = moov(0).length + ftyp.length + 8;
    return bytes([ftyp, moov(head), u32(size + 8), text('mdat'), ...all.map(s => s.data)]);
  };
})(globalThis.Loopjar ||= {});
