// Pages that move when they are scrolled, the ways people and AIs write them, and pages that wait for somebody. Read by
// tests/in-page.js in every browser. The libraries are not here: these do the same as AOS, WOW and ScrollTrigger, in a few lines.
globalThis.scrollPages = (() => {
  const page = (css, body, script = '') => `<!doctype html><html><head><title>x</title><style>*{box-sizing:border-box}body{margin:0;font:28px sans-serif;color:#111;background:#fff}section{height:720px;padding:120px;position:relative}.card{width:600px;height:360px;background:#07f;color:#fff;padding:40px}${css}</style></head><body>${body}${script ? `<script>${script}</script>` : ''}</body></html>`;
  const four = (attribute = 'class="card reveal"') => [1, 2, 3, 4].map(n => `<section><div ${attribute} id="c${n}">Part ${n}</div></section>`).join(''), hidden = '.reveal{opacity:0;transform:translateY(80px);transition:opacity .6s,transform .6s}.on{opacity:1;transform:none}';
  const io = (more = '') => `const io=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){e.target.classList.add('on');io.unobserve(e.target)}}),{threshold:.2${more}});document.querySelectorAll('.reveal').forEach(e=>io.observe(e))`;
  // want: 'down' the whole page goes by, 'once' and 'every' the first screen. shows: things that have to be there when they pass
  return {
    'IntersectionObserver adds a class': { page: page(hidden, four(), io()), want: 'down', shows: 4 },
    'IntersectionObserver, all in one box': { page: page(hidden + '#root{min-height:100vh}', `<div id="root">${four()}</div>`, io(`,rootMargin:'0px 0px -50px 0px'`)), want: 'down', shows: 4 },
    'animation-timeline: view()': { page: page('@keyframes in{from{opacity:0;transform:translateY(80px)}to{opacity:1;transform:none}}.reveal{animation:in linear both;animation-timeline:view();animation-range:entry 0% cover 40%}', four()), want: 'down', shows: 4, css: 'animation-timeline: view()' },
    'animation-timeline: scroll()': { page: page('@keyframes w{from{transform:scaleX(0)}to{transform:scaleX(1)}}#bar{position:fixed;left:0;top:0;width:100%;height:12px;background:#e33;transform-origin:0 0;animation:w linear both;animation-timeline:scroll()}', `<div id="bar"></div>${four('class="card"')}`), want: 'down', css: 'animation-timeline: scroll()', bar: true },
    'as AOS does it': { page: page('[data-aos]{opacity:0;transform:translateY(80px);transition:opacity .6s,transform .6s}.aos-animate{opacity:1;transform:none}', four('class="card" data-aos="fade-up"'), `document.addEventListener('DOMContentLoaded',()=>{const list=[...document.querySelectorAll('[data-aos]')].map(e=>{let y=0;for(let p=e;p;p=p.offsetParent)y+=p.offsetTop;return{e,at:y-innerHeight+120}});let last=0;const go=()=>list.forEach(x=>x.e.classList.toggle('aos-animate',pageYOffset>=x.at));go();addEventListener('scroll',()=>{const n=Date.now();if(n-last<99)return;last=n;go()})})`), want: 'down', shows: 4 },
    'as WOW does it': { page: page('@keyframes up{from{opacity:0;transform:translateY(80px)}}.wow{visibility:hidden}.animated{animation:up .6s both}', four('class="card wow"'), `let moved=true;const boxes=[...document.querySelectorAll('.wow')];window.onscroll=()=>{moved=true};setInterval(()=>{if(!moved)return;moved=false;for(const b of boxes)if(!b.done&&b.getBoundingClientRect().top<innerHeight-80){b.done=1;b.style.visibility='visible';b.classList.add('animated')}},50)`), want: 'down', shows: 4 },
    'as ScrollTrigger does it': { page: page('', four('class="card"'), `const cards=[...document.querySelectorAll('.card')];let y=-1;requestAnimationFrame(function f(){if(scrollY!==y){y=scrollY;for(const c of cards){const p=Math.max(0,Math.min(1,(innerHeight-c.parentNode.getBoundingClientRect().top)/500));c.style.opacity=p;c.style.transform='translateX('+(1-p)*300+'px)'}}requestAnimationFrame(f)})`), want: 'down', shows: 4 },
    'a part that is held while the page goes on': { page: page('.long{height:2160px;padding:0}.held{position:sticky;top:0;height:720px;background:#113;color:#fff}.held i{position:absolute;left:100px;top:300px;width:120px;height:120px;background:#fd0}header{position:fixed;left:0;top:0;width:100%;height:60px;background:#e33}', `<header>x</header><section><div class="card">Part 1</div></section><section class="long"><div class="held"><i></i></div></section><section><div class="card">Part 3</div></section>`, `addEventListener('scroll',()=>{const p=Math.max(0,Math.min(1,(scrollY-720)/1440));document.querySelector('i').style.transform='translateX('+p*900+'px)'})`), want: 'down', held: true },
    'the page is in a box that scrolls': { page: page(hidden + 'html,body{height:100%;overflow:hidden}main{height:100vh;overflow-y:scroll;scroll-snap-type:y mandatory}section{height:100vh;scroll-snap-align:start}', `<main>${four()}</main>`, io()), want: 'down', shows: 4 },
    'an entrance on one screen': { page: page(hidden, '<section><div class="card reveal" id="c1">Hello</div></section>', io()), want: 'once', seconds: 0.6 },
    'an entrance, then something that goes on': { page: page(hidden + '@keyframes f{50%{transform:translateY(40px)}}#c2{position:absolute;left:800px;top:120px;width:200px;height:200px;background:#e33;animation:f 2s infinite}.reveal{transition-duration:1.4s}', '<section><div class="card reveal" id="c1">Hello</div><div id="c2"></div></section>', io()), want: 'every', seconds: 4 },
    'a long page that moves only at the top': { page: page('@keyframes f{50%{transform:translateX(500px)}}#c1{animation:f 2s infinite}', four('class="card"'), '1'), want: 'every', seconds: 2, long: true },
    'the same without a script': { page: page('@keyframes f{50%{transform:translateX(500px)}}#c1{animation:f 2s infinite}', four('class="card"')), want: 'every', seconds: 2, long: true },
    'a long page where nothing moves': { page: page('', four('class="card"'), '1'), want: 'still', long: true },
    'a canvas that asks how large it is': { page: page('canvas{width:100%;height:700px;display:block}', '<canvas></canvas>', `const c=document.querySelector('canvas');let known=false;new ResizeObserver(()=>{c.width=innerWidth;c.height=700;known=true}).observe(c);requestAnimationFrame(function f(t){requestAnimationFrame(f);if(!known)return;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.fillStyle='#e33';x.fillRect(400+300*Math.sin(t/1000*Math.PI),200,200,200)})`), want: 'every', seconds: 2 },
    'it waits for a click': { page: page('.on{transform:translateX(400px);transition:1s}', '<section><button class="card">Go</button></section>', `document.querySelector('button').addEventListener('click',e=>e.target.classList.add('on'))`), want: 'still', why: 'click' },
    'it waits for the mouse': { page: page('.card{transition:1s}.card:hover{transform:scale(1.2)}', '<section><div class="card">Here</div></section>', '1'), want: 'still', why: 'mouse' },
    'it waits for the mouse, without a script': { page: page('.card{transition:1s}.card:hover{transform:scale(1.2)}', '<section><div class="card">Here</div></section>'), want: 'still', why: 'mouse' },
    'it has a wheel of its own': { page: page('html,body{height:100%;overflow:hidden}#all{transition:transform .8s}', `<div id="all">${four('class="card"')}</div>`, `let n=0;addEventListener('wheel',e=>{n=Math.max(0,Math.min(3,n+Math.sign(e.deltaY)));document.querySelector('#all').style.transform='translateY('+-720*n+'px)'})`), want: 'still', why: 'wheel' },
    'its script fails': { page: page(hidden, '<section><div class="card">Hello</div></section>', `document.querySelector('#nobody').classList.add('on')`), want: 'still', why: 'error' },
    'just a picture': { page: page('', '<section><div class="card">Hello</div></section>', '1'), want: 'still', why: '' },
  };
})();
// Ways to write animation-timeline. Each is held against the same page in a real frame of the browser that is really scrolled.
globalThis.scrollWays = {
  'view()': '.r{animation:in linear both;animation-timeline:view()}',
  'entry': '.r{animation:in linear both;animation-timeline:view();animation-range:entry}',
  'entry 25% cover 50%': '.r{animation:in linear both;animation-timeline:view();animation-range:entry 25% cover 50%}',
  'contain': '.r{animation:in linear both;animation-timeline:view();animation-range:contain}',
  'exit': '.r{animation:in linear forwards;animation-timeline:view();animation-range:exit 0% exit 100%}',
  'crossing': '.r{animation:in linear both;animation-timeline:view();animation-range:entry-crossing 10% exit-crossing 50%}',
  'px': '.r{animation:in linear both;animation-timeline:view();animation-range:100px calc(50% + 20px)}',
  'inset': '.r{animation:in linear both;animation-timeline:view(block 20% 10%)}',
  'named view': 'section{view-timeline:--s block}.r{animation:in linear both;animation-timeline:--s}',
  'named scroll': 'html{scroll-timeline:--p}.r{animation:in ease-in both;animation-timeline:--p;animation-range:10% 60%}',
  'no fill': '.r{animation:in linear;animation-timeline:view();animation-range:entry}',
  'big': '.r{height:900px;animation:in linear both;animation-timeline:view();animation-range:contain}',
  'alternate': '.r{animation:in linear 2 alternate both;animation-timeline:view()}',
  'shut above': 'section{overflow:hidden}.r{animation:in linear both;animation-timeline:view()}',
};
