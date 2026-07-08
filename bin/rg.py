#!/usr/bin/env python3
r"""
rg - Enhanced recursive file search (ripgrep-like) for Git-Bash

Usage:
    rg PATTERN [PATH [PATH ...]]
    rg -i pattern .
    rg -l TODO src/
    rg -n "def.*test" .
    rg -t py pattern .
    rg -T py pattern .
    rg --no-ignore pattern .
    rg -A 2 -B 3 pattern .
    rg --stats pattern .

Options:
    -i, --ignore-case           Case-insensitive search
    -l, --files-with-matches    Only show filenames with matches
    -L, --files-without-matches Only show filenames WITHOUT matches
    -n, --line-number           Show line numbers (default: on)
    -N, --no-line-number        Suppress line numbers
    -w, --word-regexp           Match whole words only
    -c, --count                 Show count of matches per file
    -C NUM, --context NUM       Show NUM lines of context (before and after)
    -A NUM, --after-context NUM Show NUM lines after match
    -B NUM, --before-context NUM Show NUM lines before match
    -t TYPE, --type TYPE        Search only files of TYPE (e.g. py, js, txt)
    -T TYPE, --type-not TYPE    Exclude files of TYPE
    -g GLOB, --glob GLOB        Include/exclude files matching GLOB
    -m NUM, --max-count NUM     Stop after NUM matches per file
    --max-depth NUM             Maximum directory depth to recurse
    --hidden                    Search hidden files and directories
    --no-ignore                 Don't respect ignore patterns
    --follow                    Follow symbolic links
    --stats                     Show search statistics summary
    -q, --quiet                 Suppress output, only set exit code
    --color WHEN                Color output: always, never, auto (default: auto)
    -o, --only-matching         Print only the matched parts of lines
    -v, --invert-match          Invert match: show non-matching lines
    -F, --fixed-strings         Treat pattern as literal string, not regex
    -e PATTERN, --regexp PATTERN Additional patterns (OR logic)
    --encoding ENC              Specify file encoding (default: utf-8)
    -p, --pretty                Force pretty output (headers, separators)
    -H, --with-filename         Always print filename
    --no-filename               Suppress filename in output
    --null                      Separate filenames with NUL (for xargs -0)

Exit codes:
    0 - Found matches
    1 - No matches found
    2 - Error occurred

Examples:
    # ── Basic search ──────────────────────────────────────────────────────────
    rg 'pattern' .                        # search current directory recursively
    rg -i 'hello' .                       # case-insensitive match
    rg -w 'error' .                       # whole-word match only
    rg -F 'some.literal(text)' .          # fixed string, no regex interpretation
    rg -v 'debug' .                       # show lines that do NOT match

    # ── File selection ────────────────────────────────────────────────────────
    rg -l 'gsa\.usai\.gov' .              # list files containing proxy URL
    rg -L 'TODO' src/                     # list files with no TODOs
    rg -t sh '^[a-z_]+\(\)' .            # shell files only — find all function defs
    rg -t py -t js 'import' .            # python AND js files — find imports
    rg -T json 'password' .              # exclude json files from search
    rg -g '*.sh' 'export' .             # only .sh files via glob
    rg -g '!*.min.js' 'function' .      # exclude minified JS files

    # ── Output format ─────────────────────────────────────────────────────────
    rg -c 'usai' .                        # count of matches per file
    rg -o 'usai[_-][a-z]+' .             # print only the matched text
    rg -n 'TODO' .                        # show line numbers (default: on)
    rg -N 'TODO' .                        # suppress line numbers
    rg -p 'error' .                       # pretty mode: file headers + separators
    rg --stats 'usai' .                   # append match/file/timing summary
    rg --null -l 'TODO' . | xargs -0 wc  # NUL-delimited for safe xargs piping

    # ── Context ───────────────────────────────────────────────────────────────
    rg -C 2 'TODO' .                      # 2 lines before AND after each match
    rg -A 2 'TODO' .                      # 2 lines after each match
    rg -B 3 'raise' .                     # 3 lines before each match
    rg -A 2 -B 3 'def test' .            # asymmetric context window

    # ── Multiple patterns (OR logic) ──────────────────────────────────────────
    rg -e 'TODO' -e 'FIXME' -e 'HACK' .  # any of the three markers
    rg -e 'ERROR' -e 'WARN' -t py .      # errors or warnings in Python only

    # ── Real-world recipes ────────────────────────────────────────────────────
    rg 'https?://[^\s"]+usai[^\s"]+' .   # find all usai API URLs
    rg -t sh '^[a-z_]+\(\)' .            # all shell function definitions
    rg -i 'password|secret|token|key' .  # hunt for hardcoded credentials
    rg -c '' . | sort -t: -k2 -rn        # rank files by total line count
    rg -l 'TODO' . | xargs rg -c 'TODO'  # count TODOs per file that has any
    rg --stats -q 'pattern' .            # stats only, suppress match output
    rg --max-depth 2 'config' .          # limit search to 2 directory levels
    rg --hidden '\.env' .                # search hidden files for .env references
    rg --no-ignore 'debug' .             # include node_modules, .git, etc.
    rg --follow 'pattern' .              # follow symlinks during traversal
"""

