// Pictures one after another -> H.264 -> .mp4. Uses the encoder of the browser if there is one.
(function (J) {
  'use strict';
  J.Stopped = class extends Error {};
  J.check = signal => { if (signal?.aborted) throw new J.Stopped(); };

  // the smallest level that allows this size and speed: old players look at it
  const LEVELS = [[30, 1620, 40500], [31, 3600, 108000], [32, 5120, 216000], [40, 8192, 245760], [42, 8704, 522240], [50, 22080, 589824], [51, 36864, 983040], [52, 36864, 2073600]];
  J.level = (w, h, fps) => { const mb = Math.ceil(w / 16) * Math.ceil(h / 16); return (LEVELS.find(l => mb <= l[1] && mb * fps <= l[2]) || LEVELS[LEVELS.length - 1])[0]; };

  // what the browser did with the colours, as the numbers a file uses for it; what it does not say is what a canvas is
  const COLOR = c => [{ bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 }[c.primaries] || 1, { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }[c.transfer] || 13, { bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 }[c.matrix] || 1, c.fullRange ? 128 : 0];

  J.pickEncoder = async function (width, height, fps, bitrate) {
    if (typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return null;
    const level = J.level(width, height, fps).toString(16).padStart(2, '0');
    for (const profile of ['6400', '4d00', '42e0']) for (const mode of ['variable', undefined]) {
      const config = { codec: `avc1.${profile}${level}`, width, height, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' }, ...(mode ? { bitrateMode: mode } : {}) };
      try { if ((await VideoEncoder.isConfigSupported(config)).supported) return config; } catch { /* does not know this one */ }
    }
    return null;
  };

  // draw(ctx, i) paints picture i. -> { samples, avcC }
  J.encodeByBrowser = async function ({ config, frames, fps, draw, canvas, onStep, signal }) {
    const samples = []; let avcC = null, color = null, broken = null, wake = null;
    const encoder = new VideoEncoder({
      output(chunk, meta) {
        const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
        samples.push({ data, key: chunk.type === 'key', pts: Math.round(chunk.timestamp * fps / 1e6) });
        if (meta?.decoderConfig?.colorSpace) color = COLOR(meta.decoderConfig.colorSpace); const d = meta?.decoderConfig?.description; if (d) avcC = new Uint8Array(d instanceof ArrayBuffer ? d.slice(0) : d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
        wake?.();
      },
      error(e) { broken = e; wake?.(); },
    });
    const ctx = canvas.getContext('2d', { alpha: false });
    try {
      encoder.configure(config);
      for (let i = 0; i < frames; i++) {
        J.check(signal); if (broken) throw broken;
        await draw(ctx, i);
        const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 }); frame.close();
        while (encoder.encodeQueueSize > 3 && !broken) await new Promise(ok => { wake = ok; setTimeout(ok, 50); });
        onStep?.(i + 1, frames, canvas);
      }
      await encoder.flush(); if (broken) throw broken;
    } finally { if (encoder.state !== 'closed') encoder.close(); }
    if (samples.length !== frames || !avcC) throw new Error('encoder lost pictures: ' + samples.length + ' of ' + frames);
    return { samples, avcC, ...(color ? { color } : {}) };
  };

  // -> { mp4, by: 'browser' | 'own' }
  J.makeVideo = async function ({ width, height, fps, frames, rounds = 1, draw, onStep, signal, own = false }) {
    const canvas = J.canvas(width, height), bitrate = Math.round(Math.min(16e6, Math.max(1.5e6, width * height * fps * 0.085)));
    const config = own ? null : await J.pickEncoder(width, height, fps, bitrate);
    let made = null, by = 'browser';
    if (config) try { made = await J.encodeByBrowser({ config, frames, fps, draw, canvas, onStep, signal }); } catch (e) { if (e instanceof J.Stopped || e instanceof J.Trouble) throw e; console.warn('loopjar: the encoder of this browser gave up, using our own.', e); }
    if (!made) { by = 'own'; made = await J.encodeByHand({ width, height, frames, fps, draw, canvas, onStep, signal }); }
    return { mp4: J.mp4({ ...made, width, height, fps, rounds }), by };
  };
})(globalThis.Loopjar ||= {});
