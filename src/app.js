// The page itself: one thing at a time. Drop, look, say where it goes, done.
(function (J) {
  'use strict';
  const $ = id => document.getElementById(id), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const remember = { get: k => { try { return localStorage.getItem('loopjar-' + k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem('loopjar-' + k, v); } catch { /* private window */ } } };
  const phone = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
  let lang = new URLSearchParams(location.search).get('lang') || remember.get('lang') || (/^zh/i.test(navigator.language || '') ? 'zh' : 'en'); if (!J.words[lang]) lang = 'en';
  let w = J.words[lang];

  let file = null;    // { text, name }: what was dropped
  let film = null, look = null, dark = false, ground = null, seconds = null, part = null, turn = 0, work = null, result = null, troubled = null, replay = 0;
  let choosing = false, reading = 0, asking = false, newer = null; // see renew()

  // ---- words
  function speak() {
    w = J.words[lang]; document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en'; document.title = 'loopjar · ' + w.title;
    for (const e of document.querySelectorAll('[data-word]')) e.textContent = w[e.dataset.word];
    $('language').textContent = w.language; $('github').setAttribute('aria-label', w.github); $('github').title = w.github; $('drop-text').textContent = phone ? w.pick : w.drop; if (phone) document.querySelector('.lead').textContent = w.leadPhone; $('code-text').placeholder = w.pasteHint; $('code-text').setAttribute('aria-label', w.pasteHint);
    $('safe').textContent = phone ? w.safePhone : w.safe; $('where').textContent = result ? w.whereElse : w.where;
    if (film) about(); if (result) finished(false); if (troubled) trouble(troubled);
  }
  $('language').onclick = () => { lang = lang === 'zh' ? 'en' : 'zh'; remember.set('lang', lang); speak(); };
  const say = t => { $('status').textContent = t; };

  // ---- getting hold of a file
  async function textOf(blob) {
    if (blob.size > 40e6) throw new J.Trouble('big');
    let b = new Uint8Array(await blob.arrayBuffer()); const is = (...m) => m.every((v, i) => v === null || b[i] === v);
    if (is(0x1f, 0x8b) && typeof DecompressionStream === 'function') b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); // .svgz
    if (is(0x47, 0x49, 0x46) || is(0x89, 0x50, 0x4e, 0x47) || is(0xff, 0xd8) || is(0x52, 0x49, 0x46, 0x46) || is(null, null, null, null, 0x66, 0x74, 0x79, 0x70) || is(0x1a, 0x45, 0xdf, 0xa3)) throw new J.Trouble('picture');
    if (is(0x50, 0x4b)) throw new J.Trouble(/\.lottie$/i.test(blob.name || '') ? 'lottie' : 'no-svg');
    const head = new TextDecoder('latin1').decode(b.subarray(0, 300)), code = is(0xff, 0xfe) ? 'utf-16le' : is(0xfe, 0xff) ? 'utf-16be' : (head.match(/<\?xml[^>]*encoding=["']([\w-]+)["']/i) || [])[1] || 'utf-8';
    let text; try { text = new TextDecoder(code).decode(b); } catch { text = new TextDecoder().decode(b); }
    if (/^\s*\{/.test(text) && /"layers"\s*:/.test(text) && /"(ip|op|fr)"\s*:/.test(text)) throw new J.Trouble('lottie');
    return text;
  }
  const plainName = n => (n || '').replace(/\.(svgz?|html?|xml|txt)$/i, '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 80) || 'animation';
  async function openFile(blob) { reading++; try { blob = await blob; const text = await textOf(blob); await open({ text, name: plainName(blob.name) }); } catch (e) { fail(e); } finally { reading--; renew(); } }
  const titleIn = t => plainName((t.match(/<title[^>]*>([^<]{1,60})<\/title>/i) || [])[1]?.trim());

  const choose = () => { choosing = true; $('file').click(); };
  $('choose').onclick = e => { e.stopPropagation(); choose(); };
  $('drop').onclick = e => { if (!e.target.closest('button')) choose(); };
  $('file').oncancel = () => { choosing = false; renew(); };
  $('file').onchange = () => { choosing = false; const f = $('file').files[0]; $('file').value = ''; if (f) openFile(f); };
  $('paste').onclick = e => { e.stopPropagation(); $('drop').hidden = true; $('trouble').hidden = true; $('code').hidden = false; $('code-text').value = ''; $('code-text').focus(); };
  const unpaste = () => { $('code').hidden = true; $('drop').hidden = false; };
  $('code-cancel').onclick = () => { unpaste(); $('paste').focus(); renew(); };
  $('code').onsubmit = e => { e.preventDefault(); const t = $('code-text').value; if (!/\S/.test(t)) return $('code-text').focus(); unpaste(); if (/^\s*(https?:|file:|www\.)\S+\s*$/i.test(t)) return fail(new J.Trouble('link')); open({ text: t, name: titleIn(t) }); };
  $('example').onclick = () => open({ text: J.example, name: w.name });
  $('example').querySelector('.thumb').append(el('img', { alt: '', src: 'data:image/svg+xml,' + encodeURIComponent(J.example) }));

  let over = 0; const inside = on => { document.body.classList.toggle('over', on); $('drop-text').textContent = on ? w.dropNow : w.drop; };
  addEventListener('dragenter', e => { e.preventDefault(); over++; inside(true); });
  addEventListener('dragover', e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
  addEventListener('dragleave', () => { if (--over <= 0) { over = 0; inside(false); renew(); } });
  addEventListener('drop', e => {
    e.preventDefault(); over = 0; inside(false); const d = e.dataTransfer; if (!d) return;
    const list = [...d.files], f = list.find(x => /\.(svgz?|html?)$/i.test(x.name)) || list[0];
    if (f) return openFile(f); given(d);
  });
  function given(d) { const t = d.getData('text/plain') || d.getData('text/html') || ''; if (/<(svg|html|body|div|!doctype)/i.test(t)) open({ text: t, name: titleIn(t) }); else if (/^\s*(https?:|data:|file:)/i.test(t || d.getData('text/uri-list') || '')) fail(new J.Trouble('link')); else if (/\S/.test(t)) fail(new J.Trouble('no-svg')); }
  addEventListener('paste', e => { if (/^(textarea|input)$/i.test(e.target.localName) || !e.clipboardData) return; e.preventDefault(); const f = e.clipboardData.files[0]; f ? openFile(f) : given(e.clipboardData); });

  // ---- opening
  const at = place => { $('start').hidden = place !== 'start'; $('work').hidden = place !== 'work'; document.body.classList.toggle('working', place === 'work'); };
  function quiet() { work?.abort(); work = null; clearInterval(replay); $('job').hidden = true; $('done').hidden = true; if (result) { result.urls.forEach(u => URL.revokeObjectURL(u)); result = null; } }
  async function open(what) {
    quiet(); film?.close?.(); film = look = null; if (what !== file) { file = what; dark = false; ground = null; seconds = part = null; } troubled = null;
    const mine = ++turn, job = work = new AbortController();
    $('trouble').hidden = true; at('work'); $('show').replaceChildren(); $('busy').hidden = false; $('busy').lastChild.textContent = w.reading; $('file-name').textContent = what.name; $('how-long').textContent = ''; $('notes').replaceChildren(); $('tune').hidden = true; places(false); scrollTo(0, 0);
    let fresh = null;
    try {
      await J.breathe(); await new Promise(ok => { requestAnimationFrame(() => ok()); setTimeout(ok, 60); });
      fresh = await J.open(what.text, { dark, seconds, part, signal: job.signal, onStep: () => { if (mine === turn) $('busy').lastChild.textContent = w.watching; } });
      const l = await J.lookAround(fresh); if (mine !== turn) return fresh.close?.();
      if (fresh.libraries?.length && (l.empty || !fresh.moving || fresh.errors?.length)) throw new J.Trouble('library');
      if (l.empty) throw new J.Trouble('blank');
      film = fresh; look = l; work = null; $('busy').hidden = true; preview(); about(); places(true); say($('how-long').textContent);
    } catch (e) { fresh?.close?.(); if (mine === turn && !(e instanceof J.Stopped)) fail(e); }
  }
  $('another').onclick = () => { quiet(); turn++; film?.close?.(); film = null; file = null; $('show').replaceChildren(); at('start'); $('trouble').hidden = true; troubled = null; $('choose').focus({ preventScroll: true }); renew(); };

  function fail(e) {
    if (!(e instanceof J.Trouble)) console.error(e);
    quiet(); turn++; film?.close?.(); film = null; at('start'); unpaste();
    trouble(e instanceof J.Trouble ? e.word : e instanceof RangeError || /memory|allocation/i.test(e?.message) ? 'memory' : 'oops');
  }
  function trouble(word) { troubled = word; $('trouble').hidden = false; $('trouble').querySelector('p').textContent = w.trouble[word] || w.trouble.oops; const b = $('trouble').querySelector('button'); b.hidden = word !== 'library'; b.textContent = w.ask; b.onclick = () => askFor(b); }
  async function askFor(b, request = w.request) {
    try { await navigator.clipboard.writeText(request); } catch { const t = el('textarea', { value: request }); document.body.append(t); t.select(); try { document.execCommand('copy'); } finally { t.remove(); } }
    b.textContent = w.asked; say(w.asked); setTimeout(() => { b.textContent = w.ask; }, 2600);
  }

  // ---- what it looks like
  const ground2 = () => ground ? J.onGround(look, ground) : look;
  // whatever is on the stage keeps its own shape, as large as it fits
  let shape = [16, 9];
  function put(e, width, height) { shape = [width, height]; $('show').style.setProperty('--behind', `linear-gradient(#${ground2().top} 50%, #${ground2().bottom} 50%)`); $('show').replaceChildren(e); fit(); }
  function fit() { const s = $('show'), e = s.firstElementChild; if (!e || !s.clientWidth) return; const k = Math.min(s.clientWidth / shape[0], s.clientHeight / shape[1]); e.style.width = shape[0] * k + 'px'; e.style.height = shape[1] * k + 'px'; if (e.className === 'frame') e.firstChild.style.transform = `scale(${k})`; }
  addEventListener('resize', fit);
  function preview() {
    clearInterval(replay); const once = !film.round.loops && film.round.length, again = play => { if (once) replay = setInterval(play, film.round.length * 1000 + 1800); };
    if (film.kind === 'svg') { const img = el('img', { alt: file.name }); let n = 0; const play = () => { img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(film.playing + `<!--${n++}-->`); }; play(); again(play); return put(img, film.width, film.height); }
    // a page plays in a closed box: no way in, no way out, no internet
    const f = el('iframe', { title: file.name, tabIndex: -1 }); f.setAttribute('sandbox', film.kind === 'live' ? 'allow-scripts' : ''); f.style.width = film.width + 'px'; f.style.height = film.height + 'px';
    // it may go to another address long after we have seen enough: then it starts again, or an error page would stand here
    let began = 0, ours = false; const play = () => { ours = true; f.srcdoc = J.closedPage(film.playing, dark, film.glide); }; f.onload = () => { if (ours) { ours = false; began = performance.now(); } else if (performance.now() - began > 500) play(); };
    if (document.hidden) addEventListener('visibilitychange', play, { once: true }); // it did not know its size yet
    play(); again(play); put(el('div', { className: 'frame' }, f), film.width, film.height);
  }

  const nice = s => String(+s.toFixed(s < 10 ? 1 : 0));
  function about() {
    const r = film.round, dead = !film.moving; $('file-name').textContent = file.name; const long = r.unsure ? '' : r.chosen ? w.chosen(nice(r.length)) : r.loops ? w.loops(nice(r.length)) : w.once(nice(r.length)); $('how-long').textContent = dead ? '' : film.glide ? w.scrolls(nice(r.length)) : film.screens ? w.firstOnly(long) : long;
    const why = film.why || (film.screens ? 'long' : ''), rest = [...film.notes].filter(n => w.notes[n] && !(n === 'script' && film.kind !== 'svg')), notes = dead ? [why ? 'still-' + why : 'still', ...(film.kind === 'svg' && !why ? ['picture'] : []), ...rest.filter(n => /^(pictures|styles|frames)$/.test(n) && n !== why)] : rest;
    $('notes').replaceChildren(...notes.map(n => { const still = /^still(?!-(browser|inside|long))/.test(n), b = (still || /^(fonts|pictures|styles)$/.test(n)) && el('button', { className: 'soft small', type: 'button', textContent: w.ask }); if (b) b.onclick = () => askFor(b, n === 'still-error' ? w.requestMend : still && n !== 'still-styles' ? w.requestStart : w.request); return el('div', { className: 'card say' }, el('p', { textContent: w.notes[n] }), ...(b ? [b] : [])); }));
    // small choices, only when there is something to choose
    const tune = [], group = (label, ...kids) => { const id = 't' + tune.length; tune.push(el('div', { role: 'group' }, el('span', { id, textContent: label }), ...kids)); tune[tune.length - 1].setAttribute('aria-labelledby', id); };
    const seg = (list, now, pick) => el('div', { className: 'seg' }, ...list.map(([v, t]) => { const b = el('button', { type: 'button', textContent: t }); b.setAttribute('aria-pressed', v === now); b.onclick = () => pick(v); return b; }));
    if (film.screens) group(w.part, seg([['top', w.top], ['whole', w.whole]], film.part, p => { if (p !== film.part) { part = p; seconds = null; open(file); } }));
    if (!dead && (r.unsure || r.chosen)) group(w.unsure, seg([5, 10, 15, 30].map(s => [s, w.seconds(s)]), Math.round(r.length), s => { seconds = s; film.round = { ...r, length: s, unsure: false, chosen: true, loops: true }; quiet(); preview(); about(); places(true); }));
    if (film.theme && !dead) group(w.look, seg([[false, w.light], [true, w.dark]], dark, d => { if (d !== dark) { dark = d; ground = null; open(file); } }));
    if (look.seeThrough && !dead) {
      const now = ground || look.top, dot = (c, t) => { const b = el('button', { type: 'button', className: 'dot', title: t }, el('i')); b.setAttribute('aria-label', t); b.firstChild.style.background = '#' + c; b.setAttribute('aria-pressed', now === c); b.onclick = () => paintBehind(c); return b; };
      const any = el('label', { className: 'dot any', title: w.own }, el('i'), el('input', { type: 'color', value: '#' + now.toLowerCase() })); any.lastChild.setAttribute('aria-label', w.own); any.lastChild.oninput = e => { ground = e.target.value.slice(1).toUpperCase(); $('show').style.setProperty('--behind', '#' + ground); }; any.lastChild.onchange = e => paintBehind(e.target.value.slice(1).toUpperCase());
      if (now !== 'FFFFFF' && now !== '1C1C1E') { any.setAttribute('aria-pressed', 'true'); any.firstChild.style.background = '#' + now; }
      group(w.ground, dot('FFFFFF', w.white), dot('1C1C1E', w.black), any);
    }
    $('tune').replaceChildren(...tune); $('tune').hidden = !tune.length;
  }
  function paintBehind(c) { ground = c; quiet(); preview(); about(); places(true); }

  // ---- taking it along
  function places(on) { on = on && !!film?.moving; $('where').hidden = $('places').hidden = !on; $('where').textContent = result ? w.whereElse : w.where; }
  for (const b of $('places').children) b.onclick = () => go(b.dataset.place);

  async function go(where) {
    quiet(); const mine = ++turn, job = work = new AbortController(), began = performance.now(); let shown = 0, own = false;
    const small = J.canvas(16, 9), bar = document.querySelector('.track'), left = $('job-left'); put(small, film.width, film.height);
    $('job').hidden = false; $('tune').hidden = true; places(false); $('job-name').textContent = w.making[where]; left.textContent = ''; bar.firstChild.style.transform = 'translateX(-100%)'; $('stop').focus({ preventScroll: true }); say(w.making[where]);
    const onStep = (i, n, canvas) => {
      const now = performance.now(); if (now - shown < 120 && i < n) return; shown = now; const part = Math.min(1, i / n);
      bar.firstChild.style.transform = `translateX(${(part - 1) * 100}%)`; bar.setAttribute('aria-valuenow', Math.round(part * 100));
      const spent = (now - began) / 1000; if (spent > 1.5 && part > 0.02) left.textContent = part === 1 ? w.hold : w.left(spent / part - spent);
      if (canvas) { const k = Math.min(1, 900 / canvas.width, 700 / canvas.height), cw = Math.round(canvas.width * k), ch = Math.round(canvas.height * k); if (small.width !== cw || small.height !== ch) { small.width = cw; small.height = ch; shape = [cw, ch]; fit(); } small.getContext('2d').drawImage(canvas, 0, 0, cw, ch); }
    };
    try {
      const r = await J.take(film, ground2(), where, { name: file.name, signal: job.signal, onStep, onOwn() { own = true; $('job-name').textContent = w.making[where] + ' · ' + w.slower; } });
      if (mine !== turn) return;
      work = null; result = { where, ...r, own, files: r.files.map(f => new File([f.bytes], f.name, { type: f.type })), urls: [] }; result.urls = result.files.map(f => URL.createObjectURL(f)); try { result.last = small.toDataURL(); } catch { /* fine without */ } finished(true);
    } catch (e) {
      if (mine !== turn) return; work = null;
      if (e instanceof J.Stopped) back(); else fail(e);
    }
  }
  const back = () => { $('job').hidden = true; preview(); about(); places(true); };
  $('stop').onclick = () => { if (!work) return; const p = $('places').firstElementChild; work?.abort(); work = null; turn++; back(); p.focus({ preventScroll: true }); };

  const size = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1) + ' MB';
  function save(i) { const a = el('a', { href: result.urls[i], download: result.files[i].name }); document.body.append(a); a.click(); a.remove(); }
  // Android has no way from its share menu into the photos, so there is a second button for that; an iPhone has
  const android = phone && /android/i.test(navigator.userAgent);
  const canShare = f => { try { return phone && !!navigator.canShare?.({ files: [f] }); } catch { return false; } };
  async function hand(i) { const f = result.files[i]; if (canShare(f)) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } } keep(i); }
  function keep(i) { save(i); $('done-title').textContent = w.saved; result.kept = [...new Set([...(result.kept || []), i])]; names(); say(w.saved); }
  function names() { const p = $('done').querySelector('.file'), list = [...new Set([0, ...(result.kept || [])])]; p.textContent = list.map(i => `${result.files[i].name} · ${size(result.files[i].size)}`).join('\n'); }
  function finished(first) {
    const { where, files } = result, sharing = canShare(files[0]), tips = phone ? w.nextPhone : w.next;
    $('job').hidden = true; $('done').hidden = false; places(true);
    $('done-title').textContent = phone && !result.kept ? w.ready : w.saved; names(); $('done').querySelector('.next').textContent = where === 'slide' && !film.round.loops ? tips.slideOnce : tips[where];
    $('again').textContent = phone ? (sharing ? (android ? w.send : w.share) : w.keep) : w.again; $('again').className = phone ? 'main' : 'soft'; $('again').onclick = () => hand(0); $('keep').hidden = !(android && sharing); $('keep').textContent = w.keep; $('keep').onclick = () => keep(0);
    const v = $('only-video'); v.hidden = where !== 'slide'; v.textContent = w.openVideo; v.onclick = () => { phone ? hand(1) : keep(1); if (!phone) { v.textContent = w.videoSaved; setTimeout(() => { v.textContent = w.openVideo; }, 2600); } };
    if (!first) return;
    // the stage now shows the very file that was saved
    const shown = where === 'chat' ? el('img', { alt: files[0].name, src: result.urls[0] }) : el('video', { src: result.urls[where === 'slide' ? 1 : 0], muted: true, loop: true, autoplay: true, playsInline: true });
    if (result.last && where !== 'chat') shown.poster = result.last; put(shown, result.width, result.height); shown.play?.().catch(() => {}); if (where !== 'chat') J.wake(shown);
    if (!phone) save(0); say($('done-title').textContent); $('done-title').focus({ preventScroll: true });
    if ($('done').getBoundingClientRect().bottom > innerHeight) $('done').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ---- as an app: works without the internet, and opens files with a double click where the system allows it
  // A new version is fetched by sw.js. This page changes over to it by itself, but only from the empty start, where there is nothing to lose, and only once for each version.
  const mine = new URL(document.currentScript.src).searchParams.get('v'), session = { get: k => { try { return sessionStorage.getItem('loopjar-' + k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem('loopjar-' + k, v); return true; } catch { return false; } } };
  const free = () => !$('start').hidden && $('code').hidden && $('trouble').hidden && $('how').hidden && !choosing && !reading && !asking && over < 1;
  function renew() { if (newer && free() && session.get('renewed') !== newer && session.set('renewed', newer)) { session.set('launched', launched); location.reload(); } }
  if (mine && /^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
    const sw = navigator.serviceWorker, which = () => sw.controller?.postMessage({ loopjar: 'which', mine }), known = !!sw.controller;
    sw.addEventListener('message', e => { const v = e.data?.loopjar; if (typeof v !== 'string') return; newer = v === mine ? null : v; renew(); }); sw.startMessages?.();
    sw.addEventListener('controllerchange', which); addEventListener('pageshow', e => { if (e.persisted) which(); }); which();
    sw.register('sw.js').then(r => {
      let last = Date.now(); const look = () => { last = Date.now(); r.update().catch(() => {}); }; if (known) look();
      addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 36e5) look(); }); // an app can stay open for days
    }).catch(() => {});
  }
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true, safari = /^((?!chrome|chromium|crios|fxios|android|edg).)*safari/i.test(navigator.userAgent);
  let offer = null; const ios = /iphone|ipad/i.test(navigator.userAgent) || (safari && navigator.maxTouchPoints > 1);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); offer = e; $('install').hidden = false; });
  addEventListener('appinstalled', () => { offer = null; $('install').hidden = true; });
  if (safari && !installed && location.protocol === 'https:') $('install').hidden = false;
  $('install').onclick = async () => { if (!offer) { const h = $('how'); h.textContent = ios ? w.installPhone : w.installMac; h.hidden = !h.hidden; renew(); return; } const o = offer; offer = null; $('install').hidden = true; asking = true; try { o.prompt(); await o.userChoice; } catch { /* not now */ } asking = false; renew(); };
  // Opened with a file: that comes a moment after the page. And it comes once more after a change of version, although the user is done with it.
  let launched = '', before = session.get('launched'); session.set('launched', '');
  if (globalThis.launchQueue) { asking = installed; setTimeout(() => { asking = false; before = ''; renew(); }, 1500); launchQueue.setConsumer(l => { const f = l.files?.[0]; if (!f || f.name === before) return; launched = f.name; openFile(f.getFile()); }); }

  speak(); J.app = { open, get film() { return film; }, get look() { return look; }, get result() { return result; }, get busy() { return !!work; } };
})(globalThis.Loopjar ||= {});