import sys
import os
import re
import argparse
import fnmatch
import time
import threading
from pathlib import Path
from collections import defaultdict
from typing import Iterator, List, Optional, Tuple, Set

# ─── Terminal / Color Setup ───────────────────────────────────────────────────

def _init_color() -> bool:
    """
    Enable ANSI colors on Windows/Git-Bash; return True if color is supported.
    Git-Bash sets TERM=xterm-256color but runs on win32, so we check both.
    """
    if sys.platform == "win32":
        # Try to enable Virtual Terminal Processing via ctypes
        try:
            import ctypes
            kernel32 = ctypes.windll.kernel32          # type: ignore[attr-defined]
            # ENABLE_VIRTUAL_TERMINAL_PROCESSING = 0x0004
            # Set on both stdout (handle -11) and stderr (handle -12)
            for handle_id in (-11, -12):
                handle = kernel32.GetStdHandle(handle_id)
                mode   = ctypes.c_ulong()
                if kernel32.GetConsoleMode(handle, ctypes.byref(mode)):
                    kernel32.SetConsoleMode(handle, mode.value | 0x0004)
        except Exception:
            pass
        # Fallback: the empty os.system('') trick still helps some terminals
        os.system("")
    return hasattr(sys.stdout, "isatty") and sys.stdout.isatty()


_COLOR_CAPABLE = _init_color()

# Palette
class C:
    RED     = "\033[91m"
    BOLD    = "\033[1m"
    RESET   = "\033[0m"
    GREEN   = "\033[92m"
    CYAN    = "\033[96m"
    YELLOW  = "\033[93m"
    MAGENTA = "\033[95m"
    DIM     = "\033[2m"

    @classmethod
    def disable(cls):
        """Strip all color escapes."""
        for attr in ("RED","BOLD","RESET","GREEN","CYAN","YELLOW","MAGENTA","DIM"):
            setattr(cls, attr, "")


# ─── File-type Registry ───────────────────────────────────────────────────────

FILE_TYPES: dict[str, List[str]] = {
    "py":    ["*.py", "*.pyw"],
    "js":    ["*.js", "*.mjs", "*.cjs"],
    "ts":    ["*.ts", "*.tsx"],
    "jsx":   ["*.jsx"],
    "html":  ["*.html", "*.htm"],
    "css":   ["*.css", "*.scss", "*.sass", "*.less"],
    "json":  ["*.json", "*.jsonc"],
    "yaml":  ["*.yaml", "*.yml"],
    "toml":  ["*.toml"],
    "xml":   ["*.xml", "*.svg", "*.xsd"],
    "sh":    ["*.sh", "*.bash", "*.zsh", "*.fish"],
    "bat":   ["*.bat", "*.cmd"],
    "ps1":   ["*.ps1", "*.psm1"],
    "c":     ["*.c", "*.h"],
    "cpp":   ["*.cpp", "*.cc", "*.cxx", "*.hpp", "*.hxx"],
    "rs":    ["*.rs"],
    "go":    ["*.go"],
    "java":  ["*.java"],
    "kt":    ["*.kt", "*.kts"],
    "rb":    ["*.rb"],
    "php":   ["*.php"],
    "cs":    ["*.cs"],
    "swift": ["*.swift"],
    "md":    ["*.md", "*.markdown"],
    "txt":   ["*.txt"],
    "rst":   ["*.rst"],
    "sql":   ["*.sql"],
    "tf":    ["*.tf", "*.tfvars"],
    "make":  ["Makefile", "*.mk", "GNUmakefile"],
    "docker":["Dockerfile", "Dockerfile.*", "*.dockerfile"],
}

