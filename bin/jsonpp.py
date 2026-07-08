#!/usr/bin/env python
r"""
jsonpp - Pretty-print JSON with color for Git-Bash

Usage:
  jsonpp [OPTIONS] [FILE]
  command | jsonpp [OPTIONS]

Options:
  -c, --compact     Compact output (no indentation)
  -i, --indent N    Indent width (default: 2)
  --no-color        Disable color output
  -h, --help        Show this help and exit
  --test            Run self-tests

Examples:
  jsonpp data.json                  # pretty-print with color
  cat data.json | jsonpp            # pipe input
  jsonpp -c data.json               # compact single-line output
  jsonpp -i 4 data.json             # 4-space indentation
  curl -s https://api.example.com/data | jsonpp

Exit codes:
  0  success
  1  invalid JSON or read error
  2  invalid arguments
"""

import sys
import os
import re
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
def green(t):   return _c('32', t)
def yellow(t):  return _c('33', t)

# ── Colorize formatted JSON ───────────────────────────────────────────────────

# Regex patterns applied in order to the formatted JSON string.
# Each pattern captures a token type and we replace it with a colored version.
_KEY_RE     = re.compile(r'("(?:[^"\\]|\\.)*")(\s*:)')
_STRING_RE  = re.compile(r'(?<![:\s])("(?:[^"\\]|\\.)*")')
_NUMBER_RE  = re.compile(r'\b(-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)\b')
_BOOL_RE    = re.compile(r'\b(true|false|null)\b')


def colorize(text):
    """Apply ANSI colors to a formatted JSON string."""
    # We process line by line to avoid cross-line regex confusion.
    out_lines = []
    for line in text.splitlines():
        # Keys: "key":
        line = _KEY_RE.sub(lambda m: cyan(m.group(1)) + m.group(2), line)
        # String values (not keys — keys already replaced, remaining quotes are values)
        line = _STRING_RE.sub(lambda m: green(m.group(1)), line)
        # Numbers
        line = _NUMBER_RE.sub(lambda m: yellow(m.group(1)), line)
        # Booleans and null
        line = _BOOL_RE.sub(lambda m: red(m.group(1)), line)
        out_lines.append(line)
    return '\n'.join(out_lines)


# ── Core logic ────────────────────────────────────────────────────────────────

def process(source_text, args):
    """Parse and format JSON from source_text. Returns exit code."""
    try:
        data = json.loads(source_text)
    except json.JSONDecodeError as e:
        print(f'jsonpp: invalid JSON: {e}', file=sys.stderr)
        return 1

    if args.compact:
        formatted = json.dumps(data, separators=(',', ':'))
    else:
        formatted = json.dumps(data, indent=args.indent, ensure_ascii=False)

    use_color = _IS_TTY and not args.no_color
    if use_color:
        formatted = colorize(formatted)

    print(formatted)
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

    # Test 1: valid JSON via stdin exits 0 and output contains the key
    r = run(stdin_text='{"a":1}')
    check(1, 'valid JSON stdin exits 0 and contains "a"',
          r.returncode == 0 and '"a"' in r.stdout)

    # Test 2: invalid JSON exits 1
    r = run(stdin_text='not json')
    check(2, 'invalid JSON exits 1',
          r.returncode == 1)

    # Test 3: --help exits 0
    r = run('--help')
    check(3, '--help exits 0',
          r.returncode == 0 and 'jsonpp' in r.stdout.lower())

    # Test 4: -c produces single-line output
    r = run('-c', stdin_text='{"a": 1, "b": 2}')
    lines = [l for l in r.stdout.strip().splitlines() if l.strip()]
    check(4, '-c produces single-line output',
          r.returncode == 0 and len(lines) == 1)

    # Test 5: file argument works
    with tempfile.NamedTemporaryFile(mode='w', suffix='.json', delete=False) as f:
        f.write('{"hello": "world"}')
        tmp = f.name
    try:
        r = run(tmp)
        check(5, 'file argument works and contains key',
              r.returncode == 0 and '"hello"' in r.stdout)
    finally:
        os.unlink(tmp)

    # Test 6: --indent 4 produces 4-space indentation
    r = run('--indent', '4', stdin_text='{"x":1}')
    check(6, '--indent 4 produces 4-space indentation',
          r.returncode == 0 and '    "x"' in r.stdout)

    # Test 7: --no-color does not affect exit code
    r = run('--no-color', stdin_text='{"z":99}')
    check(7, '--no-color exits 0 and contains key',
          r.returncode == 0 and '"z"' in r.stdout)

    # Test 8: nonexistent file exits 1
    r = run('/nonexistent/path/file.json')
    check(8, 'nonexistent file exits 1', r.returncode == 1)

    print(f'\nResults: {passed} passed, {failed} failed')
    return 0 if failed == 0 else 1


# ── Argument parsing ──────────────────────────────────────────────────────────

def build_parser():
    p = argparse.ArgumentParser(
        prog='jsonpp',
        description='Pretty-print JSON with color',
        add_help=False,
    )
    p.add_argument('file', nargs='?', metavar='FILE',
                   help='JSON file to read (default: stdin)')
    p.add_argument('-c', '--compact', action='store_true',
                   help='Compact output (no indentation)')
    p.add_argument('-i', '--indent', type=int, default=2, metavar='N',
                   help='Indent width (default: 2)')
    p.add_argument('--no-color', action='store_true',
                   help='Disable color output')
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

    if args.indent < 0:
        print('jsonpp: --indent must be a non-negative integer', file=sys.stderr)
        sys.exit(2)

    # Read input
    if args.file:
        try:
            with open(args.file, 'r', encoding='utf-8') as f:
                source = f.read()
        except OSError as e:
            print(f'jsonpp: {args.file}: {e.strerror}', file=sys.stderr)
            sys.exit(1)
    elif not sys.stdin.isatty():
        try:
            source = sys.stdin.read()
        except KeyboardInterrupt:
            sys.exit(0)
    else:
        print(__doc__.strip())
        sys.exit(0)

    sys.exit(process(source, args))


if __name__ == '__main__':
    main()
