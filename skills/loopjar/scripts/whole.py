"""One file out of an animation and what lies next to it: its scripts, style sheets, pictures and fonts.

Only files from the folder of the animation, or below it. Nothing is fetched from the internet: what is missing is named.
"""
import base64
import mimetypes
import re
from pathlib import Path
from urllib.parse import unquote

KINDS = {'.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf', '.webp': 'image/webp', '.avif': 'image/avif'}


class Whole:
    def __init__(self, path):
        self.home, self.taken, self.missing = Path(path).resolve().parent, [], []

    def find(self, address, base=None):
        address = address.strip()
        if not address or re.match(r'(?i)[a-z][a-z0-9+.-]*:|//|#', address): return None
        path = ((base or self.home) / unquote(re.split('[?#]', address)[0]).lstrip('/')).resolve()
        if self.home in path.parents and path.is_file() and path.stat().st_size < 20e6:
            self.taken.append(path.name)
            return path
        self.missing.append(address[:120])

    def read(self, path): return path.read_bytes().decode('utf-8', 'replace').lstrip('\ufeff')

    def data(self, address, base=None):
        path = self.find(address, base)
        if not path: return None
        kind = KINDS.get(path.suffix.lower()) or mimetypes.guess_type(path.name)[0] or 'application/octet-stream'
        return f'data:{kind};base64,{base64.b64encode(path.read_bytes()).decode()}'

    def css(self, text, base=None):
        text = re.sub(r'''@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?\s*;''', lambda m: (lambda p: self.css(self.read(p), p.parent) if p else m[0])(self.find(m[1], base)), text)
        return re.sub(r'''url\(\s*(["']?)([^"')]+)\1\s*\)''', lambda m: (lambda d: f'url("{d}")' if d else m[0])(self.data(m[2], base)), text)

    def html(self, text):
        value = lambda tag, name: (lambda m: next((g for g in m.groups() if g is not None), '') if m else None)(re.search(rf'''\s{name}\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))''', tag, re.I))

        def script(m):
            path = self.find(value(m[1], 'src') or '')
            if not path: return m[0]
            inner = re.sub(r'</(script)', r'<\\/\1', self.read(path), flags=re.I)
            return re.sub(r'''\ssrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)''', '', m[1], count=1, flags=re.I) + inner + '</script>'

        def link(m):
            if 'stylesheet' not in (value(m[0], 'rel') or '').lower(): return m[0]
            path = self.find(value(m[0], 'href') or '')
            return f'<style>{self.css(self.read(path), path.parent)}</style>' if path else m[0]

        def picture(m):
            d = self.data(m[3])
            return m[1] + '"' + d + '"' if d else m[0]

        # style sheets that were in the page first: those that come in are finished already
        text = re.sub(r'(<style\b[^>]*>)(.*?)(</style>)', lambda m: m[1] + self.css(m[2]) + m[3], text, flags=re.I | re.S)
        text = re.sub(r'<link\b[^>]*>', link, text, flags=re.I)
        text = re.sub(r'(<script\b[^>]*\ssrc\s*=[^>]*>)\s*</script\s*>', script, text, flags=re.I)
        return re.sub(r'''(<(?:img|image|source|feImage)\b[^>]*?\s(?:src|href|xlink:href)\s*=\s*)(["'])(?!data:)([^"']*)\2''', picture, text, flags=re.I)