# ─── Ignore Patterns ─────────────────────────────────────────────────────────

DEFAULT_IGNORES: Set[str] = {
    ".git", ".hg", ".svn",
    "node_modules", "__pycache__", ".pytest_cache",
    ".venv", "venv", "env", ".env",
    ".tox", "dist", "build", ".egg-info",
    "coverage", ".nyc_output", ".mypy_cache",
    ".ruff_cache", ".cache", "tmp", ".tmp",
    "target",        # Rust / Maven
    "vendor",        # Go / PHP
    ".idea", ".vscode",
}

# ─── Utilities ────────────────────────────────────────────────────────────────

def is_binary(path: Path) -> bool:
    """Heuristic binary check — null bytes in first 8 KB."""
    try:
        with open(path, "rb") as fh:
            return b"\x00" in fh.read(8192)
    except OSError:
        return True


def path_matches_type(path: Path, globs: List[str]) -> bool:
    """Return True if *path* matches any of the given glob patterns."""
    name = path.name
    return any(fnmatch.fnmatch(name, g) for g in globs)


def compile_globs(raw_globs: List[str]) -> Tuple[List[str], List[str]]:
    """
    Split glob list into (include_globs, exclude_globs).
    Patterns starting with '!' are exclusions.
    """
    inc, exc = [], []
    for g in raw_globs:
        (exc if g.startswith("!") else inc).append(g.lstrip("!"))
    return inc, exc


def should_ignore(
    path: Path,
    no_ignore: bool = False,
    show_hidden: bool = False,
    include_globs: Optional[List[str]] = None,
    exclude_globs: Optional[List[str]] = None,
    type_globs: Optional[List[str]] = None,
    type_not_globs: Optional[List[str]] = None,
    iglob: bool = False,
) -> bool:
    """
    Central ignore/filter decision.  Returns True → skip this path.
    Order: hidden → default-ignore → user globs → type filters.
    """
    parts = path.parts
    name  = path.name

    # ── Hidden files / dirs ────────────────────────────────────────────────
    if not show_hidden:
        # Skip any component that starts with '.' (except the root '.')
        if any(p.startswith(".") and p not in (".", "..") for p in parts):
            return True

    # ── Default directory ignore list ─────────────────────────────────────
    if not no_ignore:
        if any(p in DEFAULT_IGNORES for p in parts):
            return True

    # ── User exclude globs  (e.g. -g '!*.min.js') ─────────────────────────
    if exclude_globs:
        fn = name.lower() if iglob else name
        for g in exclude_globs:
            if fnmatch.fnmatch(fn, g.lower() if iglob else g):
                return True

    # ── User include globs  (e.g. -g '*.py') ──────────────────────────────
    if include_globs:
        fn = name.lower() if iglob else name
        if not any(fnmatch.fnmatch(fn, g.lower() if iglob else g) for g in include_globs):
            return True

    # ── --type filter ─────────────────────────────────────────────────────
    if type_globs and not path_matches_type(path, type_globs):
        return True

    # ── --type-not filter ─────────────────────────────────────────────────
    if type_not_globs and path_matches_type(path, type_not_globs):
        return True

    return False


def gitignore_patterns(root: Path) -> List[str]:
    """
    Parse the top-level .gitignore (if present) and return a list
    of glob patterns.  Only handles simple glob lines (no negation,
    no path separators) — good enough for the common case.
    """
    gi = root / ".gitignore"
    patterns: List[str] = []
    if gi.is_file():
        try:
            for line in gi.read_text(encoding="utf-8", errors="ignore").splitlines():
                line = line.strip()
                if line and not line.startswith("#"):
                    patterns.append(line)
        except OSError:
            pass
    return patterns


