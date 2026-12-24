// A .zip without compression: enough for a .pptx, whose video is compressed already.
(function (J) {
  'use strict';
  const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  J.crc = data => { let c = 0xffffffff; for (let i = 0; i < data.length; i++) c = TABLE[(c ^ data[i]) & 255] ^ c >>> 8; return (c ^ 0xffffffff) >>> 0; };
  // files: [[name, text or bytes]]
  J.zip = function (files) {
    const out = [], list = []; let at = 0;
    const put = (...f) => { const n = f.reduce((m, [size]) => m + size, 0), a = new Uint8Array(n), d = new DataView(a.buffer); let k = 0; for (const [size, v] of f) { size === 2 ? d.setUint16(k, v, true) : d.setUint32(k, v, true); k += size; } return a; };
    for (const [name, content] of files) {
      const data = typeof content === 'string' ? new TextEncoder().encode(content) : content, title = new TextEncoder().encode(name), crc = J.crc(data);
      const same = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc], [4, data.length], [4, data.length], [2, title.length], [2, 0]];
      out.push(put([4, 0x04034b50], ...same), title, data);
      list.push(put([4, 0x02014b50], [2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), title);
      at += 30 + title.length + data.length;
    }
    const size = list.reduce((m, p) => m + p.length, 0);
    return J.join([...out, ...list, put([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0])]);
  };
})(globalThis.Loopjar ||= {});
