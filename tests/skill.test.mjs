// The skill: what an agent types, what it is told, and whether the decks are sound.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chrome, CHROMES, HOME, LONG, ROOT, SLOW } from '../tools/chrome.mjs';

const SCRIPT = join(ROOT, 'skills/loopjar/scripts/loopjar.py'), PYTHON = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const python = (args, cwd, env = {}) => new Promise(ok => execFile(PYTHON, args, { cwd, encoding: 'utf8', maxBuffer: 1e8, env: { ...process.env, PYTHONIOENCODING: 'utf-8', ...env } }, (e, out, err) => ok({ code: e ? e.code : 0, out: (out + err).replaceAll('\r\n', '\n') })));
// as on Windows, where a file that is still open cannot be deleted
const run = (cwd, ...args) => held(cwd, 0, ...args), held = (cwd, seconds, ...args) => python([join(ROOT, 'tests/like-windows.py'), SCRIPT, ...args], cwd, { HELD: String(seconds) });
const folder = files => { const d = mkdtempSync(join(tmpdir(), 'loopjar skill ')); for (const f of files) copyFileSync(join(ROOT, 'tests', f), join(d, f.split('/').pop())); return d; };
// reads a deck the way PowerPoint walks through it: from the list of slides to every part they point at
const WALK = `
import json,posixpath,re,sys,zipfile
import xml.etree.ElementTree as E
z=zipfile.ZipFile(sys.argv[1]); names=z.namelist(); assert len(names)==len(set(names)),'a part is there twice'; assert z.testzip() is None
for n in names:
    if n.endswith(('.xml','.rels')): E.fromstring(z.read(n))
types=z.read('[Content_Types].xml').decode(); over=re.findall(r'PartName="/([^"]+)"',types); assert len(over)==len(set(over)); assert set(over)<=set(names),set(over)-set(names)
ends={e.lower() for e in re.findall(r'Extension="([^"]+)"',types)}
for n in names: assert n in over or n.rsplit('.',1)[-1].lower() in ends or n=='[Content_Types].xml',n+' has no type'
def rels(p):
    r=posixpath.join(posixpath.dirname(p),'_rels',posixpath.basename(p)+'.rels')
    if r not in names: return {}
    out={}
    for x in E.fromstring(z.read(r)):
        to=x.get('Target'); full=to.lstrip('/') if to.startswith('/') else posixpath.normpath(posixpath.join(posixpath.dirname(p),to)); assert full in names,(p,full); assert x.get('Id') not in out; out[x.get('Id')]=(x.get('Type').rsplit('/',1)[-1],full)
    return out
show=E.fromstring(z.read('ppt/presentation.xml')); P='{http://schemas.openxmlformats.org/presentationml/2006/main}'; R='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
links=rels('ppt/presentation.xml'); ids=show.find(P+'sldIdLst'); size=show.find(P+'sldSz'); out=[]
assert len({i.get('id') for i in ids})==len(ids)
for i in ids:
    kind,part=links[i.get(R)]; assert kind=='slide'; l=rels(part); text=z.read(part).decode()
    for used in re.findall(r'r:(?:id|embed|link)="(rId\\d+)"',text): assert used in l,(part,used)
    box=re.search(r'<p:pic>.*?<a:off x="(-?\\d+)" y="(-?\\d+)"/><a:ext cx="(\\d+)" cy="(\\d+)"/>',text,re.S)
    out.append(dict(part=part,film='<p:video>' in text,loops='repeatCount="indefinite"' in text,box=[int(v) for v in box.groups()] if box else None,layout=next(p for k,p in l.values() if k=='slideLayout')))
print(json.dumps(dict(slides=out,size=[int(size.get('cx')),int(size.get('cy'))],sections=re.findall(r'p14:sldId id="(\\d+)"',z.read('ppt/presentation.xml').decode()),ids=[i.get('id') for i in ids])))
`;
const walk = async file => { const r = await python(['-c', WALK, file]); assert.equal(r.code, 0, r.out); return JSON.parse(r.out); };
// a deck as others write them: 4:3, two masters, sections, a picture type in capitals, slides out of order
const DECK = `
import sys,zipfile,re
a=zipfile.ZipFile(sys.argv[1]); files={n:a.read(n) for n in a.namelist() if 'media' not in n}
s=files.pop('ppt/slides/slide1.xml').decode(); files.pop('ppt/slides/_rels/slide1.xml.rels'); plain=re.sub(r'<p:pic>.*</p:pic>','',s,flags=re.S); plain=re.sub(r'<p:timing>.*</p:timing>','',plain,flags=re.S)
rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
def rels(*l): return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+''.join('<Relationship Target="%s" Type="%s%s" Id="%s"/>'%(t,rel,k,i) for i,k,t in l)+'</Relationships>').encode()
for n in (1,2,5): files['ppt/slides/slide%d.xml'%n]=plain.encode(); files['ppt/slides/_rels/slide%d.xml.rels'%n]=rels(('rId1','slideLayout','/ppt/slideLayouts/slideLayout%d.xml'%(2 if n==5 else 1)))
files['ppt/slideLayouts/slideLayout2.xml']=files['ppt/slideLayouts/slideLayout1.xml'].replace(b'type="blank"',b'type="title"'); files['ppt/slideLayouts/_rels/slideLayout2.xml.rels']=rels(('rId1','slideMaster','../slideMasters/slideMaster2.xml'))
files['ppt/slideMasters/slideMaster2.xml']=files['ppt/slideMasters/slideMaster1.xml'].replace(b'2147483649',b'2147483661'); files['ppt/slideMasters/_rels/slideMaster2.xml.rels']=rels(('rId1','slideLayout','../slideLayouts/slideLayout2.xml'),('rId2','theme','../theme/theme2.xml')); files['ppt/theme/theme2.xml']=files['ppt/theme/theme1.xml']
t=files['[Content_Types].xml'].decode(); t=t.replace('<Default Extension="png" ContentType="image/png"/><Default Extension="mp4" ContentType="video/mp4"/>','<Default Extension="PNG" ContentType="image/png"/>'); one=lambda p,k:'<Override ContentType="application/vnd.openxmlformats-officedocument.%s+xml" PartName="/%s"/>'%(k,p)
t=t.replace('</Types>',one('ppt/slides/slide2.xml','presentationml.slide')+one('ppt/slides/slide5.xml','presentationml.slide')+one('ppt/slideLayouts/slideLayout2.xml','presentationml.slideLayout')+one('ppt/slideMasters/slideMaster2.xml','presentationml.slideMaster')+one('ppt/theme/theme2.xml','theme')+'</Types>'); files['[Content_Types].xml']=t.encode()
p=files['ppt/presentation.xml'].decode(); p=re.sub(r'<p:sldIdLst>.*</p:sldIdLst>','<p:sldIdLst><p:sldId id="300" r:id="rId22"/><p:sldId id="256" r:id="rId21"><p:extLst><p:ext uri="{X}"/></p:extLst></p:sldId><p:sldId r:id="rId25" id="301"/></p:sldIdLst>',p); p=p.replace('</p:sldMasterIdLst>','<p:sldMasterId id="2147483660" r:id="rId30"/></p:sldMasterIdLst>').replace('cx="12192000" cy="6858000"','cx="9144000" cy="6858000" type="screen4x3"')
p=p.replace('</p:presentation>','<p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"><p14:section name="A &amp; B" id="{6B2F1A0C-0000-4000-8000-000000000001}"><p14:sldIdLst><p14:sldId id="300"/><p14:sldId id="256"/></p14:sldIdLst></p14:section><p14:section name="C" id="{6B2F1A0C-0000-4000-8000-000000000002}"><p14:sldIdLst><p14:sldId id="301"/></p14:sldIdLst></p14:section></p14:sectionLst></p:ext></p:extLst></p:presentation>'); files['ppt/presentation.xml']=p.encode()
r=files['ppt/_rels/presentation.xml.rels'].decode(); r=re.sub(r'<Relationship Id="rId2"[^>]*/>','',r).replace('</Relationships>',''.join('<Relationship Id="%s" Type="%s%s" Target="%s"/>'%x for x in (('rId21',rel,'slide','slides/slide1.xml'),('rId22',rel,'slide','slides/slide2.xml'),('rId25',rel,'slide','slides/slide5.xml'),('rId30',rel,'slideMaster','slideMasters/slideMaster2.xml')))+'</Relationships>'); files['ppt/_rels/presentation.xml.rels']=r.encode()
with zipfile.ZipFile(sys.argv[2],'w',zipfile.ZIP_DEFLATED) as z:
    for n,b in files.items(): z.writestr(n,b)
`;
const MANY = `
import sys; sys.path.insert(0,sys.argv[1]); sys.argv=sys.argv[:1]
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import loopjar
here=Path.cwd().resolve(); files=[here/('%d.gif'%n) for n in range(60)]
def one(f): f.write_bytes(b'x'); loopjar.remember(f,here/'a.svg')
with ThreadPoolExecutor(8) as p: list(p.map(one,files))
print(sum(loopjar.free(f,here/'a.svg')!=f for f in files),'of 60 forgotten')
`;
const picture = out => { const m = out.match(/Look at it: (.+?\.png)/); assert.ok(m, out); assert.ok(existsSync(m[1]), m[1]); return m[1]; };

