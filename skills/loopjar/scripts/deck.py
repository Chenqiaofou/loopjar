"""Put the slide loopjar made into a deck that is there already. Standard library only.

The deck is a zip of XML files. Everything in it is copied as it is; four small lists learn about the new slide. Text is
put in with plain replacements, because reading and writing the XML again would rename things PowerPoint depends on.
"""
import posixpath
import re
import zipfile

REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'


class NotADeck(Exception):
    """Said to the agent as it is."""


def rels_of(part): return posixpath.join(posixpath.dirname(part), '_rels', posixpath.basename(part) + '.rels')
def attrs(tag): return dict(re.findall(r'([\w:]+)\s*=\s*"([^"]*)"', tag))


def targets(z, part):
    """Id -> (kind, full path) of everything a part points at."""
    try: text = z.read(rels_of(part)).decode('utf-8')
    except KeyError: return {}
    out = {}
    for tag in re.findall(r'<(?:\w+:)?Relationship\s[^>]*>', text):
        a = attrs(tag)
        if a.get('TargetMode') == 'External': continue
        to = a.get('Target', '')
        out[a.get('Id')] = (a.get('Type', '').rsplit('/', 1)[-1], to.lstrip('/') if to.startswith('/') else posixpath.normpath(posixpath.join(posixpath.dirname(part), to)))
    return out


def before(text, end, more, what):
    at = text.rfind(end)
    if at < 0: raise NotADeck(f'this deck is written in an unusual way ({what}). Open it in PowerPoint, save it again as .pptx, and use that')
    return text[:at] + more + text[at:]


