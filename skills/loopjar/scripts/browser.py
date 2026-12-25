"""Talk to the Chrome, Chromium or Edge that is on this computer. Standard library only.

A browser that nobody sees, with a new empty profile that is deleted afterwards: the user's own windows, sign-ins and
settings are never touched. The same file as in the skill owlight, without the parts for looking at an app.
"""
import base64
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path


class NotSeen(Exception):
    """The browser is missing or did not answer, so nothing can be drawn."""


class Gone(Exception):
    """A page did not open, or closed itself."""


class NoAnswer(Gone):
    """The page is there, but it says nothing."""


def find_browser():
    names = ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'microsoft-edge', 'microsoft-edge-stable', 'msedge')
    places = [f'{root}/Applications/{p}' for root in ('', str(Path.home())) for p in ('Google Chrome.app/Contents/MacOS/Google Chrome', 'Chromium.app/Contents/MacOS/Chromium', 'Microsoft Edge.app/Contents/MacOS/Microsoft Edge')]
    for root in filter(None, (os.environ.get(k) for k in ('PROGRAMFILES', 'PROGRAMFILES(X86)', 'LOCALAPPDATA'))):
        places += [root + r'\Google\Chrome\Application\chrome.exe', root + r'\Microsoft\Edge\Application\msedge.exe']
    for p in [os.environ.get('CHROME')] + [shutil.which(n) for n in names] + places:
        if p and Path(p).exists(): return p


class Socket:
    """The few parts of WebSocket that are needed on the same computer."""

    def __init__(self, port, path):
        self.s = socket.create_connection(('127.0.0.1', port), timeout=20)
        self.s.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall(f'GET {path} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n'.encode())
        self.rest = b''
        while b'\r\n\r\n' not in self.rest:
            got = self.s.recv(4096)
            if not got: raise Gone('the browser closed the connection')
            self.rest += got
        head, self.rest = self.rest.split(b'\r\n\r\n', 1)
        if b' 101 ' not in head.split(b'\r\n')[0] + b' ': raise Gone(head.split(b'\r\n')[0].decode('latin-1'))

    def send(self, text, kind=1):
        data = text.encode() if isinstance(text, str) else text
        n = len(data)
        size = bytes([128 | n]) if n < 126 else bytes([254]) + struct.pack('>H', n) if n < 65536 else bytes([255]) + struct.pack('>Q', n)
        self.s.settimeout(60)  # the last answer may have left a very short one
        try: self.s.sendall(bytes([128 | kind]) + size + b'\0\0\0\0' + data)  # a mask of zeros leaves the data as it is
        except OSError as e: raise Gone(f'the browser closed ({type(e).__name__})') from None

    def _take(self, n, until):
        parts, have = [self.rest], len(self.rest)
        while have < n:
            left = until - time.monotonic()
            if left <= 0:
                self.rest = b''.join(parts)
                raise socket.timeout()
            self.s.settimeout(left)
            try: got = self.s.recv(1 << 20)
            except socket.timeout:
                self.rest = b''.join(parts)
                raise
            except OSError as e: raise Gone(f'the browser closed ({type(e).__name__})') from None
            if not got: raise Gone('the browser closed')
            parts.append(got); have += len(got)
        whole = b''.join(parts)
        self.rest = whole[n:]
        return whole[:n]

    def _peek(self, n, until):
        got = self._take(n, until)
        self.rest = got + self.rest
        return got

    def recv(self, until):
        """One whole message, or socket.timeout. A message that has only half arrived stays for the next time."""
        out = b''
        while True:
            head = self._peek(2, until)
            n, skip = head[1] & 127, 2
            if n == 126: n, skip = struct.unpack('>H', self._peek(4, until)[2:])[0], 4
            elif n == 127: n, skip = struct.unpack('>Q', self._peek(10, until)[2:])[0], 10
            data = self._take(skip + n, max(until, time.monotonic() + 5))[skip:]
            kind = head[0] & 15
            if kind == 8: raise Gone('the browser closed the page')
            if kind == 9: self.send(data, 10); continue
            if kind == 10: continue
            out += data
            if head[0] & 128: return out.decode('utf-8', 'replace')

    def close(self):
        try: self.s.close()
        except OSError: pass


class Wire:
    """Commands and answers on one connection. Used by one thread at a time."""

    def __init__(self, port, path):
        self.ws, self.n, self.on, self.inbox = Socket(port, path), 0, {}, []

    def tell(self, method, **params):
        """Send without waiting for the answer."""
        self.n += 1
        self.ws.send(json.dumps(dict(id=self.n, method=method, params=params)))
        return self.n

    def ask(self, method, wait=30, **params):
        mine, until = self.tell(method, **params), time.monotonic() + wait
        while True:
            try: m = json.loads(self.ws.recv(until))
            except socket.timeout: raise NoAnswer(f'no answer to {method} in {wait} s') from None
            if m.get('id') == mine:
                if 'error' in m: raise Gone(f'{method}: {m["error"].get("message")}')
                return m.get('result', {})
            self._event(m)

    def _event(self, m):
        if 'method' in m and m['method'] in self.on: self.on[m['method']](m.get('params', {}))

    def listen(self, seconds, done=lambda: False):
        """Let events come in until done() or the time is over."""
        until = time.monotonic() + seconds
        while not done():
            now = time.monotonic()
            if now >= until: return False
            try: self._event(json.loads(self.ws.recv(min(until, now + .05))))
            except socket.timeout: pass
        return True

    def close(self): self.ws.close()