# ─── File Walker ─────────────────────────────────────────────────────────────

def walk_dir(
    root,
    no_ignore=False,
    show_hidden=False,
    follow_links=False,
    max_depth=None,
    include_globs=None,
    exclude_globs=None,
    type_globs=None,
    type_not_globs=None,
    gitignore_pats=None,
    iglob=False,
):
    """
    Yield searchable files under root, respecting all filter options.
    Compatible with Python 3.8+.
    """
    root_path = Path(root)

    if not root_path.exists():
        print(f"{C.RED}Error:{C.RESET} Path '{root_path.as_posix()}' does not exist", file=sys.stderr)
        return

    if root_path.is_file():
        if not is_binary(root_path):
            yield root_path
        return

    all_exc = list(exclude_globs or [])
    if gitignore_pats:
        all_exc.extend(gitignore_pats)

    def _is_dir(p):
        """Symlink-aware is_dir, Python 3.8+ safe."""
        if p.is_symlink():
            return follow_links and p.resolve().is_dir()
        return p.is_dir()

    def _is_file(p):
        """Symlink-aware is_file, Python 3.8+ safe."""
        if p.is_symlink():
            return follow_links and p.resolve().is_file()
        return p.is_file()

    def _recurse(directory, depth):
        if max_depth is not None and depth > max_depth:
            return
        try:
            entries = sorted(directory.iterdir())
        except PermissionError:
            return
        except OSError as exc:
            print(
                f"{C.RED}Error:{C.RESET} Cannot read dir {directory.as_posix()}: {exc}",
                file=sys.stderr,
            )
            return

        for entry in entries:
            try:
                # Skip broken symlinks
                if entry.is_symlink() and not entry.exists():
                    continue

                if _is_dir(entry):
                    if not show_hidden and entry.name.startswith("."):
                        continue
                    if not no_ignore and entry.name in DEFAULT_IGNORES:
                        continue
                    yield from _recurse(entry, depth + 1)

                elif _is_file(entry):
                    if should_ignore(
                        entry,
                        no_ignore=no_ignore,
                        show_hidden=show_hidden,
                        include_globs=include_globs,
                        exclude_globs=all_exc,
                        type_globs=type_globs,
                        type_not_globs=type_not_globs,
                        iglob=iglob,
                    ):
                        continue
                    if is_binary(entry):
                        continue
                    yield entry

            except OSError:
                continue

    yield from _recurse(root_path, 0)

# ─── Output Formatter ─────────────────────────────────────────────────────────

class Printer:
    """Handles all formatted output so search logic stays clean."""

    def __init__(self, opts):
        self.opts       = opts
        self._sep_needed = False   # track if we need a group separator

    def file_header(self, path: Path):
        """Print a bold file header (pretty mode)."""
        if self.opts.pretty:
            p = path.as_posix()
            print(f"\n{C.BOLD}{C.MAGENTA}{p}{C.RESET}")
            print("─" * min(len(p), 72))

    def separator(self):
        if self.opts.pretty and self._sep_needed:
            print(f"{C.DIM}--{C.RESET}")
            self._sep_needed = False

    def match_line(
        self,
        path: Path,
        line_num: int,
        line: str,
        patterns: List[re.Pattern],
        *,
        is_context: bool = False,
        only_matching: bool = False,
        show_filename: bool = True,
    ):
        """Print a single (possibly highlighted) line."""
        opts = self.opts
        line = line.rstrip("\n")

        posix_path = path.as_posix()
        if only_matching and not is_context:
            # Print each match on its own line
            for pat in patterns:
                for m in pat.finditer(line):
                    if show_filename and not opts.pretty:
                        print(
                            f"{C.GREEN}{posix_path}{C.RESET}:"
                            f"{C.CYAN}{line_num}{C.RESET}:"
                            f"{C.RED}{C.BOLD}{m.group()}{C.RESET}"
                        )
                    else:
                        print(f"{C.RED}{C.BOLD}{m.group()}{C.RESET}")
            return

        # Highlight all pattern matches in the line
        highlighted = line
        for pat in patterns:
            highlighted = pat.sub(
                lambda m: f"{C.RED}{C.BOLD}{m.group()}{C.RESET}", highlighted
            )

        sep = "-" if is_context else ":"

        parts_out = []
        if show_filename and not opts.pretty:
            parts_out.append(f"{C.GREEN}{posix_path}{C.RESET}")
        if opts.line_number:
            parts_out.append(f"{C.CYAN}{line_num}{C.RESET}")

        print(sep.join(parts_out) + (sep if parts_out else "") + highlighted)

    def files_with_matches(self, path: Path, null: bool = False):
        end = "\0" if null else "\n"
        print(f"{C.GREEN}{path.as_posix()}{C.RESET}", end=end)
        if not null:
            pass  # newline already printed

    def count_line(self, path: Path, count: int):
        print(f"{C.GREEN}{path.as_posix()}{C.RESET}:{C.YELLOW}{count}{C.RESET}")


