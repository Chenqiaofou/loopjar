"""The film at the top of the README, made with followshot (https://github.com/Chenqiaofou/followshot).

    python3 path/to/followshot.py docs/film.py          the words of README.md
    FILM=zh python3 path/to/followshot.py docs/film.py  the words of README.zh-CN.md
"""
import os, re, sys
from pathlib import Path

from followshot import Film

HERE = Path(__file__).resolve().parent
ZH = 'zh' in sys.argv or os.environ.get('FILM') == 'zh'
W = {
    'tag': 'Animations that move in PowerPoint.', 'drop': 'Drop your animation here', 'short': 'Drop it here', 'pick': 'Choose a file', 'loops': 'Repeats every 6 seconds',
    'where': 'Where is it going?', 'places': ['PowerPoint', 'TikTok, Reels', 'X, LinkedIn', 'A chat'], 'subs': ['plays by itself', 'vertical video', 'video', 'GIF'],
    'making': 'Making your slide', 'saved': 'Saved to your downloads', 'deck': 'My talk.pptx', 'title': 'Meet the team', 'chat': 'Friends', 'say': 'New pet!', 'answer': 'It moves!!',
    'ai': 'Your AI', 'ask': 'Put goldfish.svg into my talk', 'done': 'Done. It is slide 2, and it moves.',
    'p1': 'Drop it in. Your slide moves.', 'p2': 'Pick where it goes.', 'p3': 'Phones and chats, too.', 'p4': 'Or just tell your AI.',
} if not ZH else {
    'tag': '动画放进 PPT，照样会动。', 'drop': '把动画拖到这里', 'short': '拖到这里', 'pick': '选择文件', 'loops': '每 6 秒重复一次',
    'where': '要拿去哪里？', 'places': ['放进 PPT', '发抖音、视频号', '发朋友圈、X', '发到群里'], 'subs': ['放映时自己播', '竖屏视频', '普通视频', '动图'],
    'making': '正在做幻灯片', 'saved': '已存到「下载」', 'deck': '我的分享.pptx', 'title': '认识一下新同事', 'chat': '好朋友', 'say': '我养鱼了！', 'answer': '哇，会动！',
    'ai': '你的 AI', 'ask': '把 goldfish.svg 放进我的 PPT', 'done': '放好了，在第 2 页，会动。',
    'p1': '拖进来，PPT 就会动。', 'p2': '点一下要去的地方。', 'p3': '发抖音、发群里，也会动。', 'p4': '或者直接跟 AI 说一句。',
}
JAR = '<rect x="15" y="4" width="34" height="12" rx="4.5" fill="#2F7CF6"/><path d="M18 18h28c0 6 11 8 11 18v15c0 7-5 11-11 11H18c-6 0-11-4-11-11V36c0-10 11-12 11-18Z" fill="#8FD6F8"/><path d="M24 43c5-9 18-9 23 0-5 9-18 9-23 0Zm1 0-10-8v16Z" fill="#FF7A33"/>'

f = Film('loopjar', W['tag'], accent=('#0071E3', '#2997FF'), logo=JAR, lang='zh' if ZH else 'en')

# the goldfish itself, moving, as often as it is needed
SVG = (HERE / 'goldfish.svg').read_text(encoding='utf-8')
STYLE, BODY = re.search(r'<style>(.*?)</style>', SVG, re.S)[1].strip(), re.search(r'</style>\s*(.*)</svg>', SVG, re.S)[1]
NAMES = re.findall(r'@keyframes (\w+)', STYLE)
for n in NAMES: STYLE = re.sub(rf'(@keyframes |animation:){n}\b', rf'\1gf-{n}', STYLE)
for c in ('swim', 'turn', 'tilt', 'tail', 'fin', 'lid', 'wave', 'back', 'weed', 'bub'): STYLE = re.sub(rf'\.{c}\b(?=[{{.])', f'.gf-{c}', STYLE)
BODY = re.sub(r'class="([\w ]+)"', lambda m: 'class="' + ' '.join(c if c == 'b' else 'gf-' + c for c in m[1].split()) + '"', BODY)
made = 0


def fish(on, x, y, w, h, r=10, tall=False):
    global made
    made += 1; k = f'f{made}'
    body = re.sub(r'id="(\w+)"', rf'id="{k}\1"', BODY); body = re.sub(r'url\(#(\w+)\)', rf'url(#{k}\1)', body)
    view = '0 0 640 400'
    if tall:  # the same picture on a phone: sky above, table below
        wide = 420; side = wide * h / w; top = (side - 400) / 2; view = f'{320 - wide / 2:.0f} {-top:.0f} {wide} {side:.0f}'
        body = f'<rect y="{-top:.0f}" width="640" height="{top + 300:.0f}" fill="#FFF1E2"/><rect y="296" width="640" height="{top + 110:.0f}" fill="#FBD9BB"/>' + body
    style = f'<style>{STYLE}</style>' if made == 1 else ''
    return on.add(x, y, w, h, f'{style}<clipPath id="{k}r"><rect width="{w}" height="{h}" rx="{r}"/></clipPath><g clip-path="url(#{k}r)"><svg width="{w}" height="{h}" viewBox="{view}">{body}</svg></g>')


def jar(on, x, y):
    lid = on.rect(x + 18, y, 52, 15, 5, fill='accent')
    on.path(x, y + 20, 'M24 0H64C64 8 82 11 82 27V52C82 62 76 68 67 68H21C12 68 6 62 6 52V27C6 11 24 8 24 0Z', fill='soft', stroke='accent', thick=3, w=88, h=68)
    on.path(x + 30, y + 44, 'M14 0V22M4 12L14 22L24 12', stroke='accent', thick=3.6, w=28, h=24)
    return lid


