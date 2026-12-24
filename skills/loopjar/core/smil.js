// When does each <animate>, <set>, <animateTransform>, <animateMotion> play?
// Only the timing is worked out here. The values in between are left to the browser: still() turns an animation
// into one that is so slow that it stands still at exactly the right place.
(function (J) {
  'use strict';

  const NAMES = new Set(['animate', 'animatetransform', 'animatemotion', 'animatecolor', 'set']);
  J.isSmil = el => NAMES.has(el.localName.toLowerCase());

  // "1.5s", "250ms", "02:30", "1:02:03.5", "2min", "3" -> seconds, or NaN
  J.clock = function (text) {
    const s = String(text).trim();
    let m = s.match(/^([+-]?)\s*(\d*\.?\d+(?:e[+-]?\d+)?|\d+\.)(h|min|s|ms)?$/i);
    if (m) return (m[1] === '-' ? -1 : 1) * parseFloat(m[2]) * { h: 3600, min: 60, s: 1, ms: 0.001 }[(m[3] || 's').toLowerCase()];
    m = s.match(/^([+-]?)(?:(\d+):)?([0-5]?\d):([0-5]?\d(?:\.\d*)?)$/);
    return m ? (m[1] === '-' ? -1 : 1) * ((+m[2] || 0) * 3600 + +m[3] * 60 + parseFloat(m[4])) : NaN;
  };

  // one entry of begin="" or end="": { at } or { id, edge, plus }; null for things that never come (clicks, keys)
  function moment(text) {
    const s = text.trim(); if (!s) return null;
    const at = J.clock(s); if (!isNaN(at)) return { at };
    const m = s.match(/^((?:\\.|[^.\\])+)\.(begin|end|repeat\((\d+)\))\s*(?:([+-])\s*(.+))?$/);
    if (!m) return null;
    const plus = m[4] ? J.clock(m[5]) * (m[4] === '-' ? -1 : 1) : 0;
    return isNaN(plus) ? null : { id: m[1].replace(/\\(.)/g, '$1'), edge: m[3] ? 'repeat' : m[2], count: +m[3] || 0, plus };
  }
  const moments = text => text.split(';').map(moment).filter(Boolean);

  J.readSmil = function (el, order) {
    const a = n => el.getAttribute(n), set = el.localName.toLowerCase() === 'set';
    const time = (n, other) => { const v = a(n); if (v == null) return other; if (/^\s*(indefinite|media)\s*$/.test(v)) return Infinity; const t = J.clock(v); return isNaN(t) ? other : t; };
    let dur = time('dur', Infinity); if (!(dur > 0)) dur = Infinity;
    const count = a('repeatCount') == null ? null : /indefinite/.test(a('repeatCount')) ? Infinity : parseFloat(a('repeatCount'));
    const repeatDur = a('repeatDur') == null ? null : time('repeatDur', null);
    // how long it is active when nothing stops it
    let active = dur;
    const byCount = count > 0 ? count * dur : null, byDur = repeatDur > 0 ? repeatDur : null;
    if (byCount != null || byDur != null) active = Math.min(byCount ?? Infinity, byDur ?? Infinity);
    const min = time('min', 0), max = time('max', Infinity);
    if (max >= min && max > 0) active = Math.min(max, Math.max(min, active));
    return {
      el, order, id: a('id'), set, dur, active, freeze: a('fill') === 'freeze', restart: a('restart') || 'always',
      begins: a('begin') == null ? [{ at: 0 }] : moments(a('begin')), ends: a('end') == null ? null : moments(a('end')), spans: [],
    };
  };

  // Plays all animations through once, on paper, and writes down every time each one runs.
  J.playSmil = function (list, horizon = 180, most = 20000) {
    const byId = new Map(); for (const x of list) { x.spans = []; if (x.id && !byId.has(x.id)) byId.set(x.id, x); }
    const waiting = new Map(list.map(x => [x, { begin: [], end: [] }]));
    for (const x of list) for (const edge of ['begin', 'end']) for (const m of x[edge + 's'] || []) if (m.id) { const src = byId.get(m.id); if (src) waiting.get(src)[m.edge === 'begin' ? 'begin' : 'end'].push({ x, edge, m }); }
    const queue = []; // { time, x, edge, from: span, m }
    const put = q => { if (!(q.time <= horizon)) return; let lo = 0, hi = queue.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (queue[mid].time <= q.time) lo = mid + 1; else hi = mid; } queue.splice(lo, 0, q); };
    const tell = (x, span, which) => { for (const w of waiting.get(x)[which]) {
      if (w.m.edge === 'repeat') { const t = span.begin + w.m.count * x.dur; if (t < span.end) put({ time: t + w.m.plus, x: w.x, edge: w.edge }); }
      else put({ time: span[which] + w.m.plus, x: w.x, edge: w.edge, from: which === 'end' ? span : null, m: w.m }); } };
    for (const x of list) { x.stops = []; for (const m of x.ends || []) if (m.at != null) x.stops.push(m.at); for (const m of x.begins) if (m.at != null) put({ time: m.at, x, edge: 'begin' }); }
    let steps = 0;
    while (queue.length && steps++ < most) {
      const q = queue.shift(), x = q.x;
      // the one it follows was cut short: it has already been told the new time
      if (q.from && Math.abs(q.from.end + q.m.plus - q.time) > 1e-9) continue;
      const last = x.spans[x.spans.length - 1], running = last && last.end > q.time + 1e-9 && last.begin <= q.time;
      if (q.edge === 'end') {
        x.stops.push(q.time);
        if (running) { last.end = Math.max(q.time, last.begin); tell(x, last, 'end'); }
        continue;
      }
      if (last && (x.restart === 'never' || (running && x.restart === 'whenNotActive') || Math.abs(last.begin - q.time) < 1e-9)) continue;
      if (running) { last.end = q.time; tell(x, last, 'end'); }
      let end = q.time + x.active;
      const stop = x.stops.filter(t => t > q.time).sort((a, b) => a - b)[0]; if (stop < end) end = stop;
      const span = { begin: q.time, end }; if (end <= 0 && end < Infinity) { x.spans.push(span); tell(x, span, 'begin'); tell(x, span, 'end'); continue; }
      x.spans.push(span); tell(x, span, 'begin'); if (end < Infinity) tell(x, span, 'end');
    }
    return list;
  };

  // Where is this animation at time t? null: not playing. Otherwise how many rounds it has done, 2.25 = a quarter into the third.
  J.smilAt = function (x, t) {
    let s = null; for (const span of x.spans) { if (span.begin <= t + 1e-9) s = span; else break; }
    if (!s) return null;
    const over = t >= s.end - 1e-9; if (over && !x.freeze) return null;
    const local = Math.max(0, (over ? s.end : t) - s.begin);
    let rounds = x.dur === Infinity ? 0 : local / x.dur;
    // the very end of the last round, not the start of the next one
    if (over && rounds > 0 && Math.abs(rounds - Math.round(rounds)) < 1e-7) rounds = Math.round(rounds) * (1 - 1e-6);
    return { rounds, begin: s.begin };
  };

  // { start, period } for the ones that go on forever, { end } for the ones that stop
  J.smilRhythm = function (x, horizon = 180) {
    const spans = x.spans; if (!spans.length) return null;
    const last = spans[spans.length - 1];
    if (spans.length === 1 && last.end < Infinity && J.goesOn((last.end - last.begin) / x.dur, x.dur)) return { start: last.begin, period: x.dur };
    if (last.end === Infinity) return x.dur === Infinity ? { end: last.begin } : { start: last.begin, period: x.dur };
    if (spans.length > 3 && last.begin > horizon * 0.6) {
      const gaps = []; for (let i = 1; i < spans.length; i++) gaps.push(spans[i].begin - spans[i - 1].begin);
      for (let m = 1; m <= Math.min(32, gaps.length >> 1); m++) {
        let from = gaps.length - m; while (from > 0 && Math.abs(gaps[from - 1] - gaps[from - 1 + m]) < 1e-6) from--;
        if (from <= gaps.length / 2) { let period = 0; for (let i = from; i < from + m; i++) period += gaps[i]; return { start: spans[from].begin, period }; }
      }
    }
    return { end: last.end };
  };

  // The attributes that make this animation stand still at `rounds`. rank: 0 is the weakest when several change the same thing.
  J.still = function (x, state, rank, ranks) {
    const past = (ranks - rank) * 1e8; // seconds ago it began: the later one wins, as in the original
    if (x.dur === Infinity) return { begin: -past + 's', dur: 'indefinite' };
    return { begin: -past + 's', dur: Math.round(past / Math.max(1e-4, state.rounds)) + 's', repeatCount: 'indefinite' };
  };
})(globalThis.Loopjar ||= {});