# ─── Core Search ──────────────────────────────────────────────────────────────

def search_file(
    path: Path,
    patterns: List[re.Pattern],
    opts,
    printer: Printer,
    *,
    show_filename: bool = True,
) -> Tuple[int, int]:
    """
    Search *path* for all *patterns* (OR logic).
    Returns (match_count, line_count).
    """
    try:
        encoding = getattr(opts, "encoding", "utf-8") or "utf-8"
        with open(path, "r", encoding=encoding, errors="ignore") as fh:
            lines = fh.readlines()
    except (IOError, OSError, UnicodeDecodeError) as exc:
        print(f"{C.RED}Error{C.RESET} reading {path.as_posix()}: {exc}", file=sys.stderr)
        return 0, 0

    # ── Identify matching line indices ────────────────────────────────────
    def line_matches(line: str) -> bool:
        hit = any(p.search(line) for p in patterns)
        return (not hit) if opts.invert_match else hit

    max_count    = getattr(opts, "max_count", None)
    matched_idxs: List[int] = []   # 0-based

    for idx, line in enumerate(lines):
        if line_matches(line):
            matched_idxs.append(idx)
            if max_count and len(matched_idxs) >= max_count:
                break

    if not matched_idxs:
        if opts.files_without_matches:
            printer.files_with_matches(path, null=opts.null)
        return 0, len(lines)

    # ── Files-with-matches / files-without-matches ─────────────────────────
    if opts.files_with_matches:
        printer.files_with_matches(path, null=opts.null)
        return len(matched_idxs), len(lines)

    if opts.files_without_matches:
        return 0, len(lines)      # file HAS matches → don't print

    # ── Count mode ─────────────────────────────────────────────────────────
    if opts.count:
        printer.count_line(path, len(matched_idxs))
        return len(matched_idxs), len(lines)

    # ── Quiet mode ─────────────────────────────────────────────────────────
    if opts.quiet:
        return len(matched_idxs), len(lines)

    # ── Normal / pretty output ─────────────────────────────────────────────
    before_ctx = getattr(opts, "before_context", 0) or opts.context
    after_ctx  = getattr(opts, "after_context",  0) or opts.context

    if opts.pretty:
        printer.file_header(path)

    # Build a set of line indices to print (match + context)
    to_print: Set[int] = set()
    for idx in matched_idxs:
        for c in range(max(0, idx - before_ctx), min(len(lines), idx + after_ctx + 1)):
            to_print.add(c)

    printed_last = False
    for idx in sorted(to_print):
        is_ctx = idx not in set(matched_idxs)

        # Separator between non-contiguous context groups
        if opts.context or before_ctx or after_ctx:
            if printed_last and (idx - 1) not in to_print:
                printer.separator()
            printer._sep_needed = True

        printer.match_line(
            path,
            idx + 1,
            lines[idx],
            patterns,
            is_context=is_ctx,
            only_matching=opts.only_matching,
            show_filename=show_filename,
        )
        printed_last = True

    return len(matched_idxs), len(lines)


# ─── Argument Parsing ─────────────────────────────────────────────────────────

