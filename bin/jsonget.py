#!/usr/bin/env python
r"""
jsonget - Extract a value from JSON by dotted path for Git-Bash

Usage:
  jsonget [OPTIONS] PATH [FILE]
  command | jsonget [OPTIONS] PATH

Options:
  -r, --raw         Print strings without JSON quotes
  -d, --default VAL Default value if path not found (instead of error)
  -h, --help        Show this help and exit
  --test            Run self-tests

Examples:
  echo '{"name":"Ada"}' | jsonget name          # "Ada"
  echo '{"name":"Ada"}' | jsonget -r name        # Ada
  echo '{"a":{"b":1}}' | jsonget a.b             # 1
  echo '{"items":[1,2,3]}' | jsonget items.0     # 1
  jsonget -d unknown missing_key data.json        # unknown
  cat config.json | jsonget server.host

Exit codes:
  0  path found and value printed
  1  path not found, invalid JSON, or read error
  2  invalid arguments
"""

import sys
import os
import json
import argparse

# ── ANSI color (TTY only) ─────────────────────────────────────────────────────
_IS_TTY = sys.stdout.isatty()

def _c(code, text):
    if not _IS_TTY:
        return text
    return f'\033[{code}m{text}\033[0m'

def red(t):     return _c('31', t)
def bold(t):    return _c('1', t)
def dim(t):     return _c('2', t)
def cyan(t):    return _c('36', t)


# ── Core logic ────────────────────────────────────────────────────────────────

def navigate(data, path):
    """
    Walk `data` following dotted `path` segments.
    Numeric segments are treated as array indices.
    Returns (value, found: bool).
    """
    if not path or path == '.':
        return data, True

    segments = path.split('.')
    current = data
    for seg in segments:
        if isinstance(current, dict):
            if seg not in current:
                return None, False
            current = current[seg]
        elif isinstance(current, list):
            try:
                idx = int(seg)
            except ValueError:
                return None, False
            if idx < 0 or idx >= len(current):
                return None, False
            current = current[idx]
        else:
            # Scalar — cannot descend further
            return None, False
    return current, True


def process(source_text, path, args):
    """Parse JSON, navigate to path, print result. Returns exit code."""
    try:
        data = json.loads(source_text)
    except json.JSONDecodeError as e:
        print(f'jsonget: invalid JSON: {e}', file=sys.stderr)
        return 1

    value, found = navigate(data, path)

    if not found:
        if args.default is not None:
            print(args.default)
            return 0
        print(f"jsonget: path '{path}' not found", file=sys.stderr)
        return 1

    if args.raw and isinstance(value, str):
        print(value)
    else:
        print(json.dumps(value, ensure_ascii=False))
    return 0


# ── Self-tests ────────────────────────────────────────────────────────────────

def run_tests():
    import tempfile
    import subprocess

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
            input=stdin_text,
        )

    # Test 1: simple key lookup returns quoted string
    r = run('name', stdin_text='{"name":"Ada"}')
    check(1, 'simple key returns quoted string "Ada"',
          r.returncode == 0 and r.stdout.strip() == '"Ada"')

    # Test 2: -r strips quotes from string value
    r = run('-r', 'name', stdin_text='{"name":"Ada"}')
    check(2, '-r returns bare string Ada',
          r.returncode == 0 and r.stdout.strip() == 'Ada')

    # Test 3: nested dotted path
    r = run('nested.value', stdin_text='{"nested":{"value":42}}')
    check(3, 'nested.value returns 42',
          r.returncode == 0 and r.stdout.strip() == '42')

    # Test 4: array index via numeric segment
    r = run('items.0', stdin_text='{"items":[1,2,3]}')
    check(4, 'items.0 returns 1',
          r.returncode == 0 and r.stdout.strip() == '1')

    # Test 5: missing path without --default exits 1
    r = run('missing', stdin_text='{"a":1}')
    check(5, 'missing path exits 1',
          r.returncode == 1)

    # Test 6: missing path with --default prints fallback, exits 0
    r = run('-d', 'fallback', 'missing', stdin_text='{"a":1}')
    check(6, '-d fallback prints fallback and exits 0',
          r.returncode == 0 and r.stdout.strip() == 'fallback')

    # Test 7: --help exits 0
    r = run('--help')
    check(7, '--help exits 0',
          r.returncode == 0 and 'jsonget' in r.stdout.lower())

    # Test 8: invalid JSON exits 1
    r = run('key', stdin_text='not json')
    check(8, 'invalid JSON exits 1',
          r.returncode == 1)

    # Test 9: file argument works
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
        f.write('{"city":"Paris"}')
        tmp = f.name
    try:
        r = run('-r', 'city', tmp)
        check(9, 'file argument works, -r city returns Paris',
              r.returncode == 0 and r.stdout.strip() == 'Paris')
    finally:
        os.unlink(tmp)

    # Test 10: deeply nested path
    r = run('a.b.c', stdin_text='{"a":{"b":{"c":"deep"}}}')
    check(10, 'deeply nested a.b.c returns "deep"',
          r.returncode == 0 and r.stdout.strip() == '"deep"')

    # Test 11: boolean value
    r = run('flag', stdin_text='{"flag":true}')
    check(11, 'boolean value returns true',
          r.returncode == 0 and r.stdout.strip() == 'true')

    # Test 12: null value
    r = run('val', stdin_text='{"val":null}')
    check(12, 'null value returns null',
          r.returncode == 0 and r.stdout.strip() == 'null')

    print(f'\nResults: {passed} passed, {failed} failed')
    return 0 if failed == 0 else 1


# ── Argument parsing ──────────────────────────────────────────────────────────

def build_parser():
    p = argparse.ArgumentParser(
        prog='jsonget',
        description='Extract a value from JSON by dotted path',
        add_help=False,
    )
    p.add_argument('path', nargs='?', metavar='PATH',
                   help='Dotted path to extract (e.g. nested.key or items.0)')
    p.add_argument('file', nargs='?', metavar='FILE',
                   help='JSON file to read (default: stdin)')
    p.add_argument('-r', '--raw', action='store_true',
                   help='Print strings without JSON quotes')
    p.add_argument('-d', '--default', metavar='VAL', default=None,
                   help='Default value if path not found')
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

    if args.path is None:
        print('jsonget: PATH argument is required', file=sys.stderr)
        sys.exit(2)

    # Read input
    if args.file:
        try:
            with open(args.file, 'r', encoding='utf-8') as f:
                source = f.read()
        except OSError as e:
            print(f'jsonget: {args.file}: {e.strerror}', file=sys.stderr)
            sys.exit(1)
    elif not sys.stdin.isatty():
        try:
            source = sys.stdin.read()
        except KeyboardInterrupt:
            sys.exit(0)
    else:
        print(__doc__.strip())
        sys.exit(0)

    sys.exit(process(source, args.path, args))


if __name__ == '__main__':
    main()
