#!/usr/bin/env python
r"""
csvcols - List column names from a CSV file

Usage:
  csvcols [OPTIONS] [FILE]
  command | csvcols [OPTIONS]

Options:
  -n, --numbered    Show column index alongside name (0-indexed)
  -h, --help        Show help and exit
  --test            Run self-tests

Examples:
  csvcols data.csv
  cat data.csv | csvcols
  csvcols -n data.csv

Exit codes:
  0  success
  1  read error or invalid CSV
  2  invalid arguments
"""

import sys
import os
import csv
import argparse

# ── ANSI color (TTY only) ─────────────────────────────────────────────────────
_IS_TTY = sys.stdout.isatty()

def _c(code, text):
    if not _IS_TTY:
        return text
    return f'\033[{code}m{text}\033[0m'

def bold(t):  return _c('1', t)
def dim(t):   return _c('2', t)
def cyan(t):  return _c('36', t)
def red(t):   return _c('31', t)


# ── Core logic ────────────────────────────────────────────────────────────────

def print_cols(reader, numbered):
    """Read first row from csv.reader and print column names. Returns exit code."""
    try:
        header = next(reader, None)
    except csv.Error as e:
        print(red(f'csvcols: CSV parse error: {e}'), file=sys.stderr)
        return 1

    if header is None:
        print(red('csvcols: empty input'), file=sys.stderr)
        return 1

    for i, name in enumerate(header):
        if numbered:
            print(f'{i}: {name}')
        else:
            print(name)

    return 0


def process_file(path, numbered):
    """Open a file and print its column names. Returns exit code."""
    try:
        with open(path, 'r', encoding='utf-8', errors='replace', newline='') as f:
            reader = csv.reader(f)
            return print_cols(reader, numbered)
    except OSError as e:
        print(red(f'csvcols: {path}: {e.strerror}'), file=sys.stderr)
        return 1


def process_stdin(numbered):
    """Read CSV from stdin and print column names. Returns exit code."""
    try:
        reader = csv.reader(sys.stdin)
        return print_cols(reader, numbered)
    except KeyboardInterrupt:
        return 0


# ── Self-tests ────────────────────────────────────────────────────────────────

def run_tests():
    import subprocess, tempfile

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
        return subprocess.run(
            ['python', script] + list(args),
            capture_output=True, text=True,
            input=stdin_text
        )

    # Test 1: basic column listing from stdin
    r = run(stdin_text='name,email,status\nAda,a@b.com,active\n')
    lines = r.stdout.strip().splitlines()
    check(1, 'stdin: 3 columns printed',
          r.returncode == 0 and lines == ['name', 'email', 'status'])

    # Test 2: -n flag shows indexed output
    r = run('-n', stdin_text='name,email,status\nAda,a@b.com,active\n')
    lines = r.stdout.strip().splitlines()
    check(2, '-n shows indexed columns',
          r.returncode == 0 and lines[0] == '0: name' and lines[1] == '1: email')

    # Test 3: --help exits 0
    r = run('--help')
    check(3, '--help exits 0', r.returncode == 0 and 'csvcols' in r.stdout)

    # Test 4: empty input exits 1
    r = run(stdin_text='')
    check(4, 'empty input exits 1', r.returncode == 1)

    # Test 5: file argument works
    with tempfile.NamedTemporaryFile(mode='w', suffix='.csv', delete=False, newline='') as f:
        f.write('id,name,score\n1,Alice,95\n2,Bob,87\n')
        tmp = f.name
    try:
        r = run(tmp)
        lines = r.stdout.strip().splitlines()
        check(5, 'file arg: correct columns',
              r.returncode == 0 and lines == ['id', 'name', 'score'])
    finally:
        os.unlink(tmp)

    # Test 6: --numbered long form works
    r = run('--numbered', stdin_text='a,b,c\n1,2,3\n')
    lines = r.stdout.strip().splitlines()
    check(6, '--numbered long form works',
          r.returncode == 0 and lines == ['0: a', '1: b', '2: c'])

    print(f'\nResults: {passed} passed, {failed} failed')
    return 0 if failed == 0 else 1


# ── Argument parsing ──────────────────────────────────────────────────────────

def build_parser():
    p = argparse.ArgumentParser(
        prog='csvcols',
        description='List column names from a CSV file',
        add_help=False,
    )
    p.add_argument('file', nargs='?', metavar='FILE',
                   help='CSV file to read (default: stdin)')
    p.add_argument('-n', '--numbered', action='store_true',
                   help='Show column index alongside name (0-indexed)')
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

    if args.file:
        sys.exit(process_file(args.file, args.numbered))

    if not sys.stdin.isatty():
        sys.exit(process_stdin(args.numbered))

    # No file and no piped input — show help
    print(__doc__.strip())
    sys.exit(0)


if __name__ == '__main__':
    main()
