// Encoders that do not do what they say. Runs inside the page.

// Writes its colours the BT.601 way while the file says BT.709: what Firefox seems to do on Windows.
globalThis.mixUpColours = function () {
  const Real = VideoEncoder, m = [[0.299, 0.587, 0.114], [0.2126, 0.7152, 0.0722]];
  const wrong = d => {
    const [r6, g6, b6] = m[0], [r7, g7, b7] = m[1];
    for (let i = 0; i < d.length; i += 4) {
      const y = d[i] * r6 + d[i + 1] * g6 + d[i + 2] * b6, u = (d[i + 2] - y) / (2 - 2 * b6), v = (d[i] - y) / (2 - 2 * r6), r = y + v * (2 - 2 * r7), b = y + u * (2 - 2 * b7);
      d[i] = r; d[i + 1] = (y - r * r7 - b * b7) / g7; d[i + 2] = b;
    }
  };
  globalThis.VideoEncoder = class extends Real {
    encode(frame, how) {
      const c = new OffscreenCanvas(frame.displayWidth, frame.displayHeight), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(frame, 0, 0);
      const p = x.getImageData(0, 0, c.width, c.height); wrong(p.data); x.putImageData(p, 0, 0);
      const other = new VideoFrame(c, { timestamp: frame.timestamp, duration: frame.duration }); super.encode(other, how); other.close();
    }
  };
};

// Says yes, works for some pictures, and then never says anything again: not to a picture, not to flush(), without an error.
// after: how many pictures come out. queue: does it show that it is behind? answers: does it even say whether it is able to?
globalThis.fallAsleep = function (after, { queue = true, answers = true } = {}) {
  const Real = VideoEncoder; let out = 0;
  globalThis.VideoEncoder = class extends Real {
    static isConfigSupported(c) { return answers ? Real.isConfigSupported(c) : new Promise(() => {}); }
    held = 0;
    encode(frame, how) { if (out < after) { out++; super.encode(frame, how); } else { this.held++; globalThis.heldBack = this.held; } }
    get encodeQueueSize() { return super.encodeQueueSize + (queue ? this.held : 0); }
    flush() { const all = super.flush(); return this.held ? new Promise(() => {}) : all; }
  };
};
