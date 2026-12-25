// Small things on a page of 1280×720, and pages where nothing moves although something seems to. Read by tests/in-page.js in every browser.
globalThis.smallThings = (() => {
  const page = (css, body, script = '1') => `<!doctype html><html><head><style>body{margin:0;background:#fff;font:16px sans-serif;color:#111}.b{position:absolute}${css}</style></head><body>${body}<script>${script}</script></body></html>`;
  const tick = f => `requestAnimationFrame(function go(t){${f};requestAnimationFrame(go)})`, blink = s => `@keyframes k{50%{opacity:0}}.x{animation:k ${s}s step-end infinite}`;
  const type = (n, gap, all) => page('', '<p class="b" style="left:200px;top:300px;width:800px"></p>', `const p=document.querySelector('p'),text=('The quick brown fox jumps over the lazy dog and runs away. ').repeat(4).slice(0,${n});` + tick(`p.textContent=text.slice(0,Math.floor(Math.max(0,t%${all}-1e-6)/${gap}))`));
  const canvas = f => page('', '<canvas width="1280" height="720" style="display:block"></canvas>', `const c=document.querySelector('canvas'),x=c.getContext('2d');${f}`);
  return { // name: [page, how many seconds or null: it does not move, plays once]
    'a cursor': [page(blink(1) + '.x{left:300px;top:200px;width:2px;height:20px;background:#111}', '<p class="b" style="left:200px;top:188px">Hello world</p><i class="b x"></i>'), 1],
    'a thin cursor on black': [page(blink(1.2) + 'body{background:#000}.x{left:300px;top:200px;width:1px;height:16px;background:#fff}', '<i class="b x"></i>'), 1.2],
    'two letters': [page('@keyframes a{50%{opacity:0}}h1{animation:a 1s infinite}', '<h1>hi</h1>'), 1],
    'a dot that breathes': [page('.x{left:640px;top:360px;width:6px;height:6px;border-radius:50%;background:#07f}', '<i class="b x"></i>', `const b=document.querySelector('i');` + tick(`b.style.opacity=.5+.5*Math.cos(t/1500*2*Math.PI)`)), 1.5],
    'a pale dot': [page(blink(1) + '.x{left:640px;top:360px;width:5px;height:5px;background:#ccc}', '<i class="b x"></i>'), 1],
    'three dots': [page('@keyframes k{0%,60%,to{transform:none}30%{transform:translateY(-6px)}}i{display:inline-block;width:7px;height:7px;margin:2px;border-radius:50%;background:#888;animation:k 1.4s infinite both}i:nth-child(2){animation-delay:-1.2s}i:nth-child(3){animation-delay:-1s}', '<div class="b" style="left:600px;top:350px"><i></i><i></i><i></i></div>'), 1.4],
    'a flash now and then': [page('', '<i class="b" style="left:640px;top:360px;width:12px;height:12px;background:#e33"></i>', `const b=document.querySelector('i');` + tick(`b.style.opacity=t%3000<250?1:0`)), 3],
    'a large faint glow': [page('@keyframes k{50%{background:#14142a}}body{background:#0a0a1a}.x{inset:0;animation:k 4s ease-in-out infinite}', '<i class="b x"></i>'), 4],
    'a large ball and a cursor': [page('@keyframes m{50%{transform:translateX(600px)}}.y{left:100px;top:300px;width:300px;height:300px;background:#e33;animation:m 2s infinite}' + blink(1) + '.x{left:300px;top:200px;width:2px;height:20px;background:#111}', '<i class="b x"></i><i class="b y"></i>'), 2],
    'a small dot on a dark poster': [page(blink(1) + 'div{width:1080px;height:1920px;position:relative;background:#113;color:#fff}.x{left:500px;top:900px;width:10px;height:10px;background:#fff}', '<div><h1>Poster</h1><i class="b x"></i></div>'), 1],
    'a small ball on a long way': [page('@keyframes k{to{transform:translateX(1200px)}}.x{left:20px;top:360px;width:8px;height:8px;border-radius:50%;background:#111;animation:k 4s linear infinite}', '<i class="b x"></i>'), 4],
    'a thin bar that fills': [page('@keyframes k{from{width:0}}.x{left:540px;top:360px;height:4px;width:200px;background:#07f;animation:k 10s linear infinite}', '<i class="b x"></i>'), 10],
    'a large bar that fills': [page('@keyframes k{from{width:0}}.x{left:140px;top:260px;height:200px;width:1000px;background:#07f;animation:k 10s linear infinite}', '<i class="b x"></i>'), 10],
    'typing': [type(40, 100, 6000), 6], 'typing a lot': [type(120, 100, 14000), 14],
    'a small dot on a canvas': [canvas(tick(`x.fillStyle='#fff';x.fillRect(0,0,1280,720);x.fillStyle='#111';x.beginPath();x.arc(640+20*Math.sin(t/1000*Math.PI),360,4,0,7);x.fill()`)), 2],
    'a line that comes slowly': [page('@keyframes k{from{opacity:0}}p{animation:k 2s both}', '<p class="b" style="left:500px;top:340px">Once upon a time</p>'), 2, true],
    'a pale line that comes very slowly': [page('@keyframes k{from{opacity:0}}p{color:#999;animation:k 6s linear both}', '<p class="b" style="left:500px;top:340px">Once upon a time</p>'), 6, true],
    'an entrance of half a second': [page('@keyframes k{from{transform:translateY(30px);opacity:0}}h1{animation:k .5s both}', '<h1 class="b" style="left:500px;top:300px">Welcome</h1>'), 0.5, true],
    // these stand still
    'plain text': [page('', '<h1>Hello</h1><p>Nothing here</p>'), null],
    'a script that only counts': [page('', '<h1>Hello</h1>', `let n=0;setInterval(()=>{document.title=n++;document.body.dataset.n=n},50)`), null],
    'the same drawing again and again': [canvas(tick(`x.fillStyle='#fff';x.fillRect(0,0,1280,720);x.fillStyle='#e33';x.beginPath();x.arc(640,360,100.5,0,7);x.fill();x.font='40px serif';x.fillText('still',100,100)`)), null],
    'noise as from a camera': [canvas(`c.width=426;c.height=240;c.style.width='1280px';x.fillStyle='#fff';x.fillRect(0,0,426,240);x.fillStyle='#357';x.fillRect(100,60,160,100);const d=x.getImageData(0,0,426,240),e=x.createImageData(426,240);` + tick(`for(let i=0;i<d.data.length;i++)e.data[i]=i%4===3?255:d.data[i]+Math.round(Math.random()*6-3);x.putImageData(e,0,0)`)), null],
    'noise in blocks': [canvas(`const g=x.createLinearGradient(0,0,1280,720);g.addColorStop(0,'#246');g.addColorStop(1,'#fd8');` + tick(`x.fillStyle=g;x.fillRect(0,0,1280,720);for(let i=0;i<400;i++){x.fillStyle='rgba('+(Math.random()<.5?'0,0,0':'255,255,255')+',.015)';x.fillRect(Math.floor(Math.random()*160)*8,Math.floor(Math.random()*90)*8,8,8)}`)), null],
    'edges that shimmer': [page('', '<div class="b" style="left:300px;top:200px;width:400px;height:300px;background:#111;border-radius:40px"></div><h1>Hello</h1>', `const b=document.querySelector('div'),h=document.querySelector('h1');` + tick(`b.style.transform='translate('+0.05*Math.sin(t/90)+'px,'+0.05*Math.cos(t/70)+'px)'`)), null],
    'see-through edges that shimmer': [page('body{background:none}', '<div class="b" style="left:300px;top:200px;width:400px;height:300px;background:#111;border-radius:40px"></div>', `const b=document.querySelector('div');` + tick(`b.style.transform='translateX('+0.05*Math.sin(t/90)+'px)'`)), null],
    'moving where nobody sees it': [page('@keyframes k{to{transform:rotate(1turn)}}i{animation:k 1s infinite}', '<h1>Hello</h1><i class="b" style="left:3000px;top:0;width:90px;height:20px;background:#e33"></i><i class="b" style="opacity:0;left:300px;top:300px;width:90px;height:20px;background:#e33"></i>'), null],
  };
})();
// As Firefox does it: what is thinner than a point of the picture is left out, or a whole point wide. For a test in another browser.
globalThis.leaveOutThinThings = () => {
  const P = CanvasRenderingContext2D.prototype, draw = P.drawImage;
  P.drawImage = function (image, ...at) {
    if (!(image instanceof HTMLImageElement) || at.length !== 4 || !(at[2] < image.naturalWidth)) return draw.call(this, image, ...at);
    const c = document.createElement('canvas'), smooth = this.imageSmoothingEnabled; c.width = image.naturalWidth; c.height = image.naturalHeight; draw.call(c.getContext('2d'), image, 0, 0, c.width, c.height); this.imageSmoothingEnabled = false; draw.call(this, c, ...at); this.imageSmoothingEnabled = smooth;
  };
};
