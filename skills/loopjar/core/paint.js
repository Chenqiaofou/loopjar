// From the text of one moment to pixels.
(function (J) {
  'use strict';

  // data: and not blob:, so that every browser lets the canvas be read afterwards, also from a double-clicked file
  const load = async svg => {
    const img = new Image(); img.decoding = 'sync';
    const done = new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new J.Trouble('broken')); });
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await done;
    return img;
  };
  J.picture = async svg => load(PHOTO.test(svg) && /foreignObject/.test(svg) && await J.comesLate() ? early(svg) : svg);

  // Safari does not wait for the photos and drawings of a page inside an SVG: it unpacks the larger ones beside, and paints the first
  // picture without them. (A new one can be told to wait for an <img>, but not for a background; an old one for neither.) It does wait for
  // the <image> of an SVG. So each of them is first shown as one of those, too faint to see, and then it is there
  // for all. As large as the whole: of a picture that is cut, nothing is painted outside the cut.
  const PHOTO = /data:image\/(?!svg)[\w.+-]+;base64,[A-Za-z0-9+/=]+/, SVG = 'http://www.w3.org/2000/svg';
  const early = svg => svg.replace(/<(\w+:)?svg\b[^>]*>/, root => root + [...new Set(svg.match(new RegExp(PHOTO, 'g')))].map(url => `<image xmlns="${SVG}" width="100%" height="100%" preserveAspectRatio="none" href="${url}" style="display:inline!important;visibility:visible!important;opacity:.001!important;transform:none!important;animation:none!important"/>`).join(''));
  let late; J.comesLate = () => late ??= (async () => { // asked once, with a photo that this browser has never seen
    const c = J.canvas(1024, 1024), x = c.getContext('2d'), out = J.canvas(8, 8).getContext('2d', { willReadFrequently: true }); x.fillStyle = `rgb(255,0,${Math.floor(Math.random() * 256)})`; x.fillRect(0, 0, 1024, 1024);
    out.drawImage(await load(`<svg xmlns="${SVG}" width="64" height="64"><foreignObject width="64" height="64"><div xmlns="http://www.w3.org/1999/xhtml" style="height:64px;background:url(${c.toDataURL()}) 0 0/100% 100%"></div></foreignObject></svg>`), 0, 0, 8, 8);
    return out.getImageData(4, 4, 1, 1).data[0] < 200;
  })().catch(() => false);

  // lets the page breathe, also while its tab is in the background (timers there come only once a second)
  const channel = new MessageChannel(), waiting = []; channel.port1.onmessage = () => waiting.shift()?.();
  J.breathe = () => new Promise(ok => { waiting.push(ok); channel.port2.postMessage(0); });

  J.canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // Chrome on a Mac stretches a video by two pixels when its width is not a multiple of four. Eight is safe everywhere.
  J.even = n => Math.max(16, Math.round(n / 8) * 8);
})(globalThis.Loopjar ||= {});