def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        prog="rg",
        description="Enhanced recursive file search (ripgrep-like) for Git-Bash",
        add_help=True,
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__.split("Exit codes:")[1].strip() if "Exit codes:" in __doc__ else "",
    )

    p.add_argument("pattern",  nargs="?",  default=None, help="Regex / literal pattern")
    p.add_argument("paths",    nargs="*",  default=["."],help="Paths to search (default: .)")

    # ── Match control ──────────────────────────────────────────────────────
    mg = p.add_argument_group("Match control")
    mg.add_argument("-e", "--regexp",        action="append", dest="extra_patterns",
                    metavar="PAT", default=[], help="Additional patterns (OR logic)")
    mg.add_argument("-i", "--ignore-case",   action="store_true")
    mg.add_argument("-w", "--word-regexp",   action="store_true")
    mg.add_argument("-v", "--invert-match",  action="store_true")
    mg.add_argument("-F", "--fixed-strings", action="store_true",
                    help="Treat pattern as literal string")
    mg.add_argument("-m", "--max-count",     type=int, metavar="NUM",
                    help="Stop after NUM matches per file")

    # ── Output ─────────────────────────────────────────────────────────────
    og = p.add_argument_group("Output")
    og.add_argument("-n", "--line-number",            action="store_true", default=True)
    og.add_argument("-N", "--no-line-number",         action="store_true")
    og.add_argument("-l", "--files-with-matches",     action="store_true")
    og.add_argument("-L", "--files-without-matches",  action="store_true")
    og.add_argument("-c", "--count",                  action="store_true")
    og.add_argument("-o", "--only-matching",          action="store_true")
    og.add_argument("-q", "--quiet",                  action="store_true")
    og.add_argument("-p", "--pretty",                 action="store_true")
    og.add_argument("-H", "--with-filename",          action="store_true")
    og.add_argument("--no-filename",                  action="store_true")
    og.add_argument("--null",                         action="store_true")
    og.add_argument("--stats",                        action="store_true")
    og.add_argument("--color", choices=["always","never","auto"], default="auto")

    # ── Context ────────────────────────────────────────────────────────────
    ctx = p.add_argument_group("Context")
    ctx.add_argument("-C", "--context",        type=int, default=0, metavar="NUM")
    ctx.add_argument("-A", "--after-context",  type=int, default=0, metavar="NUM")
    ctx.add_argument("-B", "--before-context", type=int, default=0, metavar="NUM")

    # ── Filtering ──────────────────────────────────────────────────────────
    fg = p.add_argument_group("Filtering")
    fg.add_argument("-t", "--type",     dest="type_include", action="append",
                    metavar="TYPE", default=[])
    fg.add_argument("-T", "--type-not", dest="type_exclude", action="append",
                    metavar="TYPE", default=[])
    fg.add_argument("-g", "--glob",     action="append", dest="globs",
                    metavar="GLOB", default=[])
    fg.add_argument("--iglob",          action="store_true",
                    help="Case-insensitive glob matching")
    fg.add_argument("--no-ignore",      action="store_true")
    fg.add_argument("--hidden",         action="store_true")
    fg.add_argument("--follow",         action="store_true",
                    help="Follow symbolic links")
    fg.add_argument("--max-depth",      type=int, metavar="NUM")
    fg.add_argument("--encoding",       default="utf-8", metavar="ENC")
    fg.add_argument("--gitignore",      action="store_true", default=True,
                    help="Respect .gitignore (default: on)")
    fg.add_argument("--no-gitignore",   action="store_true")

    return p


