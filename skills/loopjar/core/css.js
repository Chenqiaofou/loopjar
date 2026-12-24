// Reading style sheets as text: which @media blocks count, and what they want from the internet.
(function (J) {
  'use strict';

  const OUTSIDE = /^\s*(?:https?:|ftp:|file:|\/\/|(?!data:|blob:|#|about:)[^\s])/i;
  J.isOutside = url => !!url && OUTSIDE.test(url);

  // Walks through CSS text without tripping over comments, strings and url(...).
  // rules: { media(prelude) -> new prelude, url(address, at) -> new address or null, atImport(text) }
  J.walkCss = function (css, { media, url, atImport }) {
    let out = '', i = 0; const n = css.length;
    const until = (stop, from) => { const k = css.indexOf(stop, from); return k < 0 ? n : k + stop.length; };
    const str = from => { const q = css[from]; let k = from + 1; while (k < n && css[k] !== q) k += css[k] === '\\' ? 2 : 1; return Math.min(n, k + 1); };
    // the text of an at-rule up to { or ;
    const prelude = from => { let k = from; while (k < n && css[k] !== '{' && css[k] !== ';') { if (css[k] === '"' || css[k] === "'") k = str(k); else if (css.startsWith('/*', k)) k = until('*/', k + 2); else if (css[k] === '(' && /url$/i.test(css.slice(k - 3, k))) k = until(')', k); else k++; } return k; };
    while (i < n) {
      const c = css[i];
      if (c === '/' && css[i + 1] === '*') { const k = until('*/', i + 2); out += css.slice(i, k); i = k; }
      else if (c === '"' || c === "'") { const k = str(i); out += css.slice(i, k); i = k; }
      else if (c === '@' && /^@media\b/i.test(css.slice(i, i + 7))) {
        const k = prelude(i + 6); out += media ? '@media ' + media(css.slice(i + 6, k).replace(/\/\*[^]*?\*\//g, ' ').trim()) : css.slice(i, k); i = k;
      } else if (c === '@' && /^@import\b/i.test(css.slice(i, i + 8))) {
        const k = Math.min(n, prelude(i + 7) + 1); atImport?.(css.slice(i, k)); out += atImport ? '' : css.slice(i, k); i = k;
      } else if ((c === 'u' || c === 'U') && /^url\(/i.test(css.slice(i, i + 4)) && !/[\w-]/.test(css[i - 1] || ' ')) {
        let k = i + 4; while (/\s/.test(css[k] || '')) k++;
        let address, end;
        if (css[k] === '"' || css[k] === "'") { const e = str(k); address = css.slice(k + 1, e - 1); end = until(')', e); }
        else { end = until(')', k); address = css.slice(k, end - 1).trim(); }
        const now = url ? url(address, i) : null;
        out += now == null ? css.slice(i, end) : `url("${now}")`; i = end;
      } else { out += c; i++; }
    }
    return out;
  };

  // The two questions we answer ourselves: which look was chosen, and that things may move. The rest of the query stays.
  // It is also sent into the frame of a page with scripts, so it stands on its own.
  J.mediaWords = function (query, dark) {
    const yes = '(min-width:0px)', no = '(max-width:0px)';
    return String(query)
      .replace(/\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)/gi, (_, w) => (w.toLowerCase() === 'dark') === !!dark ? yes : no)
      .replace(/\(\s*prefers-reduced-motion\s*(?::\s*(reduce|no-preference)\s*)?\)/gi, (_, w) => (w || '').toLowerCase() === 'no-preference' ? yes : no);
  };
  // "(prefers-color-scheme: dark) and (min-width: 600px)" -> true or false
  J.mediaAnswer = function (query, { dark, matches }) { const q = J.mediaWords(query, dark); return !q.trim() || matches(q); };
})(globalThis.Loopjar ||= {});