test('the skill', { timeout: 300000 * LONG, concurrency: CHROMES }, async t => {
  t.test('one word, one slide; the video, the GIF and the deck beside it', async () => {
    const d = folder(['../docs/goldfish.svg', 'samples/css-spinner.svg']), r = await run(d, 'goldfish.svg'); assert.equal(r.code, 0, r.out); assert.match(r.out, /made goldfish\.pptx: one PowerPoint slide, 1728x1080, 12 s/); assert.match(r.out, /played, and it matches the animation/); picture(r.out); assert.match(r.out, /Suggested next step/);
    const own = await walk(join(d, 'goldfish.pptx')); assert.equal(own.slides.length, 1); assert.ok(own.slides[0].film && own.slides[0].loops);
    // into a deck of another kind, after slide 2, and then into the result once more
    assert.equal((await python(['-c', DECK, join(d, 'goldfish.pptx'), join(d, 'my talk.pptx')])).out, ''); const was = readFileSync(join(d, 'my talk.pptx')), first = await walk(join(d, 'my talk.pptx')); assert.equal(first.slides.length, 3);
    const two = await run(d, 'goldfish.svg', 'css-spinner.svg', '--into', 'my talk.pptx', '--after', '2'); assert.equal(two.code, 0, two.out); assert.match(two.out, /slide 3 of 4[^]*slide 4 of 5[^]*slides of this deck are 4:3/); assert.deepEqual(readFileSync(join(d, 'my talk.pptx')), was, 'their deck was changed');
    const deck = await walk(join(d, 'my talk-with-goldfish.pptx')); assert.deepEqual(deck.slides.map(s => s.film), [false, false, true, true, false]); assert.deepEqual(deck.sections, deck.ids, 'the sections do not know the new slides');
    for (const s of deck.slides.filter(s => s.film)) { const [x, y, w, h] = s.box; assert.ok(x >= 0 && y >= 0 && x + w <= deck.size[0] && y + h <= deck.size[1] && Math.abs(x * 2 + w - deck.size[0]) < 3 && Math.abs(y * 2 + h - deck.size[1]) < 3, 'not in the middle of a 4:3 slide: ' + s.box); assert.equal(s.layout, 'ppt/slideLayouts/slideLayout1.xml', 'the empty layout is better'); }
    const end = await run(d, 'css-spinner.svg', '--into', 'my talk-with-goldfish.pptx'); assert.equal(end.code, 0, end.out); assert.match(end.out, /slide 6 of 6/); assert.equal((await walk(join(d, 'my talk-with-goldfish-with-css-spinner.pptx'))).slides.at(-1).film, true);
  });
  t.test('files that are open somewhere else', async () => {
    const d = folder(['samples/css-spinner.svg']), deck = join(d, 'talk.pptx'), out = join(d, 'talk-with-css-spinner.pptx'); copyFileSync(join(d, 'css-spinner.svg'), join(d, 'css-spinner.html'));
    assert.equal((await run(d, 'css-spinner.svg')).code, 0); assert.equal((await python(['-c', DECK, join(d, 'css-spinner.pptx'), deck])).out, '');
    // a virus scanner holds the pieces: the deck is made all the same, and it is the good news that is told. Two files of the same name are two slides
    writeFileSync(join(d, '~$talk.pptx'), 'x'); const r = await python([join(ROOT, 'tests/like-windows.py'), SCRIPT, 'css-spinner.svg', 'css-spinner.html', '--into', 'talk.pptx'], d, { STUCK: '1' }); assert.equal(r.code, 0, r.out); assert.match(r.out, /slide 4 of 4[^]*slide 5 of 5[^]*made talk-with-css-spinner\.pptx/); assert.match(r.out, /talk\.pptx is open in PowerPoint\. What is not saved/); assert.ok(!r.out.includes('Traceback')); assert.equal((await walk(out)).slides.filter(s => s.film).length, 2); assert.equal(new Set([...r.out.matchAll(/Look at it: (.+?\.png)/g)].map(m => m[1])).size, 2);
    // the draft of last time is on somebody's screen, and another one cannot be written: both stay, and the new ones get a number
    const was = readFileSync(out); writeFileSync(join(d, '~$talk-with-css-spinner.pptx'), 'x'); chmodSync(join(d, 'css-spinner.pptx'), 0o444);
    const again = await run(d, 'css-spinner.svg', '--into', 'talk.pptx'); assert.equal(again.code, 0, again.out); assert.match(again.out, /talk-with-css-spinner\.pptx is open in another program[^]*made talk-with-css-spinner-2\.pptx/); assert.deepEqual(readFileSync(out), was);
    const alone = await run(d, 'css-spinner.svg'); assert.equal(alone.code, 0, alone.out); assert.match(alone.out, /css-spinner\.pptx is open in another program[^]*made css-spinner-2\.pptx/); chmodSync(join(d, 'css-spinner.pptx'), 0o644);
    // nowhere to write to: said in words
    writeFileSync(join(d, 'file'), 'x'); const no = await run(d, 'css-spinner.svg', '--out', 'file'); assert.equal(no.code, 1, no.out); assert.match(no.out, /cannot be read or written/); assert.ok(!no.out.includes('Traceback'), no.out);
  });
  t.test('a draft that is held for a moment is replaced, one that is held for long is not', async () => {
    const d = folder(['samples/css-spinner.svg']), gifs = () => readdirSync(d).filter(f => f.endsWith('.gif')).sort(), go = seconds => held(d, seconds, 'css-spinner.svg', '--for', 'gif'); const one = await go(0); assert.equal(one.code, 0, one.out); assert.deepEqual(gifs(), ['css-spinner.gif'], one.out);
    const moment = await go(0.5); assert.equal(moment.code, 0, moment.out); assert.deepEqual(gifs(), ['css-spinner.gif'], 'an old draft stayed behind:\n' + moment.out);
    if (process.platform !== 'win32') { const long = await go(60); assert.equal(long.code, 0, long.out); assert.match(long.out, /css-spinner\.gif is open in another program/); assert.deepEqual(gifs(), ['css-spinner-2.gif', 'css-spinner.gif'], long.out); }
  });
  t.test('a cursor on a large page is enough, and a page that waits for a click is not', async () => {
    const d = folder([]), page = (css, script) => `<!doctype html><style>i{position:absolute;left:300px;top:200px;width:2px;height:20px;background:#111;${css}}@keyframes k{50%{opacity:0}}</style><p>Hello</p><i></i><script>${script}</script>`; writeFileSync(join(d, 'cursor.html'), page('animation:k 1s step-end infinite', '1')); writeFileSync(join(d, 'click.html'), page('', `onclick=()=>{document.querySelector('i').style.animation='k 1s infinite'}`));
    const one = await run(d, 'cursor.html', '--for', 'gif'); assert.equal(one.code, 0, one.out); assert.match(one.out, /repeats every 1 s/); assert.match(one.out, /matches the animation/);
    const both = await run(d, 'cursor.html', 'click.html', '--for', 'gif', '--seconds', '2'); assert.equal(both.code, 1, both.out); assert.match(both.out, /cursor\.gif: a GIF/); assert.match(both.out, /click\.html: nothing in it moves by itself: it seems to wait for a click\n +Make a copy that starts by itself/); assert.deepEqual(readdirSync(d).filter(f => f.endsWith('.gif')), ['cursor.gif'], both.out);
  });
  t.test('a page longer than the screen: said which part it is, and the other one can be asked for', async () => {
    const d = folder(['pages/scroll-reveal.html']); (0, eval)(readFileSync(join(ROOT, 'tests/scroll-pages.js'), 'utf8')); for (const [f, n] of [['text', 'a long page where nothing moves'], ['wheel', 'it has a wheel of its own'], ['error', 'its script fails'], ['mouse', 'it waits for the mouse']]) writeFileSync(join(d, f + '.html'), globalThis.scrollPages[n].page);
    const all = await run(d, 'scroll-reveal.html'); assert.equal(all.code, 0, all.out); assert.match(all.out, /scrolled down the whole page once \(3\.\d screens\)/); assert.match(all.out, /matches the animation/); assert.match(all.out, /Only its first screen: --top/); assert.equal((await walk(join(d, 'scroll-reveal.pptx'))).slides[0].loops, false, 'it plays once and stays at the end');
    const top = await run(d, 'scroll-reveal.html', '--for', 'gif', '--top'); assert.equal(top.code, 0, top.out); assert.match(top.out, /plays once, 1\.\d+ s/); assert.match(top.out, /only the first screen of this page, which is 3\.\d screens long\. All of it, from top to bottom: --whole/);
    const still = await run(d, 'text.html', 'wheel.html', 'error.html', 'mouse.html', '--for', 'gif'); assert.equal(still.code, 1); for (const w of ['text.html: nothing in it moves, not even when it is scrolled', '--whole', 'wheel.html: nothing in it moves by itself: it turns its pages itself', 'error.html: nothing in it moves, because its script stops with an error', "reading 'classList'", 'mouse.html: nothing in it moves by itself: it seems to wait for the mouse']) assert.ok(still.out.includes(w), `"${w}" is missing in:\n${still.out}`); assert.deepEqual(readdirSync(d).filter(f => f.endsWith('.gif')), ['scroll-reveal.gif']);
    const whole = await run(d, 'text.html', '--whole', '--for', 'gif'); assert.equal(whole.code, 0, whole.out); assert.match(whole.out, /text\.html: 1280x720, scrolled down the whole page once \(4\.0 screens\)/);
  });
  t.test('commands that run at the same time know their drafts afterwards', async () => {
    const d = folder([]), r = await python(['-c', MANY, join(SCRIPT, '..')], d, { TMPDIR: d, TEMP: d, TMP: d }); assert.equal(r.out.trim(), '0 of 60 forgotten');
  });
  t.test('a page with its own files next to it, everywhere at once', async () => {
    const d = folder([]); mkdirSync(join(d, 'parts')); writeFileSync(join(d, 'parts/move.js'), `const b=document.querySelector('b');requestAnimationFrame(function f(t){b.style.left=(t%2000)/10+'px';requestAnimationFrame(f)}) // </script> stays inside`);
    writeFileSync(join(d, 'parts/look.css'), 'body{margin:0;height:100vh;background:#fff url("dot.svg") no-repeat 600px 300px}b{position:absolute;top:200px;width:200px;height:200px;background:#e33}'); writeFileSync(join(d, 'parts/dot.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><circle cx="40" cy="40" r="40" fill="#07f"/></svg>'); writeFileSync(join(d, 'secret.txt'), 'x');
    mkdirSync(join(d, 'show')); for (const f of readdirSync(join(d, 'parts'))) copyFileSync(join(d, 'parts', f), join(d, 'show', f)); writeFileSync(join(d, 'show/动画.html'), '<!doctype html><title>x</title><link rel="stylesheet" href="look.css"><b></b><img src="../secret.txt" alt=""><script src="./move.js?v=2"></script>');
    const r = await run(d, 'show/动画.html', '--for', 'tiktok,post,chat', '--out', 'made'); assert.equal(r.code, 0, r.out); assert.match(r.out, /repeats every 2 s/); assert.match(r.out, /not found next to the file.*secret/); assert.deepEqual(readdirSync(join(d, 'made')).sort(), ['动画-upright.mp4', '动画.gif', '动画.mp4']); assert.equal((r.out.match(/played, and it matches the animation/g) || []).length, 3, r.out);
    const again = await run(d, 'show/动画.html', '--for', 'gif', '--out', 'made'); assert.equal(again.code, 0, again.out); assert.ok(!existsSync(join(d, 'made/动画-2.gif')), 'an old draft stayed behind:\n' + r.out + again.out);
    writeFileSync(join(d, 'made/动画.gif'), 'mine now'); const third = await run(d, 'show/动画.html', '--for', 'gif', '--out', 'made'); assert.equal(readFileSync(join(d, 'made/动画.gif'), 'utf8'), 'mine now', 'a file of the user was overwritten'); assert.ok(existsSync(join(d, 'made/动画-2.gif')), third.out);
  });
  t.test('what cannot be made is named, with a way out', async () => {
    const d = folder([]); const put = (n, s) => writeFileSync(join(d, n), s);
    put('still.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 90"><rect width="50" height="50"/></svg>'); put('empty.html', ' '); put('gsap.html', '<!doctype html><script src="https://cdn.example.com/gsap.min.js"></script><h1 id="a">Hi</h1><script>gsap.to("#a",{x:200,repeat:-1})</script>'); put('words.txt', 'hello'); put('away.html', '<!doctype html><h1 id="a">Hi</h1><script>let n=0;setInterval(()=>{a.style.marginLeft=n++%50*9+"px"},40);setTimeout(()=>{location.href="https://example.com/"},900)</script>'); put('photo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])); put('lottie.json', '{"v":"5","fr":30,"ip":0,"op":60,"layers":[]}');
    const r = await run(d, 'still.svg', 'empty.html', 'gsap.html', 'words.txt', 'photo.png', 'lottie.json', 'away.html', 'nowhere.svg'); assert.equal(r.code, 1);
    for (const w of ['still.svg: nothing in it moves', 'empty.html: the file is empty', 'gsap.html: it needs a script from the internet', 'cdn.example.com/gsap.min.js', 'words.txt: this is not an animated', 'photo.png is not an SVG', 'lottie.json is a Lottie file', 'away.html: the page goes to another address by itself', 'there is no file']) assert.ok(r.out.includes(w), `"${w}" is missing in:\n${r.out}`); assert.deepEqual(readdirSync(d).filter(f => /pptx|mp4|gif/.test(f)), []);
    put('ok.svg', readFileSync(join(ROOT, 'tests/samples/css-spinner.svg'))); put('old.pptx', Buffer.from('d0cf11e0a1b11ae1', 'hex')); const old = await run(d, 'ok.svg', '--into', 'old.pptx'); assert.equal(old.code, 1); assert.match(old.out, /old \.ppt, or a deck with a password/); assert.ok(existsSync(join(d, 'ok.pptx')), 'the slide by itself should be there');
    const none = await new Promise(ok => execFile(PYTHON, [SCRIPT, 'ok.svg'], { cwd: d, encoding: 'utf8', env: { PATH: process.platform === 'win32' ? process.env.PATH : '/usr/bin:/bin', SYSTEMROOT: process.env.SYSTEMROOT || '', HOME: d, CHROME: join(d, 'no-browser') } }, (e, out) => ok({ code: e?.code, out: out.replaceAll('\r\n', '\n') })));
    if (none.code) { assert.equal(none.code, 3, none.out); assert.match(none.out, /needs Chrome or Edge/); }
  });
});

// Seen on a busy computer: the film took longer than 15 seconds to load, and a good film was called unchecked. Time runs 50 times as fast here.
test('the check waits for a slow computer', { timeout: 60000 * SLOW }, () => chrome(async open => {
  const p = await open(new URL('skills/loopjar/scripts/bench.html', HOME).href), r = await p.js(`(async()=>{bench.put(${JSON.stringify(readFileSync(join(ROOT, 'tests/samples/css-spinner.svg'), 'utf8'))});await bench.open({});await bench.make('post','x');const real=setTimeout,d=Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype,'src');globalThis.setTimeout=(f,ms,...a)=>real(f,ms>=5000?ms/50:ms,...a);Object.defineProperty(HTMLMediaElement.prototype,'src',{...d,set(v){real(()=>d.set.call(this,v),700)}});const r=await bench.look();return r.trouble?r:r.seen===false?'no player':r.apart<5})()`); assert.ok(r === true || r === 'no player', JSON.stringify(r));
}));

test('every trouble has words for the agent, and the skill names only options that exist', () => {
  const code = readFileSync(SCRIPT, 'utf8'), core = join(ROOT, 'skills/loopjar/core'); for (const f of readdirSync(core)) for (const [, w] of readFileSync(join(core, f), 'utf8').matchAll(/new J\.Trouble\('([\w-]+)'/g)) assert.ok(code.includes(`'${w}': (`), 'no words for ' + w);
  // and every reason why nothing moves, also on the page and in both languages
  const reasons = [...readFileSync(join(core, 'page.js'), 'utf8').match(/WHY = \[([^\]]+)\]/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]), words = readFileSync(join(ROOT, 'src/words.js'), 'utf8'); assert.ok(reasons.length > 3); for (const w of [...reasons, 'error', 'browser', 'styles', 'long']) { assert.ok(code.includes(`'still-${w}': (`), 'no words for still-' + w); assert.equal(words.split(`'still-${w}': '`).length, 3, 'still-' + w); }
  const skill = readFileSync(join(ROOT, 'skills/loopjar/SKILL.md'), 'utf8'); for (const [o] of skill.matchAll(/--[a-z]+/g)) assert.ok(code.includes(`'${o}'`), o);
  const v = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version; assert.equal(JSON.parse(readFileSync(join(ROOT, '.claude-plugin/plugin.json'), 'utf8')).version, v); assert.ok(skill.includes(`version: "${v}"`));
});
