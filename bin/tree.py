#!/usr/bin/env python
r"""tree.py — directory tree printer with depth, ignore, and entry-limit controls.

Usage:
    tree [PATH] [OPTIONS]

Options:
    -L, --level DEPTH         Maximum depth to recurse (default: 3)
    -d, --dirs-only           Show directories only
    -a, --all                 Include hidden files (dot-prefixed)
    --ignore PATTERNS         Comma-separated patterns to add to default ignores
    --no-default-ignores      Disable all default ignore patterns
    --max-entries NUM         Maximum total entries to display (default: 500)
    -h, --help                Show this help message and exit

Default ignores:
    .git, node_modules, __pycache__, .venv, venv, dist, build, coverage,
    .nyc_output, .next, .cache, target, bin, obj

Exit codes:
    0  success
    1  error

Examples:
    tree
    tree -L 2
    tree src -L 3
    tree -d .
    tree --ignore node_modules,.git,dist -L 4
    tree --no-default-ignores -a .
    tree --max-entries 200 .
"""

import os
import sys
import argparse

_USE_COLOR = sys.stdout.isatty()
GREEN = "\033[32m" if _USE_COLOR else ""
RESET = "\033[0m" if _USE_COLOR else ""

DEFAULT_IGNORES = {
    ".git",
    "node_modules",
    "__pycache__",
    ".venv",
    "venv",
    "dist",
    "build",
    "coverage",
    ".nyc_output",
    ".next",
    ".cache",
    "target",
    "bin",
    "obj",
}

_PIPE  = "│   "
_TEE   = "├── "
_LAST  = "└── "
_BLANK = "    "


def parse_args():
    parser = argparse.ArgumentParser(
        description="Print a directory tree.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "path", nargs="?", default=".",
        help="Root directory to print (default: current directory)",
    )
    parser.add_argument(
        "-L", "--level", type=int, default=3, metavar="DEPTH",
        help="Maximum recursion depth (default: 3)",
    )
    parser.add_argument(
        "-d", "--dirs-only", action="store_true",
        help="Show directories only",
    )
    parser.add_argument(
        "-a", "--all", action="store_true", dest="show_all",
        help="Include hidden files and directories (dot-prefixed)",
    )
    parser.add_argument(
        "--ignore", default="", metavar="PATTERNS",
        help="Comma-separated additional patterns to ignore",
    )
    parser.add_argument(
        "--no-default-ignores", action="store_true",
        help="Disable all default ignore patterns",
    )
    parser.add_argument(
        "--max-entries", type=int, default=500, metavar="NUM",
        help="Maximum total entries to display (default: 500)",
    )
    return parser.parse_args()


def build_ignore_set(args):
    ignores = set() if args.no_default_ignores else set(DEFAULT_IGNORES)
    if args.ignore:
        for pattern in args.ignore.split(","):
            pattern = pattern.strip()
            if pattern:
                ignores.add(pattern)
    return ignores


def should_skip(name, show_all, ignores):
    if not show_all and name.startswith("."):
        return True
    return name in ignores


def walk_tree(path, prefix, depth, max_depth, dirs_only, show_all, ignores, counter, max_entries):
    """Recursively print directory tree entries. Returns True if truncated."""
    if depth > max_depth:
        return False

    try:
        entries = sorted(
            os.scandir(path),
            key=lambda e: (not e.is_dir(follow_symlinks=False), e.name.lower()),
        )
    except PermissionError:
        print(prefix + _LAST + "[permission denied]")
        return False
    except OSError as exc:
        print(prefix + _LAST + "[error: {}]".format(exc.strerror))
        return False

    filtered = [
        e for e in entries
        if not should_skip(e.name, show_all, ignores)
        and (not dirs_only or e.is_dir(follow_symlinks=False))
    ]

    for index, entry in enumerate(filtered):
        if counter[0] >= max_entries:
            return True

        is_last = (index == len(filtered) - 1)
        connector = _LAST if is_last else _TEE
        extension = _BLANK if is_last else _PIPE
        is_dir = entry.is_dir(follow_symlinks=False)

        if is_dir:
            print("{}{}{}{}{}".format(prefix, connector, GREEN, entry.name, RESET))
        else:
            print("{}{}{}".format(prefix, connector, entry.name))

        counter[0] += 1

        if is_dir:
            truncated = walk_tree(
                entry.path, prefix + extension,
                depth + 1, max_depth, dirs_only, show_all,
                ignores, counter, max_entries,
            )
            if truncated:
                return True

    return False


def main():
    args = parse_args()
    root = os.path.abspath(args.path)

    if not os.path.exists(root):
        print("tree: error: path does not exist: {}".format(root), file=sys.stderr)
        sys.exit(1)
    if not os.path.isdir(root):
        print("tree: error: not a directory: {}".format(root), file=sys.stderr)
        sys.exit(1)

    ignores = build_ignore_set(args)

    print("{}{}{}".format(GREEN, root, RESET))

    counter = [0]
    truncated = walk_tree(
        root, "",
        depth=1, max_depth=args.level,
        dirs_only=args.dirs_only, show_all=args.show_all,
        ignores=ignores, counter=counter, max_entries=args.max_entries,
    )

    if truncated:
        print("\n... (truncated at {} entries — use --max-entries N or -L DEPTH to adjust)".format(
            args.max_entries,
        ))

    print("\n{} entries".format(counter[0]))
    sys.exit(0)


if __name__ == "__main__":
    main()