class Tab(Wire):
    """One page of our own."""

    def __init__(self, browser, size=(1280, 800)):
        target = browser.wire.ask('Target.createTarget', url='about:blank')['targetId']
        super().__init__(browser.port, f'/devtools/page/{target}')
        self.loaded = False
        self.on['Page.loadEventFired'] = lambda p: setattr(self, 'loaded', True)
        for domain in ('Page', 'Runtime'): self.ask(domain + '.enable')
        self.ask('Emulation.setFocusEmulationEnabled', enabled=True)
        self.ask('Emulation.setDeviceMetricsOverride', width=size[0], height=size[1], deviceScaleFactor=1, mobile=False)
        self.ask('Emulation.setEmulatedMedia', media='screen', features=[dict(name='prefers-reduced-motion', value='no-preference')])

    def open(self, url, wait=30):
        self.loaded = False
        got = self.ask('Page.navigate', url=url, wait=wait)
        if got.get('errorText'): raise Gone(f'{url} does not open: {got["errorText"].replace("net::", "")}')
        if not self.listen(wait, lambda: self.loaded): raise Gone(f'{url} does not open')

    def js(self, code, wait=30):
        got = self.ask('Runtime.evaluate', expression=code, awaitPromise=True, returnByValue=True, userGesture=True, wait=wait)
        if 'exceptionDetails' in got:
            e = got['exceptionDetails']
            raise Gone('in the page: ' + str(e.get('exception', {}).get('description') or e.get('text'))[:400])
        return got['result'].get('value')


class Browser:
    def __init__(self):
        exe = find_browser()
        if not exe: raise NotSeen('there is no Chrome, Chromium or Edge here. If there is one in an unusual place, set CHROME to its path')
        self.folder, self.proc, self.wire = tempfile.mkdtemp(prefix='loopjar-'), None, None
        flags = ['--remote-debugging-port=0', f'--user-data-dir={self.folder}', '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--mute-audio',
                 '--disable-background-networking', '--disable-component-update', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--force-color-profile=srgb', '--disable-features=CalculateNativeWinOcclusion,Translate,MediaRouter,OptimizationHints,AutoDeElevate', '--password-store=basic', '--use-mock-keychain']
        flags += ['--headless=new', '--hide-scrollbars', '--window-size=1280,800', '--force-device-scale-factor=1']
        root = hasattr(os, 'geteuid') and os.geteuid() == 0  # a container: Chrome wants to hear this there
        why = ''
        for extra in ([], ['--no-sandbox']) if root else ([],):
            why = self._start([exe] + flags + extra + ['about:blank'])
            if not why: break
        if why:
            self.close()
            raise NotSeen(f'the browser could not start ({why}). In a sandbox, run this command outside it')
        for again in range(3):  # a Chrome that has just been updated starts itself once more, and the first connection is lost
            try:
                self.wire = Wire(self.port, self.path)
                self.wire.ask('Browser.getVersion')
                break
            except (OSError, Gone) as e:
                why = e
                if self.wire: self.wire.close()
                self.wire, was = None, self.port
                until = time.monotonic() + 2
                while time.monotonic() < until and (not self._found() or self.port == was): time.sleep(.1)  # does it come back by itself?
                if self.proc.poll() is not None and self.port == was: self._start([exe] + flags + (['--no-sandbox'] if root else []) + ['about:blank'])
        else:
            self.close()
            raise NotSeen(f'the browser started, but it cannot be reached ({why}). In a sandbox, run this command outside it')
        try: self.wire.ask('Browser.setDownloadBehavior', behavior='deny')
        except Gone: pass

    def _found(self):
        """The port of the browser that uses this folder."""
        try: lines = (Path(self.folder) / 'DevToolsActivePort').read_text().split('\n')
        except OSError: return False
        if len(lines) < 2 or not lines[0].isdigit() or not lines[1]: return False
        self.port, self.path = int(lines[0]), lines[1].strip()
        return True

    def _start(self, cmd):
        try: (Path(self.folder) / 'DevToolsActivePort').unlink()
        except OSError: pass
        with open(Path(self.folder) / 'said.txt', 'wb') as said:
            try: self.proc = subprocess.Popen(cmd, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=said)
            except OSError as e: return type(e).__name__
        until = time.monotonic() + 40
        while time.monotonic() < until:
            if self._found(): return ''
            if self.proc.poll() is not None:
                words = (Path(self.folder) / 'said.txt').read_text(errors='replace').strip().splitlines()
                return 'it stopped at once' + (f': {words[-1][-160:]}' if words else '')
            time.sleep(.05)
        return 'it did not answer in 40 s'

    def close(self):
        if self.wire:
            try: self.wire.ask('Browser.close', wait=3)
            except (Gone, OSError): pass
            self.wire.close()
        if self.proc:
            try: self.proc.wait(5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(5)
            if self._found():  # one that has started itself again lives on
                try:
                    left = Wire(self.port, self.path)
                    try: left.ask('Browser.close', wait=3)
                    finally: left.close()
                except (Gone, OSError): pass
        for _ in range(20):  # Windows lets go of the files a little later
            shutil.rmtree(self.folder, ignore_errors=True)
            if not os.path.exists(self.folder): break
            time.sleep(.1)

    def __enter__(self): return self
    def __exit__(self, *_): self.close()


if __name__ == '__main__': print(find_browser() or 'no browser', file=sys.stderr)
