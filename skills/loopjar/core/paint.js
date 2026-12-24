// From the text of one moment to pixels.
(function (J) {
  'use strict';

  // data: and not blob:, so that every browser lets the canvas be read afterwards, also from a double-clicked file
  J.picture = async function (svg) {
    const img = new Image(); img.decoding = 'sync';
    const done = new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new J.Trouble('broken')); });
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await done;
    return img;
  };

  // lets the page breathe, also while its tab is in the background (timers there come only once a second)
  const channel = new MessageChannel(), waiting = []; channel.port1.onmessage = () => waiting.shift()?.();
  J.breathe = () => new Promise(ok => { waiting.push(ok); channel.port2.postMessage(0); });

  J.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // Chrome on a Mac stretches a video by two pixels when its width is not a multiple of four. Eight is safe everywhere.
  J.even = n => Math.max(16, Math.round(n / 8) * 8);
})(globalThis.Loopjar ||= {});
