"""Runs a script the way Windows would, on a Mac or Linux: a file that is still open cannot be deleted or moved.

    python tests/like-windows.py script.py arguments...

With STUCK=1 nothing in the folder for temporary files can be deleted at all, as if a virus scanner were reading it.
"""
import os
import runpy
import sys
import tempfile

FDS = next((d for d in ('/proc/self/fd', '/dev/fd') if os.path.isdir(d)), None)


def is_open(path, folder):
    try: want = os.stat(path, dir_fd=folder if isinstance(folder, int) and folder >= 0 else None, follow_symlinks=False)
    except (OSError, TypeError, ValueError): return False
    for n in os.listdir(FDS):
        try: got = os.fstat(int(n))
        except (OSError, ValueError): continue
        if (got.st_dev, got.st_ino) == (want.st_dev, want.st_ino): return True
    return False


def hook(event, args):
    if event not in ('os.remove', 'os.rename'): return
    path, folder = args[0], args[1] if event == 'os.remove' else args[2]
    if os.environ.get('STUCK') and str(path).endswith('.pptx') and str(path).startswith(tempfile.gettempdir()) or is_open(path, folder):
        raise PermissionError(13, 'The process cannot access the file because it is being used by another process', str(path))


if __name__ == '__main__':
    if FDS: sys.addaudithook(hook)  # Windows itself does it better
    sys.argv = sys.argv[1:]
    sys.path[0] = os.path.dirname(os.path.abspath(sys.argv[0]))
    runpy.run_path(sys.argv[0], run_name='__main__')
