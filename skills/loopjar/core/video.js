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

  // Some encoders say yes, take the pictures and never give anything back. After so many milliseconds without a sign of life it is our own turn.
  J.patience = 6000;
  class Asleep extends Error {}
  let asleep = false;

  J.pickEncoder = async function (width, height, fps, bitrate) {
    if (asleep || typeof VideoEncoder !== 'function' || typeof VideoFrame !== 'function') return null;
    const level = J.level(width, height, fps).toString(16).padStart(2, '0');
    for (const profile of ['6400', '4d00', '42e0']) for (const mode of ['variable', undefined]) {
      const config = { codec: `avc1.${profile}${level}`, width, height, bitrate, framerate: fps, latencyMode: 'quality', avc: { format: 'avc' }, ...(mode ? { bitrateMode: mode } : {}) };
      try {
        const answer = await Promise.race([VideoEncoder.isConfigSupported(config), new Promise(ok => setTimeout(ok, J.patience, null))]); if (!answer) { asleep = true; return null; }
        if (answer.supported) return config;
      } catch { /* does not know this one */ }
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
    // Waits as long as something happens. Only time in which this page is awake counts, not the night of a closed laptop.
    const until = async done => {
      let sign = '', quiet = 0, last = performance.now();
      while (!done()) {
        J.check(signal); if (broken) throw broken;
        const now = performance.now(), s = samples.length + ' ' + encoder.encodeQueueSize; quiet = s === sign ? quiet + Math.min(now - last, 250) : 0; sign = s; last = now;
        if (quiet > J.patience) { asleep = true; throw new Asleep(`no sign of life after ${samples.length} of ${frames} pictures`); }
        await new Promise(ok => { wake = ok; setTimeout(ok, 50); });
      }
    };
    const ctx = canvas.getContext('2d', { alpha: false });
    try {
      encoder.configure(config);
      for (let i = 0; i < frames; i++) {
        J.check(signal); if (broken) throw broken;
        await draw(ctx, i);
        const frame = new VideoFrame(canvas, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
        encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 }); frame.close();
        await until(() => encoder.encodeQueueSize <= 3);
        onStep?.(i + 1, frames, canvas);
      }
      let flushed = false; encoder.flush().then(() => { flushed = true; wake?.(); }, e => { broken ||= e; wake?.(); });
      await until(() => flushed || samples.length === frames && avcC); J.check(signal); if (broken && samples.length !== frames) throw broken;
    } finally { if (encoder.state !== 'closed') encoder.close(); }
    if (samples.length !== frames || !avcC) throw new Error('encoder lost pictures: ' + samples.length + ' of ' + frames);
    return { samples, avcC, ...(color ? { color } : {}) };
  };

  // Eight plain colours, side by side. Encoders that mix up the two ways of writing colours (BT.601 and BT.709) get red and green wrong.
  const PATCHES = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#808080', '#202020'];
  const patches = (ctx, w, h) => PATCHES.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(w * (i % 4) / 4, h * (i >> 2) / 2, w / 4 + 1, h / 2 + 1); });

  // What a player is doing, for whoever has to find out why nothing comes.
  J.player = v => `at ${v.currentTime.toFixed(3)} of ${v.duration} s, ready ${v.readyState}, network ${v.networkState}, ${v.seeking ? 'jumping' : 'not jumping'}, ${v.paused ? 'paused' : 'playing'}, error ${v.error ? v.error.code + ' ' + v.error.message : 'none'}, has ${[...Array(v.buffered.length)].map((_, i) => v.buffered.start(i).toFixed(2) + '-' + v.buffered.end(i).toFixed(2)).join(' ') || 'nothing'}`;

  // Now and then the player of Safari reads the head of a good film and then stops: no picture, no error. Told to load it once more, it plays.
  // One that is just jumping to another moment is as quiet, but not stuck: loading it again would send it back to the beginning.
  J.wake = function (v, ms = 2000) { let left = 3; const t = setInterval(() => { if (v.readyState > 1 || v.error || !left--) clearInterval(t); else if (v.readyState === 1 && v.networkState === 1 && !v.seeking) { v.load(); if (v.autoplay) v.play().catch(() => {}); } }, ms); };

  // How far the colours are off when this browser plays the patches, 0…255. NaN: it cannot be seen here.
  J.offBy = async function (mp4) {
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, loop: true, preload: 'auto' }), url = URL.createObjectURL(new Blob([mp4], { type: 'video/mp4' }));
    v.style.cssText = 'position:fixed;left:0;top:0;width:32px;height:18px;opacity:.01;pointer-events:none'; document.body.append(v);
    try {
      const seen = await new Promise(ok => { v.onloadeddata = () => ok(true); v.onerror = () => ok(false); setTimeout(ok, 4000, false); J.wake(v, 1200); v.src = url; v.play().catch(e => { if (e.name === 'NotAllowedError') ok(v.readyState > 1); }); });
      if (!seen) return NaN;
      const c = J.canvas(64, 32), x = c.getContext('2d', { willReadFrequently: true }); let best = 255;
      for (let n = 0; n < 6 && best > 3; n++) { // the first picture can be late, or still without its colours
        if (n) await new Promise(ok => setTimeout(ok, 60));
        x.drawImage(v, 0, 0, 64, 32); const d = x.getImageData(0, 0, 64, 32).data; let sum = 0;
        PATCHES.forEach((p, i) => { const at = ((i >> 2) * 16 + 8) * 64 + (i % 4) * 16 + 8; for (let a = 0; a < 3; a++) sum += Math.abs(d[at * 4 + a] - parseInt(p.slice(1 + a * 2, 3 + a * 2), 16)); });
        best = Math.min(best, sum / 24);
      }
      return best;
    } catch { return NaN; } finally { v.removeAttribute('src'); v.load(); v.remove(); URL.revokeObjectURL(url); }
  };

  // Does the encoder of this browser get the colours right? Asked once for each size, because another size can mean another encoder.
  // Not a list of browsers: it is tried out. Our own encoder is the measure, so a screen that shows everything a little off changes nothing.
  const asked = new Map();
  J.rightColours = function (config) {
    const { width, height, framerate: fps, codec } = config, key = [width, height, codec].join(' ');
    const film = (encode, w, h) => encode({ config, width: w, height: h, frames: 4, fps, canvas: J.canvas(w, h), draw: ctx => patches(ctx, w, h) }).then(made => J.offBy(J.mp4({ ...made, width: w, height: h, fps })));
    if (!asked.has(key)) asked.set(key, (async () => {
      const its = await film(J.encodeByBrowser, width, height); if (!(its > 3)) return true; // good, or not to be seen here
      const ours = await film(J.encodeByHand, 320, 192); if (!(ours < its / 2)) return true;
      console.warn(`loopjar: the encoder of this browser gets the colours wrong (${its.toFixed(1)} of 255, ours ${ours.toFixed(1)}), using our own.`); return false;
    })().catch(e => { console.warn('loopjar: the encoder of this browser does not work, using our own.', e); return false; }));
    return asked.get(key);
  };

  // -> { mp4, by: 'browser' | 'own' }. Throws when the encoder of the browser gives up; own: true never needs it.
  J.makeVideo = async function ({ width, height, fps, frames, rounds = 1, draw, onStep, signal, own = false }) {
    const canvas = J.canvas(width, height), bitrate = Math.round(Math.min(16e6, Math.max(1.5e6, width * height * fps * 0.085)));
    const config = own ? null : await J.pickEncoder(width, height, fps, bitrate);
    const made = config ? await J.encodeByBrowser({ config, frames, fps, draw, canvas, onStep, signal }) : await J.encodeByHand({ width, height, frames, fps, draw, canvas, onStep, signal });
    return { mp4: J.mp4({ ...made, width, height, fps, rounds }), by: config ? 'browser' : 'own' };
  };
})(globalThis.Loopjar ||= {});
