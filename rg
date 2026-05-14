#!/usr/bin/env python3
"""
rg - Simple recursive file search (ripgrep-like)

Usage:
    rg PATTERN [PATH]
    rg -i pattern .
    rg -l TODO src/
    rg -n "def.*test" .
    rg --no-ignore pattern .

Options:
    -i, --ignore-case       Case-insensitive search
    -l, --files-with-matches Only show filenames with matches
    -n, --line-number       Show line numbers
    -w, --word-regexp       Match whole words only
    -c, --count             Show count of matches per file
    -C NUM, --context NUM   Show NUM lines of context
    --no-ignore             Don't respect ignore patterns

Exit codes:
    0 - Found matches
    1 - No matches found
    2 - Error occurred
"""

import sys
import os
import re
import argparse
from pathlib import Path

# Enable ANSI colors on Windows
if sys.platform == 'win32':
    os.system('')  # Initialize ANSI support on Windows

# ANSI color codes
RED = '\033[91m'
BOLD = '\033[1m'
RESET = '\033[0m'
GREEN = '\033[92m'
CYAN = '\033[96m'

# Default ignore patterns
DEFAULT_IGNORES = {
    '.git',
    'node_modules',
    '__pycache__',
    '.pytest_cache',
    '.venv',
    'venv',
    '.tox',
    'dist',
    'build',
    '.egg-info',
    'coverage',
    '.nyc_output',
}

def is_binary(path):
    """Check if file is binary by looking for null bytes in first 8KB"""
    try:
        with open(path, 'rb') as f:
            chunk = f.read(8192)
            return b'\x00' in chunk
    except (IOError, OSError):
        return True

def should_ignore(path, no_ignore=False):
    """Check if path should be ignored based on common patterns"""
    if no_ignore:
        return False
    
    parts = path.parts
    for part in parts:
        if part in DEFAULT_IGNORES:
            return True
        # Ignore hidden files/dirs (except .env, .gitignore, etc. in root)
        if part.startswith('.') and len(parts) > 1:
            return True
    
    return False

def search_file(path, pattern, opts):
    """Search a single file for pattern and print results"""
    try:
        with open(path, 'r', encoding='utf-8', errors='ignore') as f:
            lines = f.readlines()
    except (IOError, OSError, UnicodeDecodeError) as e:
        print(f"Error reading {path}: {e}", file=sys.stderr)
        return 0
    
    matches = []
    for line_num, line in enumerate(lines, 1):
        if pattern.search(line):
            matches.append((line_num, line))
    
    if not matches:
        return 0
    
    # Files-with-matches mode: just print filename
    if opts.files_with_matches:
        print(f"{GREEN}{path}{RESET}")
        return len(matches)
    
    # Count mode: print filename and count
    if opts.count:
        print(f"{GREEN}{path}{RESET}:{len(matches)}")
        return len(matches)
    
    # Normal mode: print matches with optional line numbers and context
    for line_num, line in matches:
        line = line.rstrip('\n')
        
        # Highlight the match
        highlighted = pattern.sub(lambda m: f"{RED}{BOLD}{m.group()}{RESET}", line)
        
        if opts.line_number:
            print(f"{GREEN}{path}{RESET}:{CYAN}{line_num}{RESET}:{highlighted}")
        else:
            print(f"{GREEN}{path}{RESET}:{highlighted}")
        
        # Context lines
        if opts.context > 0:
            start = max(0, line_num - opts.context - 1)
            end = min(len(lines), line_num + opts.context)
            
            for ctx_num in range(start, end):
                if ctx_num + 1 == line_num:
                    continue  # Skip the match line itself
                ctx_line = lines[ctx_num].rstrip('\n')
                if opts.line_number:
                    print(f"{GREEN}{path}{RESET}-{CYAN}{ctx_num + 1}{RESET}-{ctx_line}")
                else:
                    print(f"{GREEN}{path}{RESET}-{ctx_line}")
    
    return len(matches)

def walk_dir(root, no_ignore=False):
    """Recursively find files to search, respecting ignore patterns"""
    root_path = Path(root)
    
    if not root_path.exists():
        print(f"Error: Path '{root}' does not exist", file=sys.stderr)
        return
    
    if root_path.is_file():
        yield root_path
        return
    
    try:
        for item in root_path.rglob('*'):
            if item.is_file():
                if should_ignore(item, no_ignore):
                    continue
                if is_binary(item):
                    continue
                yield item
    except (IOError, OSError) as e:
        print(f"Error walking directory {root}: {e}", file=sys.stderr)

def parse_args():
    """Parse command line arguments"""
    # Check for help flag before parsing
    if '-h' in sys.argv or '--help' in sys.argv:
        print(__doc__)
        sys.exit(0)
    
    parser = argparse.ArgumentParser(
        description='Simple recursive file search (ripgrep-like)',
        add_help=False
    )
    
    parser.add_argument('pattern', help='Regular expression pattern to search for')
    parser.add_argument('path', nargs='?', default='.', help='Path to search (default: current directory)')
    parser.add_argument('-i', '--ignore-case', action='store_true', help='Case-insensitive search')
    parser.add_argument('-l', '--files-with-matches', action='store_true', help='Only show filenames with matches')
    parser.add_argument('-n', '--line-number', action='store_true', help='Show line numbers')
    parser.add_argument('-w', '--word-regexp', action='store_true', help='Match whole words only')
    parser.add_argument('-c', '--count', action='store_true', help='Show count of matches per file')
    parser.add_argument('-C', '--context', type=int, default=0, metavar='NUM', help='Show NUM lines of context')
    parser.add_argument('--no-ignore', action='store_true', help="Don't respect ignore patterns")
    
    return parser.parse_args()

def main():
    """Main entry point"""
    args = parse_args()
    
    # Build regex pattern
    pattern_str = args.pattern
    if args.word_regexp:
        pattern_str = r'\b' + pattern_str + r'\b'
    
    flags = re.IGNORECASE if args.ignore_case else 0
    try:
        pattern = re.compile(pattern_str, flags)
    except re.error as e:
        print(f"Error: Invalid regex pattern: {e}", file=sys.stderr)
        return 2
    
    # Search files
    total_matches = 0
    opts = argparse.Namespace(
        files_with_matches=args.files_with_matches,
        count=args.count,
        line_number=args.line_number,
        context=args.context
    )
    
    try:
        for file_path in walk_dir(args.path, args.no_ignore):
            matches = search_file(file_path, pattern, opts)
            total_matches += matches
    except KeyboardInterrupt:
        print("\nInterrupted", file=sys.stderr)
        return 2
    
    # Exit with appropriate code
    return 0 if total_matches > 0 else 1

if __name__ == '__main__':
    sys.exit(main())
