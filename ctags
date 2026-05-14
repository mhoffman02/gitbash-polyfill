#!/usr/bin/env python3
"""
ctags - Generate code navigation tags

Usage:
    ctags -R .
    ctags -o mytags file.py
    ctags src/*.js
    ctags -a -R src/

Options:
    -R, --recursive         Recursively scan directories
    -o FILE, --output FILE  Write tags to FILE (default: tags)
    -a, --append            Append to existing tags file

Exit codes:
    0 - Success
    1 - No files found
    2 - Error occurred
"""

import sys
import os
import re
import argparse
from pathlib import Path

# Language patterns: (regex, type)
PATTERNS = {
    '.py': [
        (r'^\s*def\s+(\w+)', 'function'),
        (r'^\s*class\s+(\w+)', 'class'),
        (r'^\s*async\s+def\s+(\w+)', 'function'),
    ],
    '.js': [
        (r'^\s*function\s+(\w+)', 'function'),
        (r'^\s*class\s+(\w+)', 'class'),
        (r'^\s*const\s+(\w+)\s*=\s*function', 'function'),
        (r'^\s*const\s+(\w+)\s*=\s*\([^)]*\)\s*=>', 'function'),
        (r'^\s*let\s+(\w+)\s*=\s*function', 'function'),
        (r'^\s*var\s+(\w+)\s*=\s*function', 'function'),
        (r'^\s*export\s+function\s+(\w+)', 'function'),
        (r'^\s*export\s+class\s+(\w+)', 'class'),
    ],
    '.mjs': [
        (r'^\s*function\s+(\w+)', 'function'),
        (r'^\s*class\s+(\w+)', 'class'),
        (r'^\s*const\s+(\w+)\s*=\s*function', 'function'),
        (r'^\s*const\s+(\w+)\s*=\s*\([^)]*\)\s*=>', 'function'),
        (r'^\s*export\s+function\s+(\w+)', 'function'),
        (r'^\s*export\s+class\s+(\w+)', 'class'),
    ],
    '.ts': [
        (r'^\s*function\s+(\w+)', 'function'),
        (r'^\s*class\s+(\w+)', 'class'),
        (r'^\s*interface\s+(\w+)', 'interface'),
        (r'^\s*type\s+(\w+)\s*=', 'type'),
        (r'^\s*const\s+(\w+)\s*=\s*function', 'function'),
        (r'^\s*const\s+(\w+)\s*=\s*\([^)]*\)\s*=>', 'function'),
        (r'^\s*export\s+function\s+(\w+)', 'function'),
        (r'^\s*export\s+class\s+(\w+)', 'class'),
        (r'^\s*export\s+interface\s+(\w+)', 'interface'),
    ],
    '.tsx': [
        (r'^\s*function\s+(\w+)', 'function'),
        (r'^\s*class\s+(\w+)', 'class'),
        (r'^\s*interface\s+(\w+)', 'interface'),
        (r'^\s*type\s+(\w+)\s*=', 'type'),
        (r'^\s*const\s+(\w+)\s*=\s*\([^)]*\)\s*=>', 'function'),
        (r'^\s*export\s+function\s+(\w+)', 'function'),
        (r'^\s*export\s+class\s+(\w+)', 'class'),
    ],
    '.java': [
        (r'^\s*(public|private|protected)?\s*class\s+(\w+)', 'class'),
        (r'^\s*(public|private|protected)?\s*interface\s+(\w+)', 'interface'),
        (r'^\s*(public|private|protected)?\s+\w+\s+(\w+)\s*\(', 'method'),
    ],
    '.c': [
        (r'^\w+\s+(\w+)\s*\([^)]*\)\s*\{', 'function'),
        (r'^struct\s+(\w+)', 'struct'),
    ],
    '.cpp': [
        (r'^\w+\s+(\w+)\s*\([^)]*\)\s*\{', 'function'),
        (r'^class\s+(\w+)', 'class'),
        (r'^struct\s+(\w+)', 'struct'),
    ],
    '.h': [
        (r'^\w+\s+(\w+)\s*\([^)]*\);', 'function'),
        (r'^class\s+(\w+)', 'class'),
        (r'^struct\s+(\w+)', 'struct'),
    ],
    '.hpp': [
        (r'^\w+\s+(\w+)\s*\([^)]*\)', 'function'),
        (r'^class\s+(\w+)', 'class'),
        (r'^struct\s+(\w+)', 'struct'),
    ],
    '.rb': [
        (r'^\s*def\s+(\w+)', 'method'),
        (r'^\s*class\s+(\w+)', 'class'),
        (r'^\s*module\s+(\w+)', 'module'),
    ],
    '.go': [
        (r'^func\s+(\w+)', 'function'),
        (r'^func\s+\(\w+\s+\*?\w+\)\s+(\w+)', 'method'),
        (r'^type\s+(\w+)\s+struct', 'struct'),
        (r'^type\s+(\w+)\s+interface', 'interface'),
    ],
    '.rs': [
        (r'^fn\s+(\w+)', 'function'),
        (r'^pub\s+fn\s+(\w+)', 'function'),
        (r'^struct\s+(\w+)', 'struct'),
        (r'^enum\s+(\w+)', 'enum'),
        (r'^trait\s+(\w+)', 'trait'),
    ],
    '.php': [
        (r'^\s*function\s+(\w+)', 'function'),
        (r'^\s*class\s+(\w+)', 'class'),
        (r'^\s*(public|private|protected)\s+function\s+(\w+)', 'method'),
    ],
}

