#!/usr/bin/env python3
"""Turns an animated SVG or HTML file into a PowerPoint slide, a video or a GIF. Python 3.9, standard library only.

    loopjar.py rocket.svg                           a .pptx with one slide that plays by itself
    loopjar.py rocket.svg --into talk.pptx          the same slide, in a copy of that deck
    loopjar.py rocket.html --for tiktok             slide, video, tiktok, post, chat; several with commas

It draws every picture in the Chrome or Edge of this computer, without a window and without the internet, then plays the
finished file and holds it against the animation. What it says is meant for the agent that called it: what was made,
what to look at, and what to do next.
"""
import argparse
import base64
import hashlib
import json
import os
import re
import shlex
import shutil
import sys
import tempfile
import time
import zipfile
from pathlib import Path

sys.dont_write_bytecode = True
import browser
import deck
from whole import Whole

HERE = Path(__file__).resolve().parent
PLACES = dict(slide='slide', ppt='slide', pptx='slide', powerpoint='slide', keynote='slide', wps='slide', tiktok='tall', reels='tall', shorts='tall', douyin='tall', tall='tall', upright='tall',
              post='post', video='post', mp4='post', x='post', linkedin='post', youtube='post', chat='chat', gif='chat', wechat='chat', slack='chat')
WHAT = dict(slide='one PowerPoint slide', tall='an upright video for TikTok, Reels and Shorts', post='a video', chat='a GIF for a chat, never over 5 MB')

# word from the core -> (what is wrong, what the agent can do about it)
TROUBLE = {
    'no-svg': ('this is not an animated SVG or HTML file', 'Look for the .svg or .html file of the animation. A React, Vue or Lottie animation has to be written out as one HTML or SVG file first.'),
    'broken': ('this file is damaged: the browser cannot read it', 'Check that every tag is closed and that the file is complete. Mend it if it is your own, then run the same command.'),
    'empty': ('the file is empty', 'Check that the animation was saved.'),
    'blank': ('it opens, but there is nothing to see', 'Something it needs may be missing, or its script failed. Mend it, then run the same command.'),
    'still': ('nothing in it moves by itself', 'If a click, the mouse or scrolling starts it, make a copy that starts by itself as soon as it is opened, then run the same command with the copy. If it is a plain picture, put the picture itself into the slide.'),
    'still-click': ('nothing in it moves by itself: it seems to wait for a click', 'Make a copy that starts by itself as soon as it is opened, then run the same command with the copy.'),
    'still-mouse': ('nothing in it moves by itself: it seems to wait for the mouse', 'Make a copy that starts by itself as soon as it is opened, then run the same command with the copy.'),
    'still-wheel': ('nothing in it moves by itself: it turns its pages itself, and only for a real mouse wheel or finger', 'Make a copy in which a timer turns the pages, then run the same command with the copy.'),
    'still-error': ('nothing in it moves, because its script stops with an error', 'Mend the error, then run the same command.'),
    'still-styles': ('nothing in it moves. What makes it move may be a style sheet on the internet, and loopjar never goes online', 'Save the style sheet next to the file and point the <link> at it. Then run the same command.'),
    'still-browser': ('it moves when it is scrolled, in a way this browser does not know yet (animation-timeline)', 'Tell the user that it needs a newer Chrome or Edge.'),
    'still-inside': ('what moves in it is a GIF or a video, and those do not come along', 'Put that GIF or video into the slide as it is.'),
    'still-long': ('nothing in it moves, not even when it is scrolled', 'It is longer than one screen. If the page itself should go by from top to bottom, run the same command with --whole. If something should move by itself, make a copy that does.'),
    'library': ('it needs a script from the internet, and loopjar never goes online', 'Put the library next to the file (from node_modules, or a copy the user agrees to download), and point the <script src> at it. Then run the same command.'),
    'stuck': ('it never comes to rest, so it was stopped', 'Look for a loop without an end in its script.'),
    'left': ('the page goes to another address by itself', 'Make a copy with only the animation, without the line that changes the address or loads the page again. Then run the same command with the copy.'),
    'memory': ('the computer ran out of memory', 'Try --seconds with a smaller number.'),
    'oops': ('something went wrong inside loopjar', 'Run it once more. If it fails again, tell the user and give them the line above.'),
}
NOTES = {
    'fonts': 'Its font is on the internet, so other letters were used. To mend it: save the font next to the file and use that in @font-face.',
    'pictures': 'Some of its pictures are on the internet and are missing. To mend it: save them next to the file.',
    'styles': 'Part of its style is on the internet and is missing. To mend it: save the style sheet next to the file.',
    'videos': 'A video inside the animation was left out.',
    'frames': 'A page inside the page was left out.',
    'script': 'It is an SVG with a script, and the script was left out. Check in the picture that everything moves.',
}


