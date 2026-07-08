#!/usr/bin/env python
r"""
fd - Fast file finder for Git-Bash (find-like, simpler)

Usage:
  fd [PATTERN] [PATH]
  fd -e EXTENSION [PATH]

Options:
  -e, --extension EXT   Filter by file extension (e.g. py, js)
  -t, --type TYPE       Filter by type: f (file), d (directory)
  -d, --max-depth N     Maximum search depth (default: unlimited)
  -H, --hidden          Include hidden files/dirs (dot-prefixed)
  -I, --no-ignore       Don't skip default ignored dirs
  -l, --list            Long listing (show size and modified time)
  -0, --print0          Separate results with NUL (for xargs -0)
  -h, --help            Show help and exit
  --test                Run self-tests

Default ignored dirs: .git, node_modules, __pycache__, .venv, venv, dist, build, coverage, target

Exit codes:
  0  one or more results found
  1  no results found
  2  invalid arguments or path error

Examples:
  fd                        # list all files in current dir
  fd app                    # find files/dirs named *app*
  fd -e py                  # find all .py files
  fd -e py src/             # find .py files under src/
  fd -t d                   # find directories only
  fd -H .env                # include hidden files
  fd app -d 2               # max depth 2
"""

import sys
import os
import argparse
import datetime

# ── ANSI color (TTY only) ─────────────────────────────────────────────────────
_IS_TTY = sys.stdout.isatty()

def _c(code, text):
    if not _IS_TTY:
        return text
    return '\033[{}m{}\033[0m'.format(code, text)

def red(t):    return _c('31', t)
def bold(t):   return _c('1', t)
def dim(t):    return _c('2', t)
def cyan(t):   return _c('36', t)

# ── Constants ─────────────────────────────────────────────────────────────────

DEFAULT_IGNORED = {
    '.git', 'node_modules', '__pycache__', '.venv', 'venv',
    'dist', 'build', 'coverage', 'target',
}

# ── Core walker ───────────────────────────────────────────────────────────────

def walk(root, pattern, args):
    """
    Yield (path, is_dir) tuples matching the given criteria.

    Traverses root using os.walk(), applying hidden/ignore/depth/type/extension
    filters. PATTERN is a case-insensitive substring match against the basename.
    """
    # When -e EXT is given, only yield files (extension is a file-only filter)
    want_files = args.type in (None, 'f')
    want_dirs  = args.type in (None, 'd') and not args.extension
    ext = None
    if args.extension:
        ext = args.extension.lstrip('.').lower()

    root = os.path.normpath(root)

    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        # Compute depth relative to root (os.sep-safe, works on Windows and Unix)
        rel = os.path.relpath(dirpath, root)
        depth = 0 if rel == '.' else len(rel.split(os.sep))

        # Prune subdirs in-place to control recursion
        pruned = []
        for d in sorted(dirnames):
            if not args.hidden and d.startswith('.'):
                continue
            if not args.no_ignore and d in DEFAULT_IGNORED:
                continue
            if args.max_depth is not None and depth >= args.max_depth:
                continue
            pruned.append(d)
        dirnames[:] = pruned

        # Yield matching directories (from the already-pruned list)
        if want_dirs:
            for d in dirnames:
                if _name_matches(d, pattern):
                    yield os.path.join(dirpath, d), True

        # Skip files in this directory if we've hit max depth
        if args.max_depth is not None and depth >= args.max_depth:
            continue

        # Yield matching files
        if want_files:
            for fname in sorted(filenames):
                if not args.hidden and fname.startswith('.'):
                    continue
                # Extension filter applies only to files
                if ext is not None and not fname.lower().endswith('.' + ext):
                    continue
                if _name_matches(fname, pattern):
                    yield os.path.join(dirpath, fname), False


def _name_matches(name, pattern):
    """Return True if name contains pattern (case-insensitive), or pattern is None/empty."""
    if not pattern:
        return True
    return pattern.lower() in name.lower()


# ── Output formatting ─────────────────────────────────────────────────────────

