#!/usr/bin/env python
r"""
peek - Safe bounded file preview with line numbers for Git-Bash

Usage:
  peek [OPTIONS] FILE [FILE...]
  command | peek [OPTIONS]

Options:
  -n, --lines N     Show first N lines (default: 50)
  -t, --tail N      Show last N lines instead of first N
  -l, --line N      Show N lines of context around a specific line number
  -s, --start N     Start at line N (1-indexed)
  -e, --end N       End at line N (1-indexed, inclusive)
  --no-numbers      Suppress line numbers
  --no-header       Suppress filename header when reading multiple files
  -h, --help        Show this help and exit
  --test            Run self-tests

Examples:
  peek README.md                  # first 50 lines with line numbers
  peek -n 20 README.md            # first 20 lines
  peek -t 30 README.md            # last 30 lines
  peek -s 100 -e 120 README.md    # lines 100-120
  peek -l 55 README.md            # 25 lines around line 55
  cat big.log | peek -n 100       # pipe: first 100 lines
  peek *.py                       # multiple files, each with header

Exit codes:
  0  success
  1  file not found or read error
  2  invalid arguments
"""

import sys
import os
import argparse

# ── ANSI color (TTY only) ─────────────────────────────────────────────────────
_IS_TTY = sys.stdout.isatty()

def _c(code, text):
    if not _IS_TTY:
        return text
    return f'\033[{code}m{text}\033[0m'

def bold(t):    return _c('1', t)
def dim(t):     return _c('2', t)
def cyan(t):    return _c('36', t)
def yellow(t):  return _c('33', t)
def red(t):     return _c('31', t)

# ── Core preview logic ────────────────────────────────────────────────────────

def peek_lines(lines, args):
    """
    Given a list of (lineno, text) pairs, apply the window selection
    and return the lines to display.
    """
    total = len(lines)

    if args.line is not None:
        # Context around a specific line number
        ctx = 25
        center = args.line
        lo = max(1, center - ctx)
        hi = min(total, center + ctx)
        selected = [(n, t) for n, t in lines if lo <= n <= hi]
    elif args.start is not None or args.end is not None:
        lo = (args.start or 1)
        hi = (args.end or total)
        selected = [(n, t) for n, t in lines if lo <= n <= hi]
    elif args.tail is not None:
        selected = lines[-args.tail:]
    else:
        limit = args.lines
        selected = lines[:limit]

    return selected, total


def format_lines(selected, total, show_numbers=True, truncated=False):
    """Format selected (lineno, text) pairs for display."""
    if not selected:
        return []

    # Width for line number column
    max_lineno = selected[-1][0] if selected else 1
    width = len(str(max_lineno))

    out = []
    for lineno, text in selected:
        line = text.rstrip('\n')
        if show_numbers:
            num = dim(f'{lineno:{width}d}') + dim('│') + ' '
            out.append(num + line)
        else:
            out.append(line)

    if truncated:
        shown = len(selected)
        out.append(dim(f'  … {total - shown} more lines (use -n or -s/-e to see more)'))

    return out


def peek_file(path, args, show_header=True):
    """Preview a single file. Returns exit code (0 or 1)."""
    try:
        with open(path, 'r', encoding='utf-8', errors='replace') as f:
            raw = f.readlines()
    except OSError as e:
        print(red(f'peek: {path}: {e.strerror}'), file=sys.stderr)
        return 1

    lines = [(i + 1, t) for i, t in enumerate(raw)]
    selected, total = peek_lines(lines, args)

    # Determine if we truncated
    limit = args.lines if (args.tail is None and args.start is None
                           and args.end is None and args.line is None) else None
    truncated = (limit is not None and total > limit)

    if show_header:
        size_kb = os.path.getsize(path) / 1024
        header = bold(cyan(path)) + dim(f'  ({total} lines, {size_kb:.1f} KB)')
        print(header)

    for line in format_lines(selected, total,
                              show_numbers=not args.no_numbers,
                              truncated=truncated):
        print(line)

    return 0


def peek_stdin(args):
    """Preview stdin. Returns exit code."""
    try:
        raw = sys.stdin.readlines()
    except KeyboardInterrupt:
        return 0

    lines = [(i + 1, t) for i, t in enumerate(raw)]
    selected, total = peek_lines(lines, args)

    limit = args.lines if (args.tail is None and args.start is None
                           and args.end is None and args.line is None) else None
    truncated = (limit is not None and total > limit)

    for line in format_lines(selected, total,
                              show_numbers=not args.no_numbers,
                              truncated=truncated):
        print(line)

    return 0


# ── Self-tests ────────────────────────────────────────────────────────────────

