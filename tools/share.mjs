// The picture people see when somebody shares the link:  node tools/share.mjs   ->  docs/share.png, 1280×640
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, chrome } from './chrome.mjs';
const fish = 'data:image/svg+xml,' + encodeURIComponent(readFileSync(join(ROOT, 'docs/goldfish.svg'), 'utf8')), icon = 'data:image/png;base64,' + readFileSync(join(ROOT, 'icons/512.png')).toString('base64');
const page = `<style>*{box-sizing:border-box}body{margin:0;width:1280px;height:640px;background:#f5f5f7;color:#1d1d1f;font-family:-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;position:relative;overflow:hidden}
.l{position:absolute;left:72px;top:118px;width:500px}.b{display:flex;align-items:center;gap:14px;font-size:34px;font-weight:600}.b img{width:68px}h1{font-size:68px;line-height:1.06;letter-spacing:-.025em;margin:34px 0 22px}p{font-size:27px;line-height:1.4;color:#6e6e73;margin:0}
.s{position:absolute;left:626px;top:92px;width:760px;height:456px;background:#fff;border-radius:22px;box-shadow:0 0 0 1px #0001,0 30px 70px #0002;padding:46px 44px}.s b{font-size:38px;letter-spacing:-.01em}.s i{display:block;height:13px;border-radius:7px;background:#d9d9df;margin-top:26px}.s img{position:absolute;left:236px;top:122px;width:392px;height:290px;object-fit:cover;border-radius:16px}</style>
<div class="l"><div class="b"><img src="${icon}">loopjar</div><h1>Animations that move in PowerPoint.</h1><p>Drop an SVG or HTML file in.<br>Get a slide that plays by itself.</p></div>
<div class="s"><b>Meet the team</b><div style="margin-top:46px">${[150, 118, 158, 104, 138, 92].map(w => `<i style="width:${w}px"></i>`).join('')}</div><img src="${fish}"></div>`;
await chrome(async open => { const p = await open('about:blank', { width: 1280, height: 640 }); await p.js(h => { document.documentElement.innerHTML = h; }, page); await new Promise(r => setTimeout(r, 1500)); writeFileSync(join(ROOT, 'docs/share.png'), Buffer.from(await p.shot(), 'base64')); });
