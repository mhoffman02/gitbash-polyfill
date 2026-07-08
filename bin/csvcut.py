#!/usr/bin/env python
r"""
csvcut - Select specific columns from a CSV by name

Usage:
  csvcut COLUMNS [FILE]
  command | csvcut COLUMNS

Arguments:
  COLUMNS   Comma-separated column names to keep (e.g. name,status)

Options:
  -h, --help    Show help and exit
  --test        Run self-tests

Examples:
  csvcut name,status data.csv
  cat data.csv | csvcut name,email

Exit codes:
  0  success
  1  column not found, read error
  2  invalid arguments (no COLUMNS given)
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

def cut_csv(reader, writer, columns):
    """
    Read from csv.reader, output only the requested columns in requested order.
    columns: list of column name strings.
    Returns exit code.
    """
    try:
        header = next(reader, None)
    except csv.Error as e:
        print(red(f'csvcut: CSV parse error: {e}'), file=sys.stderr)
        return 1

    if header is None:
        print(red('csvcut: empty input'), file=sys.stderr)
        return 1

    # Resolve column indices in requested order (dict lookup: O(1) vs O(n) per col)
    header_map = {col: i for i, col in enumerate(header)}
    indices = []
    for col in columns:
        if col not in header_map:
            print(red(f"csvcut: column '{col}' not found"), file=sys.stderr)
            return 1
        indices.append(header_map[col])

    # Write header in requested order
    writer.writerow([header[i] for i in indices])

    try:
        for row in reader:
            writer.writerow([row[i] if i < len(row) else '' for i in indices])
    except csv.Error as e:
        print(red(f'csvcut: CSV parse error: {e}'), file=sys.stderr)
        return 1

    return 0


def _make_writer():
    """Return a csv.writer that writes to stdout without double newlines on Windows."""
    class _RowPrinter:
        def write(self, s):
            sys.stdout.write(s.rstrip('\r\n') + '\n')
    return csv.writer(_RowPrinter())


def process_file(path, columns):
    """Open a file and output selected columns. Returns exit code."""
    try:
        with open(path, 'r', encoding='utf-8', errors='replace', newline='') as f:
            reader = csv.reader(f)
            writer = _make_writer()
            return cut_csv(reader, writer, columns)
    except OSError as e:
        print(red(f'csvcut: {path}: {e.strerror}'), file=sys.stderr)
        return 1


def process_stdin(columns):
    """Read CSV from stdin and output selected columns. Returns exit code."""
    try:
        reader = csv.reader(sys.stdin)
        writer = _make_writer()
        return cut_csv(reader, writer, columns)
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

    sample_csv = 'name,email,status\nAda,a@b.com,active\nBob,b@c.com,inactive\n'

    # Test 1: basic column selection
    r = run('name,status', stdin_text=sample_csv)
    lines = r.stdout.strip().splitlines()
    check(1, 'name,status: header and first data row correct',
          r.returncode == 0 and lines[0] == 'name,status' and lines[1] == 'Ada,active')

    # Test 2: missing column exits 1
    r = run('name,missing_col', stdin_text=sample_csv)
    check(2, 'missing column exits 1',
          r.returncode == 1 and 'missing_col' in r.stderr)

    # Test 3: --help exits 0
    r = run('--help')
    check(3, '--help exits 0', r.returncode == 0 and 'csvcut' in r.stdout)

    # Test 4: output order matches requested order (not CSV order)
    r = run('status,name', stdin_text=sample_csv)
    lines = r.stdout.strip().splitlines()
    check(4, 'output order matches requested order (status,name)',
          r.returncode == 0 and lines[0] == 'status,name' and lines[1] == 'active,Ada')

    # Test 5: no COLUMNS argument exits 2
    r = run(stdin_text=sample_csv)
    check(5, 'no COLUMNS argument exits 2', r.returncode == 2)

    # Test 6: file argument works
    with tempfile.NamedTemporaryFile(mode='w', suffix='.csv', delete=False, newline='') as f:
        f.write(sample_csv)
        tmp = f.name
    try:
        r = run('email', tmp)
        lines = r.stdout.strip().splitlines()
        check(6, 'file arg: single column extracted',
              r.returncode == 0 and lines[0] == 'email' and lines[1] == 'a@b.com')
    finally:
        os.unlink(tmp)

    # Test 7: single column from stdin
    r = run('email', stdin_text=sample_csv)
    lines = r.stdout.strip().splitlines()
    check(7, 'single column: correct header and values',
          r.returncode == 0 and lines == ['email', 'a@b.com', 'b@c.com'])

    # Test 8: quoted fields handled correctly
    quoted_csv = 'name,note,score\n"Smith, John","has, commas",95\n'
    r = run('name,score', stdin_text=quoted_csv)
    lines = r.stdout.strip().splitlines()
    check(8, 'quoted fields with commas handled correctly',
          r.returncode == 0 and 'Smith' in lines[1] and '95' in lines[1])

    print(f'\nResults: {passed} passed, {failed} failed')
    return 0 if failed == 0 else 1


# ── Argument parsing ──────────────────────────────────────────────────────────

def build_parser():
    p = argparse.ArgumentParser(
        prog='csvcut',
        description='Select specific columns from a CSV by name',
        add_help=False,
    )
    p.add_argument('columns', nargs='?', metavar='COLUMNS',
                   help='Comma-separated column names to keep')
    p.add_argument('file', nargs='?', metavar='FILE',
                   help='CSV file to read (default: stdin)')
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

    if not args.columns:
        print('csvcut: COLUMNS argument is required', file=sys.stderr)
        print('Usage: csvcut COLUMNS [FILE]', file=sys.stderr)
        sys.exit(2)

    columns = [c.strip() for c in args.columns.split(',') if c.strip()]
    if not columns:
        print('csvcut: COLUMNS must contain at least one column name', file=sys.stderr)
        sys.exit(2)

    if args.file:
        sys.exit(process_file(args.file, columns))

    if not sys.stdin.isatty():
        sys.exit(process_stdin(columns))

    # No file and no piped input — show help
    print(__doc__.strip())
    sys.exit(0)


if __name__ == '__main__':
    main()