def run_tests():
    import tempfile, subprocess, textwrap

    passed = 0
    failed = 0

    def check(num, desc, ok):
        nonlocal passed, failed
        if ok:
            print(f'✓ Test {num} PASS: {desc}')
            passed += 1
        else:
            print(f'✗ Test {num} FAIL: {desc}')
            failed += 1

    script = os.path.abspath(__file__)

    def run(*args, stdin_text=None):
        result = subprocess.run(
            ['python', script] + list(args),
            capture_output=True, text=True,
            input=stdin_text
        )
        return result

    # Test 1: --help exits 0 and contains "peek"
    r = run('--help')
    check(1, '--help exits 0 and mentions peek',
          r.returncode == 0 and 'peek' in r.stdout.lower())

    # Test 2: preview a temp file, first 5 lines
    with tempfile.NamedTemporaryFile(mode='w', suffix='.txt', delete=False) as f:
        for i in range(1, 21):
            f.write(f'line {i}\n')
        tmp = f.name

    try:
        r = run('-n', '5', '--no-numbers', '--no-header', tmp)
        lines = [l for l in r.stdout.strip().splitlines() if l and '…' not in l]
        check(2, '-n 5 returns exactly 5 content lines',
              r.returncode == 0 and len(lines) == 5)

        # Test 3: line numbers present by default
        r = run('-n', '3', tmp)
        check(3, 'line numbers present by default',
              r.returncode == 0 and '│' in r.stdout)

        # Test 4: --no-numbers suppresses line numbers
        r = run('-n', '3', '--no-numbers', tmp)
        check(4, '--no-numbers suppresses │',
              r.returncode == 0 and '│' not in r.stdout)

        # Test 5: -t (tail) returns last N lines
        r = run('-t', '3', '--no-numbers', tmp)
        lines = [l for l in r.stdout.strip().splitlines() if l and '…' not in l]
        check(5, '-t 3 returns last 3 lines (last is "line 20")',
              r.returncode == 0 and 'line 20' in r.stdout)

        # Test 6: -s/-e range
        r = run('-s', '5', '-e', '7', '--no-numbers', '--no-header', tmp)
        lines = [l.strip() for l in r.stdout.strip().splitlines() if l.strip() and '…' not in l]
        check(6, '-s 5 -e 7 returns exactly lines 5-7',
              r.returncode == 0 and lines == ['line 5', 'line 6', 'line 7'])

        # Test 7: truncation notice when file exceeds limit
        r = run('-n', '5', tmp)
        check(7, 'truncation notice shown when file > limit',
              '…' in r.stdout and 'more lines' in r.stdout)

        # Test 8: nonexistent file exits 1
        r = run('/nonexistent/file/xyz.txt')
        check(8, 'nonexistent file exits 1', r.returncode == 1)

    finally:
        os.unlink(tmp)

    # Test 9: stdin pipe
    r = run('-n', '3', '--no-numbers', stdin_text='a\nb\nc\nd\ne\n')
    lines = [l for l in r.stdout.strip().splitlines() if l and '…' not in l]
    check(9, 'stdin pipe: -n 3 returns 3 lines',
          r.returncode == 0 and len(lines) == 3 and lines[0] == 'a')

    # Test 10: invalid argument exits 2
    r = run('--invalid-flag-xyz')
    check(10, 'invalid flag exits 2', r.returncode == 2)

    print(f'\nResults: {passed} passed, {failed} failed')
    return 0 if failed == 0 else 1


# ── Argument parsing ──────────────────────────────────────────────────────────

def build_parser():
    p = argparse.ArgumentParser(
        prog='peek',
        description='Safe bounded file preview with line numbers',
        add_help=False,
    )
    p.add_argument('files', nargs='*', metavar='FILE')
    p.add_argument('-n', '--lines', type=int, default=50, metavar='N',
                   help='Show first N lines (default: 50)')
    p.add_argument('-t', '--tail', type=int, default=None, metavar='N',
                   help='Show last N lines')
    p.add_argument('-l', '--line', type=int, default=None, metavar='N',
                   help='Show context around line N')
    p.add_argument('-s', '--start', type=int, default=None, metavar='N',
                   help='Start at line N (1-indexed)')
    p.add_argument('-e', '--end', type=int, default=None, metavar='N',
                   help='End at line N (1-indexed, inclusive)')
    p.add_argument('--no-numbers', action='store_true',
                   help='Suppress line numbers')
    p.add_argument('--no-header', action='store_true',
                   help='Suppress filename header for multiple files')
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

    # Validate mutually exclusive options
    exclusive = sum([
        args.tail is not None,
        args.line is not None,
        args.start is not None or args.end is not None,
    ])
    if exclusive > 1:
        print('peek: --tail, --line, and --start/--end are mutually exclusive', file=sys.stderr)
        sys.exit(2)

    # Stdin mode
    if not args.files and not sys.stdin.isatty():
        sys.exit(peek_stdin(args))

    if not args.files:
        print(__doc__.strip())
        sys.exit(0)

    # File mode
    exit_code = 0
    multi = len(args.files) > 1
    for i, path in enumerate(args.files):
        if multi and i > 0:
            print()  # blank line between files
        show_header = multi or not args.no_header
        rc = peek_file(path, args, show_header=show_header)
        if rc != 0:
            exit_code = rc

    sys.exit(exit_code)


if __name__ == '__main__':
    main()