def insert(deck, made, out, after=None):
    """deck + the one slide of `made` -> out. Gives the number of the new slide, how many there are, and the shape of the slides."""
    with open(deck, 'rb') as f: magic = f.read(8)
    if magic.startswith(b'\xd0\xcf\x11\xe0'): raise NotADeck('this is an old .ppt, or a deck with a password. Open it in PowerPoint, save it as .pptx without a password, and use that')
    try: old = zipfile.ZipFile(deck)
    except zipfile.BadZipFile: raise NotADeck('this is not a PowerPoint file') from None
    with old, zipfile.ZipFile(made) as new:
        names = set(old.namelist())
        main = next((p for kind, p in targets(old, '').values() if kind == 'officeDocument'), None)
        if main not in names or '[Content_Types].xml' not in names: raise NotADeck('this is not a PowerPoint file')
        show, types = old.read(main).decode('utf-8'), old.read('[Content_Types].xml').decode('utf-8')
        if 'purl.oclc.org' in show[:4000]: raise NotADeck('this deck is a "Strict Open XML" one. Save it as a normal .pptx in PowerPoint, and use that')
        size = attrs((re.search(r'<p:sldSz\s[^>]*>', show) or [''])[0])
        if not size: raise NotADeck('this is not a PowerPoint deck')
        W, H = int(size['cx']), int(size['cy'])
        ids = re.findall(r'<p:sldId\s[^>]*>', show)
        points = targets(old, main)
        slides = [points.get(attrs(t).get('r:id'), ('', ''))[1] for t in ids]
        at = len(ids) if after is None else after
        if not 0 <= at <= len(ids): raise NotADeck(f'there is no slide {after}: the deck has {len(ids)}')

        # the empty layout of the deck, or else the one its neighbour uses
        layouts = sorted((n for n in names if re.fullmatch(r'ppt/slideLayouts/slideLayout\d+\.xml', n)), key=lambda n: int(re.search(r'(\d+)\.xml', n)[1]))
        near = next((p for kind, p in targets(old, slides[max(0, at - 1)]).values() if kind == 'slideLayout'), None) if slides else None
        family = lambda n: next((p for kind, p in targets(old, n).values() if kind == 'slideMaster'), None)
        blank = [n for n in layouts if re.search(r'<p:sldLayout\s[^>]*type="blank"', old.read(n).decode('utf-8')[:3000])]
        layout = next((n for n in blank if near and family(n) == family(near)), None) or (blank or [near] or layouts or [None])[0] or (layouts or [None])[0]
        if not layout: raise NotADeck('this deck has no slide layouts')

        # our slide, made for 16:9, in the size of this deck
        slide = new.read('ppt/slides/slide1.xml').decode('utf-8')
        x, y, cx, cy = (int(v) for v in re.search(r'<p:spPr><a:xfrm><a:off x="(-?\d+)" y="(-?\d+)"/><a:ext cx="(\d+)" cy="(\d+)"/>', slide).groups())
        k = min(W / cx, H / cy) * max(cx / 12192000, cy / 6858000)
        ax, ay = round(cx * k), round(cy * k)
        slide = slide.replace(f'<a:off x="{x}" y="{y}"/><a:ext cx="{cx}" cy="{cy}"/>', f'<a:off x="{(W - ax) // 2}" y="{(H - ay) // 2}"/><a:ext cx="{ax}" cy="{ay}"/>')
        floor = re.search(r'<p:sp>.*?name="Ground".*?</p:sp>', new.read('ppt/slideLayouts/slideLayout1.xml').decode('utf-8'), re.S)
        if floor:  # the second colour behind the animation: ours lies on the layout, but this deck has its own
            half = floor[0].replace(' userDrawn="1"', '')
            across = 'x="6096000"' in half
            half = re.sub(r'<a:off [^>]*/><a:ext [^>]*/>', f'<a:off x="{W // 2 if across else 0}" y="{0 if across else H // 2}"/><a:ext cx="{W - W // 2 if across else W}" cy="{H if across else H - H // 2}"/>', half)
            slide = slide.replace('<p:pic>', half + '<p:pic>', 1)
        slide = slide.replace('<p:sld ', '<p:sld showMasterSp="0" ', 1)  # the logo of the deck would stand on the wrong colour

        free = lambda form: next(form.format(n) for n in range(1, 100000) if form.format(n).lower() not in {x.lower() for x in names})
        page, video, cover = free('ppt/slides/slide{}.xml'), free('ppt/media/media{}.mp4'), free('ppt/media/image{}.png')
        links = new.read('ppt/slides/_rels/slide1.xml.rels').decode('utf-8').replace('../media/media1.mp4', '../media/' + posixpath.basename(video)).replace('../media/image1.png', '../media/' + posixpath.basename(cover)).replace('../slideLayouts/slideLayout1.xml', posixpath.relpath(layout, 'ppt/slides'))

        # the four lists: kinds of files, what the deck points at, the order of the slides, the sections
        for end, kind in (('png', 'image/png'), ('mp4', 'video/mp4')):
            if not re.search(rf'<Default\s[^>]*Extension="{end}"', types, re.I): types = re.sub(r'(<Types\b[^>]*>)', rf'\1<Default Extension="{end}" ContentType="{kind}"/>', types, count=1)
        types = before(types, '</Types>', f'<Override PartName="/{page}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>', 'content types')
        table = old.read(rels_of(main)).decode('utf-8')
        rid = next(f'rId{n}' for n in range(1, 100000) if f'"rId{n}"' not in table)
        table = before(table, '</Relationships>', f'<Relationship Id="{rid}" Type="{REL}slide" Target="{posixpath.relpath(page, posixpath.dirname(main))}"/>', 'relationships')
        sid = max([255] + [int(attrs(t)['id']) for t in ids]) + 1
        entry = f'<p:sldId id="{sid}" r:id="{rid}"/>'
        whole = lambda tag: tag if tag.endswith('/>') else re.search(re.escape(tag) + r'.*?</p:sldId>', show, re.S)[0]
        if ids: near_id = ids[at - 1] if at else ids[0]; spot = whole(near_id); show = show.replace(spot, spot + entry if at else entry + spot, 1)
        elif re.search(r'<p:sldIdLst\s*/>', show): show = re.sub(r'<p:sldIdLst\s*/>', f'<p:sldIdLst>{entry}</p:sldIdLst>', show, count=1)
        else: show = re.sub(r'(?=<p:sldSz\s)', f'<p:sldIdLst>{entry}</p:sldIdLst>', show, count=1)
        if ids: show = re.sub(rf'<p14:sldId id="{attrs(near_id)["id"]}"\s*/>', lambda m: m[0] + f'<p14:sldId id="{sid}"/>' if at else f'<p14:sldId id="{sid}"/>' + m[0], show, count=1)

        changed = {main: show, '[Content_Types].xml': types, rels_of(main): table}
        with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
            for info in old.infolist(): z.writestr(info, changed[info.filename].encode('utf-8') if info.filename in changed else old.read(info.filename))
            z.writestr(page, slide)
            z.writestr(rels_of(page), links)
            z.writestr(cover, new.read('ppt/media/image1.png'), zipfile.ZIP_STORED)
            z.writestr(video, new.read('ppt/media/media1.mp4'), zipfile.ZIP_STORED)
    return at + 1, len(ids) + 1, W / H