def format_result(path, is_dir, args):
    """Return the formatted output string for a single result."""
    if args.list:
        try:
            st = os.stat(path)
            size = st.st_size
            mtime = datetime.datetime.fromtimestamp(st.st_mtime).strftime('%Y-%m-%d %H:%M')
        except OSError as e:
            print('fd: {}: {}'.format(path, e.strerror), file=sys.stderr)
            return None
        display = _colorize(path, is_dir)
        return '{}\t{}\t{}'.format(size, mtime, display)
    else:
        return _colorize(path, is_dir)


def _colorize(path, is_dir):
    """Apply color to path: bold cyan for directories, default for files."""
    if is_dir:
        return bold(cyan(path))
    return path


# ── Self-tests ────────────────────────────────────────────────────────────────

def run_tests():
    import tempfile
    import subprocess
    import shutil

    passed = 0
    failed = 0

    def check(num, desc, ok):
        nonlocal passed, failed
        if ok:
            print('✓ Test {} PASS: {}'.format(num, desc))
            passed += 1
        else:
            print('✗ Test {} FAIL: {}'.format(num, desc))
            failed += 1

    script = os.path.abspath(__file__)

    def run(*args_list, cwd=None):
        return subprocess.run(
            ['python', script] + list(args_list),
            capture_output=True, text=True,
            cwd=cwd,
        )

    # Create a temp directory with known structure
    tmpdir = tempfile.mkdtemp(prefix='fd_test_')
    try:
        # Files
        open(os.path.join(tmpdir, 'hello.py'), 'w').close()
        open(os.path.join(tmpdir, 'world.js'), 'w').close()
        open(os.path.join(tmpdir, 'readme.txt'), 'w').close()
        open(os.path.join(tmpdir, '.hidden_file'), 'w').close()

        # Subdirectory
        subdir = os.path.join(tmpdir, 'mysubdir')
        os.makedirs(subdir)
        open(os.path.join(subdir, 'nested.py'), 'w').close()

        # node_modules (should be ignored by default)
        nm = os.path.join(tmpdir, 'node_modules')
        os.makedirs(nm)
        open(os.path.join(nm, 'ignored.py'), 'w').close()

        # Test 1: fd with no args finds files, exits 0
        r = run(cwd=tmpdir)
        check(1, 'fd with no args finds files, exits 0',
              r.returncode == 0 and 'hello.py' in r.stdout)

        # Test 2: fd -e py finds only .py files
        r = run('-e', 'py', cwd=tmpdir)
        lines = [l.strip() for l in r.stdout.strip().splitlines() if l.strip()]
        check(2, 'fd -e py finds only .py files',
              r.returncode == 0
              and all(l.endswith('.py') for l in lines)
              and any('hello.py' in l for l in lines))

        # Test 3: fd -t d finds only directories
        r = run('-t', 'd', cwd=tmpdir)
        lines = [l.strip() for l in r.stdout.strip().splitlines() if l.strip()]
        check(3, 'fd -t d finds only directories',
              r.returncode == 0 and len(lines) >= 1 and 'mysubdir' in r.stdout)

        # Test 4: fd nonexistent_xyz exits 1 (no results)
        r = run('nonexistent_xyz_abc', cwd=tmpdir)
        check(4, 'fd nonexistent_xyz exits 1 (no results)',
              r.returncode == 1)

        # Test 5: fd --help exits 0
        r = run('--help')
        check(5, 'fd --help exits 0',
              r.returncode == 0 and 'fd' in r.stdout.lower())

        # Test 6: node_modules is skipped by default
        r = run('-e', 'py', cwd=tmpdir)
        check(6, 'node_modules dir is skipped by default',
              'ignored.py' not in r.stdout)

        # Test 7: -H includes hidden files
        r = run('-H', cwd=tmpdir)
        check(7, '-H includes hidden files',
              r.returncode == 0 and '.hidden_file' in r.stdout)

        # Test 8: -I includes node_modules
        r = run('-I', '-e', 'py', cwd=tmpdir)
        check(8, '-I includes node_modules',
              r.returncode == 0 and 'ignored.py' in r.stdout)

        # Test 9: -d 1 limits depth (nested.py should not appear)
        r = run('-e', 'py', '-d', '1', cwd=tmpdir)
        check(9, '-d 1 does not recurse into subdirs',
              'nested.py' not in r.stdout and 'hello.py' in r.stdout)

        # Test 10: -t f finds only files (not dirs)
        r = run('-t', 'f', cwd=tmpdir)
        lines = [l.strip() for l in r.stdout.strip().splitlines() if l.strip()]
        # Check that no line is a bare directory entry (ends with 'mysubdir')
        has_dir_entry = any(l.rstrip(os.sep).endswith('mysubdir') for l in lines)
        check(10, '-t f finds only files',
              r.returncode == 0 and not has_dir_entry)

        # Test 11: -0 separates with NUL
        r = run('-e', 'py', '-0', cwd=tmpdir)
        check(11, '-0 uses NUL separator',
              r.returncode == 0 and '\0' in r.stdout)

        # Test 12: -l shows size and mtime
        r = run('-l', '-e', 'py', cwd=tmpdir)
        check(12, '-l shows tab-separated size and mtime',
              r.returncode == 0 and '\t' in r.stdout)

        # Test 13: invalid -t value exits 2
        r = run('-t', 'x', cwd=tmpdir)
        check(13, 'invalid -t value exits 2',
              r.returncode == 2)

        # Test 14: nonexistent path exits 2
        r = run('.', '/nonexistent/path/xyz')
        check(14, 'nonexistent path exits 2',
              r.returncode == 2)

    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)

    print('\nResults: {} passed, {} failed'.format(passed, failed))
    return 0 if failed == 0 else 1