# ---------------------------------------------------------------- words, paths and commands

def plain_output():
    """An old Windows terminal cannot write every letter. Write what it can instead of stopping."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, 'reconfigure'): stream.reconfigure(encoding='utf-8' if os.name != 'nt' or (stream.encoding or '').lower().replace('-', '') == 'utf8' else 'ascii', errors='backslashreplace')


def full(path): return Path(os.path.abspath(path)).resolve()  # resolve() alone: Python 3.9 on Windows leaves a folder that is not there yet as it was typed


def shown(path):
    path, here = full(path), Path.cwd().resolve()
    return path.relative_to(here).as_posix() if here in path.parents else path.as_posix()


def word(s, windows=os.name == 'nt'):
    s = str(s)
    if not windows: return shlex.quote(s)
    return s if re.fullmatch(r'[\w@%+=:,./\\~-]+', s) else f'"{s}"'


def python():
    for name in ('python3', 'python'):
        found = shutil.which(name)
        try:
            if found and (os.path.samefile(found, sys.executable) or found == '/usr/bin/python3'): return name
        except OSError: pass
    if os.name == 'nt' and shutil.which('py'): return 'py -3'
    return ('& ' if os.name == 'nt' and ' ' in sys.executable else '') + word(sys.executable)


def command(*rest): return ' '.join([python(), word(shown(HERE / 'loopjar.py'))] + [word(r) for r in rest])
def cannot(e): return f'{shown(e.filename) if e.filename else "a file"} cannot be read or written ({e.strerror or type(e).__name__})'
def size(n): return f'{n / 1e6:.1f} MB' if n >= 1e6 else f'{max(1, round(n / 1e3))} KB'
def length(s): return f'{s:.1f}'.rstrip('0').rstrip('.') + ' s'


MADE = Path(tempfile.gettempdir()) / 'loopjar-made'  # one small file for each draft, so that commands that run at the same time do not lose what the others wrote


def entry(path): return MADE / (hashlib.sha256(str(path).encode('utf-8', 'surrogatepass')).hexdigest()[:32] + '.json')
def mark(path, source): return [str(path), str(source), path.stat().st_size, path.stat().st_mtime_ns]


def is_ours(path, source):
    try: return json.loads(entry(path).read_text(encoding='utf-8')) == mark(path, source)
    except (OSError, ValueError): return False


def is_open(path):
    """In PowerPoint, which puts a ~$ file next to it, or in a player. Windows does not let others write to such a file."""
    if path.with_name('~$' + path.name).exists() or not os.access(path, os.W_OK): return True
    for wait in (.1, .2, .4, .8, 0):  # a virus scanner lets go in a moment, a program that shows the file does not
        try:
            with open(path, 'r+b'): return False
        except OSError: time.sleep(wait)
    return True


def another(path, taken=Path.exists):
    n, out = 1, path
    while taken(out): n += 1; out = path.with_name(f'{path.stem}-{n}{path.suffix}')
    return out


def free(path, source):
    """Never over something that is there: rocket.pptx, rocket-2.pptx, ... Only a draft that an earlier run made from the
    same animation, and that nobody has touched since or is looking at, is replaced."""
    def taken(out):
        if not out.exists(): return False
        if not is_ours(out, source): return True
        if is_open(out): print(f'  note: {shown(out)} is open in another program or write-protected, so it stays as it is'); return True
        return False
    return another(path, taken)


def remember(path, source):
    try:
        MADE.mkdir(exist_ok=True)
        entry(path).write_text(json.dumps(mark(path, source)), encoding='utf-8')
    except OSError: pass  # then the next one gets a number


# ---------------------------------------------------------------- one animation

class Stop(Exception):
    def __init__(self, what, do='', code=1): super().__init__(what); self.what, self.do, self.code = what, do, code


def read(path):
    if not path.is_file(): raise Stop(f'there is no file {shown(path)}', 'Check the path.')
    data = path.read_bytes()
    if len(data) > 40e6: raise Stop(f'{path.name} is {size(len(data))}. More than 40 MB is too much')
    if data[:2] == b'\x1f\x8b':
        import gzip
        data = gzip.decompress(data)
    if re.match(rb'\x89PNG|\xff\xd8\xff|GIF8|%PDF|RIFF|PK\x03\x04|\x00\x00\x00.ftyp', data): raise Stop(f'{path.name} is not an SVG or HTML file', 'If it is a GIF or a video already, it can go into the slide as it is.')
    if data[:2] in (b'\xff\xfe', b'\xfe\xff'): text = data.decode('utf-16', 'replace')
    else:
        try: text = data.decode('utf-8')
        except UnicodeDecodeError: text = data.decode('gb18030', 'replace')
    if re.match(r'\s*\{', text) and '"layers"' in text: raise Stop(f'{path.name} is a Lottie file. loopjar cannot open those', 'Write it out as an animated SVG first, or make a page with lottie-web next to it.')
    text = text.lstrip('\ufeff')
    whole = Whole(path)
    return whole.html(text), whole


def ask(tab, call, wait):
    got = tab.js(call, wait=wait)
    if isinstance(got, dict) and got.get('trouble'):
        what, do = TROUBLE.get(f'{got["trouble"]}-{got.get("why")}') or TROUBLE.get(got['trouble'], TROUBLE['oops'])
        more = [m for m in [got.get('detail') if got['trouble'] in ('library', 'oops', 'memory') else ''] + (got.get('errors') or []) if m]
        raise Stop(what + (':\n  ' + '\n  '.join(m[:200] for m in more) if more else ''), do)
    return got


def fetch(tab, i, total, out):
    step = 6 * 1024 * 1024
    with open(out, 'wb') as f:
        for at in range(0, total, step): f.write(base64.b64decode(tab.js(f'bench.piece({i},{at},{at + step})', wait=60)))


def sheet(tab, name, scratch):
    """Plays the finished file, holds it against the animation, and saves six moments of it."""
    got = tab.js('bench.look()', wait=600)
    if got.get('trouble'): return None, f'NOT CHECKED: the finished file could not be played here ({got.get("detail")}). Open it before you say that it works.'
    if not got['seen']: return None, 'NOT CHECKED: this browser cannot play the finished file. Say so to the user.'
    picture = another(scratch / f'{name}.png')
    picture.write_bytes(base64.b64decode(got['sheet']))
    if got['apart'] > 9: return picture, f'LOOK CLOSELY: the finished file differs from the animation (by {got["apart"]:.0f} of 255).'
    return picture, 'at ' + ', '.join(f'{t:.1f}' for t in got['times']) + ' s'


def make(tab, path, places, a, scratch):
    text, whole = read(path)
    for at in range(0, len(text), 4_000_000): tab.js(f'bench.put({json.dumps(text[at:at + 4_000_000])})')
    film = ask(tab, f'bench.open({json.dumps(dict(dark=a.dark, seconds=a.seconds, ground=a.background, part=a.part))})', 180)
    about = f'{film["width"]:.0f}x{film["height"]:.0f}, ' + (f'scrolled down the whole page once ({film["screens"]:.1f} screens), {length(film["seconds"])}' if film.get('part') == 'whole' else f'{length(film["seconds"])} long' if film['unsure'] else f'repeats every {length(film["seconds"])}' if film['loops'] else f'plays once, {length(film["seconds"])}')
    print(f'{shown(path)}: {about}')
    out, stem = full(a.out) if a.out else path.resolve().parent, re.sub(r'[\\/:*?"<>|\x00-\x1f]', ' ', path.stem).strip() or 'animation'
    out.mkdir(parents=True, exist_ok=True)
    results = []
    for place in places:
        made = ask(tab, f'bench.make({json.dumps(place)},{json.dumps(stem)})', 1200)
        for i, f in enumerate(made['files']):
            if place == 'slide' and i: continue  # the video alone: only on demand
            end = {'slide': '.pptx', 'tall': '-upright.mp4', 'post': '.mp4', 'chat': '.gif'}[place]
            inside = bool(a.into) and place == 'slide'
            target = another(scratch / (stem + end)) if inside else free(out / (stem + end), path.resolve())
            fetch(tab, i, f['size'], target)
            if not inside: remember(target, path.resolve())
            picture, said = sheet(tab, stem + '-' + dict(slide='slide', tall='tiktok', post='post', chat='chat')[place], scratch)
            results.append(dict(shape=made['width'] / made['height'], place=place, path=target, name=stem + end, picture=picture, source=path.resolve()))
            print(f'  made {"the slide" if inside else shown(target)}: {WHAT[place]}, {made["width"]}x{made["height"]}, {length(made["seconds"])}, {size(f["size"])}')
            if picture: print(f'    {"played, and it matches the animation. " if said.startswith("at ") else said + " "}Look at it: {picture.as_posix()}' + (f' (six moments, {said})' if said.startswith('at ') else ''))
            else: print('    ' + said)
    for n in film['notes']:
        if n in NOTES: print('  note: ' + NOTES[n])
    if whole.missing: print('  note: not found next to the file, so it is missing: ' + ', '.join(json.dumps(m, ensure_ascii=False) for m in dict.fromkeys(whole.missing)))
    if film['errors']: print('  note: its script reported: ' + '; '.join(json.dumps(e, ensure_ascii=False) for e in film['errors']))
    if film.get('part') == 'top': print(f'  note: only the first screen of this page, which is {film["screens"]:.1f} screens long. All of it, from top to bottom: --whole')
    if film.get('part') == 'whole' and not a.part: print('  note: it moves when it is scrolled, so all of it goes by. Only its first screen: --top')
    if film['unsure']: print('  note: it never starts again by itself, so it was cut after 10 s. Another length: --seconds 20')
    if film['theme'] and not a.dark: print('  note: it also has a dark look: --dark')
    if film['seeThrough'] and not a.background: print(f'  note: it has no background of its own, so it stands on #{film["ground"]}. Another colour, such as that of the slides: --background 1A2B3C')
    return results


def main():
    plain_output()
    p = argparse.ArgumentParser(prog='loopjar.py', description='Turns an animated SVG or HTML file into a PowerPoint slide, a video or a GIF.')
    p.add_argument('files', nargs='+', metavar='animation', help='.svg or .html files')
    p.add_argument('--for', dest='places', default='slide', metavar='WHERE', help='slide (default), tiktok, post, chat. Several: slide,chat')
    p.add_argument('--into', metavar='DECK.pptx', help='put the slide into a copy of this deck')
    p.add_argument('--after', type=int, metavar='N', help='with --into: after slide N. Without it: at the end')
    p.add_argument('--out', metavar='FOLDER', help='where the files go. Without it: next to the animation')
    p.add_argument('--seconds', type=float, help='how long, for animations made by a script that never repeat')
    p.add_argument('--whole', dest='part', action='store_const', const='whole', help='a page longer than a screen: all of it, from top to bottom. By itself if it moves when it is scrolled')
    p.add_argument('--top', dest='part', action='store_const', const='top', help='a page longer than a screen: only the first screen')
    p.add_argument('--dark', action='store_true', help='the dark look, if the file has two')
    p.add_argument('--background', metavar='RRGGBB', help='the colour behind a see-through animation')
    a = p.parse_args()
    places = []
    for w in a.places.lower().replace(' ', '').split(','):
        if w not in PLACES: p.error(f'--for {w}: use slide, tiktok, post or chat')
        if PLACES[w] not in places: places.append(PLACES[w])
    if a.into and 'slide' not in places: places.insert(0, 'slide')
    if a.after is not None and not a.into: p.error('--after goes with --into')
    if a.seconds is not None and not .5 <= a.seconds <= 120: p.error('--seconds: between 0.5 and 120')
    if a.background:
        a.background = a.background.lstrip('#').upper()
        if re.fullmatch('[0-9A-F]{3}', a.background): a.background = ''.join(c * 2 for c in a.background)
        if not re.fullmatch('[0-9A-F]{6}', a.background): p.error('--background: a colour such as 1A2B3C')
    if a.into and not Path(a.into).is_file(): p.error(f'--into: there is no file {a.into}')

    scratch, results, failed = Path(tempfile.mkdtemp(prefix='loopjar-look-')), [], 0
    for days, kind in ((1, 'loopjar-look-*'), (90, 'loopjar-made/*.json')):  # pictures of yesterday, drafts nobody works on any more
        for old in Path(tempfile.gettempdir()).glob(kind):
            try:
                if time.time() - old.stat().st_mtime > days * 86400: old.unlink() if old.suffix else shutil.rmtree(old, ignore_errors=True)
            except OSError: pass
    try:
        with browser.Browser() as b:
            tab = browser.Tab(b)
            tab.open((HERE / 'bench.html').as_uri())
            for f in a.files:
                try: results += make(tab, Path(f).expanduser(), places, a, scratch)
                except (Stop, OSError) as e:
                    if isinstance(e, OSError): e = Stop(cannot(e), 'Is it open in another program, or is the folder read-only? --out FOLDER puts the files elsewhere.')
                    failed += 1
                    print(f'{f}: {e.what}' + (f'\n  {e.do}' if e.do else ''))
    except browser.NotSeen as e:
        print(f'Nothing was made: {e}.\nSuggested next step: tell the user that loopjar needs Chrome or Edge, and that the page https://chenqiaofou.github.io/loopjar/ does the same in any browser.')
        return 3
    except browser.Gone as e:
        print(f'The browser stopped in the middle: {e}\nSuggested next step: run the same command once more.')
        return 3

    slides = [r for r in results if r['place'] == 'slide']
    if a.into and slides:
        base, at = Path(a.into).expanduser().resolve(), a.after
        folder = full(a.out) if a.out else base.parent
        if base.with_name('~$' + base.name).exists(): print(f'  note: {base.name} is open in PowerPoint. What is not saved there yet is not in the copy')
        try:
            now = base
            for r in slides:
                step = another(scratch / 'step.pptx')
                number, many, shape = deck.insert(now, r['path'], step, at)
                at, now = (number if at is not None else None), step
                print(f'  put into the deck: slide {number} of {many}')
            target = free(folder / f'{base.stem}-with-{Path(slides[0]["name"]).stem}.pptx', base)
            shutil.copyfile(now, target)
        except (deck.NotADeck, zipfile.BadZipFile, OSError) as e:
            failed += 1
            print(f'{a.into}: {cannot(e) + ". If it is open in PowerPoint, close it there and run the same command" if isinstance(e, OSError) else e}.')
            alone = []
            for r in slides:
                try:
                    to = free(folder / r['name'], r['source'])
                    r['path'] = Path(shutil.copyfile(r['path'], to))
                    alone.append(shown(to))
                except OSError as e: print(f'  {cannot(e)}. --out FOLDER puts the files elsewhere')  # then it stays where it was made
            if alone: print(f'  The slide by itself is ready: {", ".join(alone)}')
        else:
            remember(target, base)
            print(f'  made {shown(target)}: a copy of {base.name} with the new slide{"s" if len(slides) > 1 else ""}. {base.name} itself was not touched')
            wide = [r for r in slides if abs(r['shape'] / shape - 1) > .03]
            if wide: print(f'  note: the slides of this deck are {"4:3" if abs(shape - 4 / 3) < .01 else "16:9" if abs(shape - 16 / 9) < .01 else f"{shape:.2f}:1"}, the animation is not, so there is room around it. An animation of {round(1080 * shape)}x1080 fills them')
            for r in slides: r['path'] = target
            for f in scratch.glob('*.pptx'):
                try: f.unlink()
                except OSError: pass  # a virus scanner still reads it: the folder goes in a day

    if not any(r['picture'] for r in results): shutil.rmtree(scratch, ignore_errors=True)
    if results:
        print('\nSuggested next step: ' + ('look at the pictures named above, then ' if any(r['picture'] for r in results) else '') + 'give the user the full paths:')
        for path, place in dict.fromkeys((r['path'], r['place']) for r in results): print(f'  {shown(path)}: {tell(place, a)}')
        print('The videos have no sound.' if any(r['place'] in ('tall', 'post') for r in results) else 'It has no sound.')
        print('Something is wrong? Mend the animation and run the same command: these drafts are replaced.')
        if slides and not a.into: print(f'They have a deck already? This puts the slide into a copy of it:\n  {command(a.files[0], "--into", "DECK.pptx")}')
    elif failed: print('\nSuggested next step: mend what is named above, then run the same command. Do not record the screen instead without telling the user.')
    return 1 if failed else 0


def tell(place, a):
    return {'slide': ('' if a.into else 'opens in PowerPoint, ') + 'plays by itself as soon as the slide is shown', 'tall': 'goes to the phone and is posted like any other video', 'post': 'can be posted, or put on a slide with Insert, Video', 'chat': 'is sent like a picture'}[place]


if __name__ == '__main__':
    try: sys.exit(main())
    except KeyboardInterrupt: sys.exit('stopped')
