#!/usr/bin/env python
r"""
csvhead - Show first N rows of a CSV (header-aware)

Usage:
  csvhead [OPTIONS] [FILE]
  command | csvhead [OPTIONS]

Options:
  -n, --lines N     Number of data rows to show (default: 10, not counting header)
  -h, --help        Show help and exit
  --test            Run self-tests

Examples:
  csvhead data.csv
  csvhead -n 5 data.csv
  cat data.csv | csvhead -n 3

Exit codes:
  0  success
  1  read error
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

def head_csv(reader, writer, n):
    """
    Read from csv.reader, write header + up to n data rows to csv.writer.
    Returns exit code.
    """
    try:
        header = next(reader, None)
    except csv.Error as e:
        print(red(f'csvhead: CSV parse error: {e}'), file=sys.stderr)
        return 1

    if header is None:
        print(red('csvhead: empty input'), file=sys.stderr)
        return 1

    writer.writerow(header)

    count = 0
    try:
        for row in reader:
            if count >= n:
                break
            writer.writerow(row)
            count += 1
    except csv.Error as e:
        print(red(f'csvhead: CSV parse error: {e}'), file=sys.stderr)
        return 1

    return 0


def _make_writer():
    """Return a csv.writer that writes to stdout without double newlines on Windows."""
    import io
    # csv.writer needs a file opened with newline='' to avoid \r\r\n on Windows.
    # sys.stdout is already in text mode, so we write rows manually via print.
    class _RowPrinter:
        def write(self, s):
            # csv.writer calls write() with the full row string including \r\n;
            # strip trailing whitespace and re-print with the platform newline.
            sys.stdout.write(s.rstrip('\r\n') + '\n')
        def __init__(self):
            pass
    return csv.writer(_RowPrinter())


def process_file(path, n):
    """Open a file and print its header + first n data rows. Returns exit code."""
    try:
        with open(path, 'r', encoding='utf-8', errors='replace', newline='') as f:
            reader = csv.reader(f)
            writer = _make_writer()
            return head_csv(reader, writer, n)
    except OSError as e:
        print(red(f'csvhead: {path}: {e.strerror}'), file=sys.stderr)
        return 1


def process_stdin(n):
    """Read CSV from stdin and print header + first n data rows. Returns exit code."""
    try:
        reader = csv.reader(sys.stdin)
        writer = _make_writer()
        return head_csv(reader, writer, n)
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

    csv_5rows = 'id,name,score\n1,Alice,95\n2,Bob,87\n3,Carol,72\n4,Dave,88\n5,Eve,91\n'

    # Test 1: -n 2 → header + 2 rows = 3 lines
    r = run('-n', '2', stdin_text=csv_5rows)
    lines = r.stdout.strip().splitlines()
    check(1, '-n 2 yields header + 2 data rows (3 lines total)',
          r.returncode == 0 and len(lines) == 3 and lines[0] == 'id,name,score')

    # Test 2: default 10 rows — 5-row CSV returns all 5 data rows + header
    r = run(stdin_text=csv_5rows)
    lines = r.stdout.strip().splitlines()
    check(2, 'default -n 10 returns all rows when CSV has fewer',
          r.returncode == 0 and len(lines) == 6)

    # Test 3: --help exits 0
    r = run('--help')
    check(3, '--help exits 0', r.returncode == 0 and 'csvhead' in r.stdout)

    # Test 4: -n 0 → header only
    r = run('-n', '0', stdin_text=csv_5rows)
    lines = r.stdout.strip().splitlines()
    check(4, '-n 0 yields header only (1 line)',
          r.returncode == 0 and len(lines) == 1 and lines[0] == 'id,name,score')

    # Test 5: file argument works
    with tempfile.NamedTemporaryFile(mode='w', suffix='.csv', delete=False, newline='') as f:
        f.write(csv_5rows)
        tmp = f.name
    try:
        r = run('-n', '3', tmp)
        lines = r.stdout.strip().splitlines()
        check(5, 'file arg: header + 3 rows',
              r.returncode == 0 and len(lines) == 4 and lines[0] == 'id,name,score')
    finally:
        os.unlink(tmp)

    # Test 6: quoted fields preserved
    quoted_csv = 'name,note\n"Smith, John","has, commas"\n"Doe, Jane","also, commas"\n'
    r = run('-n', '1', stdin_text=quoted_csv)
    lines = r.stdout.strip().splitlines()
    check(6, 'quoted fields with commas preserved correctly',
          r.returncode == 0 and len(lines) == 2 and 'Smith' in lines[1])

    # Test 7: invalid -n value exits 2
    r = run('-n', 'abc', stdin_text=csv_5rows)
    check(7, 'non-integer -n exits 2', r.returncode == 2)

    print(f'\nResults: {passed} passed, {failed} failed')
    return 0 if failed == 0 else 1


# ── Argument parsing ──────────────────────────────────────────────────────────

def build_parser():
    p = argparse.ArgumentParser(
        prog='csvhead',
        description='Show first N rows of a CSV (header-aware)',
        add_help=False,
    )
    p.add_argument('file', nargs='?', metavar='FILE',
                   help='CSV file to read (default: stdin)')
    p.add_argument('-n', '--lines', type=int, default=10, metavar='N',
                   help='Number of data rows to show (default: 10)')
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

    if args.lines < 0:
        print('csvhead: -n must be a non-negative integer', file=sys.stderr)
        sys.exit(2)

    if args.file:
        sys.exit(process_file(args.file, args.lines))

    if not sys.stdin.isatty():
        sys.exit(process_stdin(args.lines))

    # No file and no piped input — show help
    print(__doc__.strip())
    sys.exit(0)


if __name__ == '__main__':
    main()