# ── Argument parsing ──────────────────────────────────────────────────────────

def build_parser():
    p = argparse.ArgumentParser(
        prog='fd',
        description='Fast file finder',
        add_help=False,
    )
    p.add_argument('pattern', nargs='?', default=None, metavar='PATTERN',
                   help='Case-insensitive substring to match against filename')
    p.add_argument('path', nargs='?', default='.', metavar='PATH',
                   help='Directory to search (default: .)')
    p.add_argument('-e', '--extension', default=None, metavar='EXT',
                   help='Filter by file extension')
    p.add_argument('-t', '--type', default=None, choices=['f', 'd'],
                   metavar='TYPE', help='Filter by type: f (file), d (directory)')
    p.add_argument('-d', '--max-depth', type=int, default=None, metavar='N',
                   help='Maximum search depth')
    p.add_argument('-H', '--hidden', action='store_true',
                   help='Include hidden files/dirs')
    p.add_argument('-I', '--no-ignore', action='store_true',
                   help="Don't skip default ignored dirs")
    p.add_argument('-l', '--list', action='store_true',
                   help='Long listing (size, mtime, path)')
    p.add_argument('-0', '--print0', action='store_true',
                   help='Separate results with NUL')
    p.add_argument('-h', '--help', action='store_true',
                   help='Show help and exit')
    p.add_argument('--test', action='store_true',
                   help='Run self-tests')
    return p


def main():
    parser = build_parser()
    try:
        args = parser.parse_args()
    except SystemExit:
        sys.exit(2)

    if args.help:
        print(__doc__.strip())
        sys.exit(0)

    if args.test:
        sys.exit(run_tests())

    # Validate path
    search_root = args.path
    if not os.path.exists(search_root):
        print('fd: {}: No such file or directory'.format(search_root), file=sys.stderr)
        sys.exit(2)
    if not os.path.isdir(search_root):
        print('fd: {}: Not a directory'.format(search_root), file=sys.stderr)
        sys.exit(2)

    # Validate max-depth
    if args.max_depth is not None and args.max_depth < 0:
        print('fd: --max-depth must be >= 0', file=sys.stderr)
        sys.exit(2)

    terminator = '\0' if args.print0 else '\n'
    found = False

    try:
        for path, is_dir in walk(search_root, args.pattern, args):
            found = True
            line = format_result(path, is_dir, args)
            if line is not None:
                sys.stdout.write(line + terminator)
    except KeyboardInterrupt:
        sys.exit(130)  # standard exit code for SIGINT

    sys.exit(0 if found else 1)


if __name__ == '__main__':
    main()
