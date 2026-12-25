"""Runs a script the way Windows would, on a Mac or Linux: a file that is still open cannot be deleted or moved, and
resolve() leaves a folder that is not there yet as it was typed (Python 3.9 on Windows). Lines end with \\r\\n.

    python tests/like-windows.py script.py arguments...

With STUCK=1 nothing in the folder for temporary files can be deleted at all, as if a virus scanner were reading it.
With HELD=0.7 a .gif that is there already cannot be written to for the first 0.7 seconds after somebody tries.
"""
import os
import pathlib
import runpy
import sys
import tempfile
import time

FDS = next((d for d in ('/proc/self/fd', '/dev/fd') if os.path.isdir(d)), None)
HELD, first, real = float(os.environ.get('HELD') or 0), [], pathlib.Path.resolve


def is_open(path, folder):
    try: want = os.stat(path, dir_fd=folder if isinstance(folder, int) and folder >= 0 else None, follow_symlinks=False)
    except (OSError, TypeError, ValueError): return False
    for n in os.listdir(FDS):
        try: got = os.fstat(int(n))
        except (OSError, ValueError): continue
        if (got.st_dev, got.st_ino) == (want.st_dev, want.st_ino): return True
    return False


def resolve(path, strict=False):
    return path if not strict and path.parts and not path.is_absolute() and not os.path.exists(path.parts[0]) else real(path, strict)


def hook(event, args):
    if event == 'open' and HELD and str(args[0]).endswith('.gif') and set('w+') & set(args[1] or '') and os.path.exists(args[0]):
        first.append(time.monotonic())
        if first[-1] - first[0] < HELD: raise PermissionError(13, 'The process cannot access the file because it is being used by another process', str(args[0]))
    if event not in ('os.remove', 'os.rename'): return
    path, folder = args[0], args[1] if event == 'os.remove' else args[2]
    if os.environ.get('STUCK') and str(path).endswith('.pptx') and str(path).startswith(tempfile.gettempdir()) or is_open(path, folder):
        raise PermissionError(13, 'The process cannot access the file because it is being used by another process', str(path))


if __name__ == '__main__':
    if FDS:  # Windows itself does it better
        sys.addaudithook(hook); pathlib.Path.resolve = resolve
        for stream in (sys.stdout, sys.stderr): stream.reconfigure(newline='\r\n')
    sys.argv = sys.argv[1:]
    sys.path[0] = os.path.dirname(os.path.abspath(sys.argv[0]))
    runpy.run_path(sys.argv[0], run_name='__main__')