def drop_here(on, x, y, w, h, words, size=18, button=False):
    zone = on.add(x, y, w, h)
    zone.rect(0, 0, w, h, 18, fill='panel', stroke='line', thick=1.5)
    zone.path(12, 12, f'M14 0H{w - 38}Q{w - 24} 0 {w - 24} 14V{h - 38}Q{w - 24} {h - 24} {w - 38} {h - 24}H14Q0 {h - 24} 0 {h - 38}V14Q0 0 14 0Z', stroke='line', thick=1.5, w=w - 24, h=h - 24)
    top = 52 if button else (h - 134) / 2
    jar(zone, w / 2 - 44, top)
    zone.text(w / 2, top + 132, words, size, weight=600, align='center')
    return zone


def my_deck(x, y, w, h, side=0):
    deck = f.window(x, y, w, h, W['deck'], **(dict(side=side) if side else {}))
    left = side + 18 if side else 18
    slide = deck.card(left, 54, w - left - 18, h - 72, 10)
    return deck, slide, w - left - 18, h - 72


# 1. The one thing to remember: a file goes in, and the slide moves
zone = drop_here(f, 6, 6, 246, 238, W['short'])
deck, slide, sw, sh = my_deck(282, 6, 500, 388)
slide.text(28, 50, W['title'], 25, weight=700)
slide.lines(30, 92, [112, 90, 118, 84, 104, 70], gap=34)
hole = slide.add(176, 78, 262, 214)
hole.path(0, 0, 'M16 0H246Q262 0 262 16V198Q262 214 246 214H16Q0 214 0 198V16Q0 0 16 0Z', stroke='line', thick=2, w=262, h=214); hole.icon(113, 89, 'play', 36, 'line')
paper = f.add(68, 262, 124, 132)
paper.rect(0, 0, 124, 100, 12, fill='panel', stroke='line', thick=1.5)
fish(paper, 8, 12, 108, 76, 8)
paper.text(62, 122, 'goldfish.svg', 14, weight=500, align='center')
moves = slide.add(176, 78, 262, 214); fish(moves, 0, 0, 262, 214, 14)

f.wait(.5)  # the title is short: the best comes first
f.page(W['p1'])
f.drag(paper, 0, -176, time=.8, see=(0, 0, 790, 400))
paper.hide(); hole.hide(); moves.show('pop')
f.look((330, 40, 450, 340))
f.wait(1.9)

# 2. How: one click
f.page(W['p2'])
f.look((0, 0, 790, 400))
zone.hide(); deck.hide()
web = f.browser(75, 0, 640, 400, 'loopjar')
stage = web.add(178, 58, 284, 178); fish(stage, 0, 0, 284, 178, 14)
row = web.add(32, 258, 576, 112)
cards = []
for i, (name, sub) in enumerate(zip(W['places'], W['subs'])):
    c = row.card(i * 146, 0, 138, 104, 14); cards.append(c)
    c.icon(14, 13, ['play', 'video', 'upload', 'message'][i], 26, 'accent'); c.text(14, 64, name, 15.5 if ZH else 17, weight=600); c.text(14, 86, sub, 14, 'sub')
web.show('rise', delay=.1)
f.wait(.7)
near = (97, 190, 596, 206)
f.click(cards[0], see=near)
row.hide(delay=.25)
job = web.card(32, 264, 576, 92, 14); job.text(20, 34, W['making'], 16, weight=600); bar = job.progress(20, 58, 536)
job.show('rise', delay=.35)
bar.fill.to(wide=1, time=1, delay=.5)
f.wait(1.7)
done = web.card(32, 264, 576, 92, 14); done.circle(48, 46, 19, 'green'); done.icon(37, 35, 'check', 22, 'white')
done.text(84, 41, W['saved'], 17, weight=600); done.text(84, 65, 'goldfish.pptx', 15, 'sub')
job.hide(); done.show('rise')
f.wait(.4)
f.point(done, at=(.965, .97), see=near)  # out of the way of what comes next
f.wait(.4)

# 3. Everywhere else
f.page(W['p3'])
f.look((0, 0, 790, 400))
web.hide()
hand = f.add(110, 0, 196, 400); screen = hand.phone(0, 0, 196, 400); fish(screen, 0, 0, screen.w, screen.h, 26, tall=True)
for i, n in enumerate(('heart', 'message', 'send')): screen.icon(screen.w - 38, 214 + i * 42, n, 25, '#6B4226')
screen.text(14, screen.h - 44, '@goldfish', 15, '#6B4226', weight=600); screen.rect(14, screen.h - 34, 96, 7, 3.5, fill='#C98F66')
chat = f.window(350, 14, 340, 372, W['chat'])
chat.bubble(18, 58, W['say'], size=18)
fish(chat, 18, 110, 250, 156, 16)
reply = chat.bubble(322, 288, W['answer'], mine=True, size=20)
hand.show('rise', delay=.15); chat.show('rise', delay=.35); reply.show('pop', delay=1.2)
f.wait(2.7)

# 4. Without the page
f.page(W['p4'])
hand.hide(); chat.hide()
ai = f.window(125, 6, 540, 388, W['ai'])
ask = ai.bubble(518, 60, W['ask'], mine=True, size=19, limit=420)
said = ai.bubble(20, 116, W['done'], size=19, limit=420)
file = ai.card(20, 178, 330, 190, 14)
fish(file, 12, 12, 200, 125, 10)
file.lines(228, 34, [70, 84, 60, 76], gap=26)
file.text(14, 170, W['deck'], 16, weight=600)
ai.show('rise', delay=.1); ask.show('pop', delay=.3); said.show('pop', delay=1.2); file.show('rise', delay=1.4)
f.wait(3.4)

f.save(HERE / ('film-zh' if ZH else 'film'))
