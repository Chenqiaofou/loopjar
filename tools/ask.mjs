// One question to a driver of a browser, and its answer, however long that takes. fetch() of Node gives up after 300 seconds without
// a word (HeadersTimeoutError), and on a slow computer all checks in a row take longer. Here the limit is ours.
import { request } from 'node:http';

export const ask = (url, { method = 'GET', body, limit = 60000 } = {}) => new Promise((ok, no) => {
  const text = body === undefined ? null : JSON.stringify(body), what = `${method} ${new URL(url).pathname}`;
  const r = request(url, { method, agent: false, headers: text === null ? {} : { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(text) } }, a => {
    let all = ''; a.setEncoding('utf8'); a.on('data', d => { all += d; }); a.on('error', no);
    a.on('end', () => { try { ok(JSON.parse(all)); } catch { no(new Error(`${what}: no JSON, but ${all.slice(0, 200)}`)); } });
  });
  const t = setTimeout(() => r.destroy(new Error(`${what}: no answer after ${Math.round(limit / 1000)} s`)), limit); r.on('close', () => clearTimeout(t)); r.on('error', no); r.end(text);
});
