// How long is one round? Finds the shortest film that starts again without a jump.
(function (J) {
  'use strict';

  const gcd = (a, b) => { while (b) [a, b] = [b, a % b]; return a; };
  const LONG = 30000; // up to here a round may grow so that everything fits exactly

  // "ten times nine seconds" was meant as a loop: people stop them after a while to be polite
  J.goesOn = (count, dur) => count === Infinity || (count >= 5 && Number.isInteger(+count.toFixed(6)) && count * dur >= 15);

  // list: [{ start, period } | { end }], in seconds.
  // -> { from, length, loops, speeds: Map(period -> factor), rest }
  J.findRound = function (list) {
    const forever = list.filter(x => x && x.period > 0), once = list.filter(x => x && x.end > 0);
    const over = once.reduce((m, x) => Math.max(m, x.end), 0);
    if (!forever.length) return { from: 0, length: over, loops: false, speeds: new Map() };

    const ms = [...new Set(forever.map(x => Math.max(1, Math.round(x.period * 1000))))].sort((a, b) => b - a);
    let whole = ms[0]; for (const p of ms) { whole = whole / gcd(whole, p) * p; if (whole > Math.max(LONG, ms[0])) break; }
    const speeds = new Map();
    if (whole > Math.max(LONG, ms[0])) {
      // Nothing fits (3.1 s next to 2.7 s next to 4.3 s): make some of them a touch faster or slower, too little to see.
      let best = null;
      const top = Math.max(LONG, ms[0] * 1.02), least = Math.max(ms[0] * 0.98, Math.min(6000, ms[0] * 4));
      for (let t = least; t <= top; t += Math.max(10, ms[0] / 200)) {
        let worst = 0; for (const p of ms) worst = Math.max(worst, Math.abs(t / p / Math.max(1, Math.round(t / p)) - 1));
        const cost = worst + t / 1e6; // a little longer has to be clearly better
        if (!best || cost < best.cost) best = { cost, t };
      }
      whole = Math.round(best.t);
      for (const p of ms) speeds.set(p, Math.max(1, Math.round(whole / p)) * p / whole);
    }
    const length = whole / 1000, start = forever.reduce((m, x) => Math.max(m, x.start), 0);
    // Staggered dots start one after another. Begin when all of them are moving, so that the end meets the start.
    const settled = Math.max(0, start, over);
    if (settled <= 1e-6) return { from: 0, length, loops: true, speeds };
    // The same for a short fade-in.
    if (settled <= 1 || (!over && settled <= length)) return { from: settled, length, loops: true, speeds };
    // An entrance, then something that goes on: show the entrance too, and end on a full round.
    return { from: 0, length: settled + length, loops: true, entrance: settled, speeds };
  };
  J.speedOf = (round, period) => round.speeds.get(Math.max(1, Math.round(period * 1000))) || 1;
})(globalThis.Loopjar ||= {});