# Default ignore patterns
DEFAULT_IGNORES = {
    '.git',
    'node_modules',
    '__pycache__',
    '.pytest_cache',
    '.venv',
    'venv',
    'dist',
    'build',
    '.next',
    'coverage',
}


def parse_args():
    """Parse command line arguments."""
    parser = argparse.ArgumentParser(
        description='Generate code navigation tags',
        add_help=True
    )
    parser.add_argument(
        'paths',
        nargs='*',
        default=['.'],
        help='Files or directories to scan'
    )
    parser.add_argument(
        '-R', '--recursive',
        action='store_true',
        help='Recursively scan directories'
    )
    parser.add_argument(
        '-o', '--output',
        default='tags',
        help='Output file (default: tags)'
    )
    parser.add_argument(
        '-a', '--append',
        action='store_true',
        help='Append to existing tags file'
    )
    
    return parser.parse_args()


def should_ignore(path):
    """Check if path should be ignored."""
    parts = path.parts
    for part in parts:
        if part in DEFAULT_IGNORES or part.startswith('.'):
            return True
    return False


def get_files(paths, recursive=False):
    """Get list of files to scan."""
    files = []
    
    for path_str in paths:
        path = Path(path_str)
        
        if not path.exists():
            print(f"Warning: {path} does not exist", file=sys.stderr)
            continue
        
        if path.is_file():
            files.append(path)
        elif path.is_dir():
            if recursive:
                # Recursively find all files
                for item in path.rglob('*'):
                    if item.is_file() and not should_ignore(item):
                        files.append(item)
            else:
                # Only top-level files
                for item in path.iterdir():
                    if item.is_file():
                        files.append(item)
    
    return files


def extract_tags(file_path):
    """Extract tags from a file."""
    tags = []
    suffix = file_path.suffix.lower()
    
    # Check if we have patterns for this file type
    if suffix not in PATTERNS:
        return tags
    
    try:
        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            lines = f.readlines()
    except (PermissionError, OSError) as e:
        print(f"Warning: Cannot read {file_path}: {e}", file=sys.stderr)
        return tags
    
    patterns = PATTERNS[suffix]
    
    for line_num, line in enumerate(lines, start=1):
        line_stripped = line.rstrip('\n\r')
        
        for pattern, tag_type in patterns:
            match = re.match(pattern, line_stripped)
            if match:
                # Get the symbol name (last group in match)
                groups = match.groups()
                symbol = groups[-1] if groups else None
                
                if symbol:
                    # Create search pattern (escape special regex chars)
                    search_pattern = re.escape(line_stripped)
                    tags.append({
                        'symbol': symbol,
                        'file': str(file_path),
                        'line': line_num,
                        'pattern': f'/^{search_pattern}$/',
                        'type': tag_type
                    })
                break  # Only match first pattern per line
    
    return tags


def format_tag(tag):
    """Format a tag entry for the tags file."""
    # Standard ctags format: symbol\tfile\tpattern
    return f"{tag['symbol']}\t{tag['file']}\t{tag['pattern']}"


def write_tags(tags, output_file, append=False):
    """Write tags to output file."""
    mode = 'a' if append else 'w'
    
    try:
        with open(output_file, mode, encoding='utf-8') as f:
            for tag in tags:
                f.write(format_tag(tag) + '\n')
    except (PermissionError, OSError) as e:
        print(f"Error: Cannot write to {output_file}: {e}", file=sys.stderr)
        return False
    
    return True


def main():
    """Main entry point."""
    args = parse_args()
    
    # Get files to scan
    files = get_files(args.paths, args.recursive)
    
    if not files:
        print("Error: No files found to scan", file=sys.stderr)
        return 1
    
    # Extract tags from all files
    all_tags = []
    for file_path in files:
        tags = extract_tags(file_path)
        all_tags.extend(tags)
    
    if not all_tags:
        print("Warning: No tags found", file=sys.stderr)
        # Still create empty file
        if not args.append:
            try:
                Path(args.output).touch()
            except (PermissionError, OSError) as e:
                print(f"Error: Cannot create {args.output}: {e}", file=sys.stderr)
                return 2
        return 0
    
    # Sort tags alphabetically by symbol name
    all_tags.sort(key=lambda t: t['symbol'].lower())
    
    # Write tags file
    if not write_tags(all_tags, args.output, args.append):
        return 2
    
    # Print summary
    file_count = len(set(tag['file'] for tag in all_tags))
    print(f"Generated {len(all_tags)} tags from {file_count} files -> {args.output}")
    
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except KeyboardInterrupt:
        print("\nInterrupted", file=sys.stderr)
        sys.exit(2)
    except Exception as e:
        print(f"Error: {e}", file=sys.stderr)
        sys.exit(2)