def parse_args():
    parser = build_parser()
    args   = parser.parse_args()

    # ── Validate patterns ──────────────────────────────────────────────────
    if args.pattern is None and not args.extra_patterns:
        parser.error("A PATTERN is required.")

    # ── Merge positional pattern with -e patterns ──────────────────────────
    if args.pattern:
        args.extra_patterns = [args.pattern] + args.extra_patterns

    # ── --no-line-number overrides default --line-number ──────────────────
    if args.no_line_number:
        args.line_number = False

    # ── Color decision ─────────────────────────────────────────────────────
    if args.color == "never" or (args.color == "auto" and not _COLOR_CAPABLE):
        C.disable()

    # ── Type globs ─────────────────────────────────────────────────────────
    args._type_globs     = []
    args._type_not_globs = []
    for t in args.type_include:
        if t not in FILE_TYPES:
            print(f"{C.YELLOW}Warning:{C.RESET} unknown type '{t}'. "
                  f"Known types: {', '.join(sorted(FILE_TYPES))}", file=sys.stderr)
        else:
            args._type_globs.extend(FILE_TYPES[t])
    for t in args.type_exclude:
        if t not in FILE_TYPES:
            print(f"{C.YELLOW}Warning:{C.RESET} unknown type '{t}'.", file=sys.stderr)
        else:
            args._type_not_globs.extend(FILE_TYPES[t])

    # ── Glob split ─────────────────────────────────────────────────────────
    args._inc_globs, args._exc_globs = compile_globs(args.globs)

    return args


# ─── Main ─────────────────────────────────────────────────────────────────────

def main() -> int:
    args = parse_args()

    # ── Build regex patterns ───────────────────────────────────────────────
    flags = re.IGNORECASE if args.ignore_case else 0
    compiled_patterns: List[re.Pattern] = []

    for raw in args.extra_patterns:
        pat = raw
        if args.fixed_strings:
            pat = re.escape(pat)
        if args.word_regexp:
            pat = r"\b" + pat + r"\b"
        try:
            compiled_patterns.append(re.compile(pat, flags))
        except re.error as exc:
            print(f"{C.RED}Error:{C.RESET} Invalid regex '{raw}': {exc}", file=sys.stderr)
            return 2

    # ── Determine paths ────────────────────────────────────────────────────
    search_paths = args.paths if args.paths else ["."]

    # ── .gitignore integration ─────────────────────────────────────────────
    gi_patterns: List[str] = []
    if not args.no_gitignore:
        for sp in search_paths:
            gi_patterns.extend(gitignore_patterns(Path(sp)))

    # ── Stats setup ────────────────────────────────────────────────────────
    stats = defaultdict(int)   # files_searched, files_matched, total_matches, total_lines
    t0    = time.perf_counter()

    # ── Determine show_filename default ───────────────────────────────────
    # Show filename if: multiple paths, or single path is a directory,
    # or explicitly requested / suppressed.
    multi_path = len(search_paths) > 1 or Path(search_paths[0]).is_dir()
    if args.with_filename:
        show_filename = True
    elif args.no_filename:
        show_filename = False
    else:
        show_filename = multi_path

    printer = Printer(args)
    total_matches = 0

    try:
        for root in search_paths:
            for file_path in walk_dir(
                root,
                no_ignore    = args.no_ignore,
                show_hidden  = args.hidden,
                follow_links = args.follow,
                max_depth    = args.max_depth,
                include_globs= args._inc_globs  or None,
                exclude_globs= args._exc_globs  or None,
                type_globs   = args._type_globs or None,
                type_not_globs=args._type_not_globs or None,
                gitignore_pats=gi_patterns or None,
                iglob        = args.iglob,
            ):
                stats["files_searched"] += 1
                m_count, l_count = search_file(
                    file_path,
                    compiled_patterns,
                    args,
                    printer,
                    show_filename=show_filename,
                )
                if m_count:
                    stats["files_matched"] += 1
                    total_matches          += m_count
                stats["total_lines"] += l_count

    except KeyboardInterrupt:
        print(f"\n{C.YELLOW}Interrupted{C.RESET}", file=sys.stderr)
        return 2

    # ── Stats output ───────────────────────────────────────────────────────
    if args.stats:
        elapsed = time.perf_counter() - t0
        print(
            f"\n{C.BOLD}Search statistics{C.RESET}\n"
            f"  {'Files searched':<22} {stats['files_searched']:>8}\n"
            f"  {'Files with matches':<22} {stats['files_matched']:>8}\n"
            f"  {'Total matches':<22} {total_matches:>8}\n"
            f"  {'Lines scanned':<22} {stats['total_lines']:>8}\n"
            f"  {'Elapsed':<22} {elapsed:>7.3f}s",
            file=sys.stderr,
        )

    return 0 if total_matches > 0 else 1


if __name__ == "__main__":
    sys.exit(main())
