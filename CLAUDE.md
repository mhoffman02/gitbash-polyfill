# gitbash-polyfill

## Overview

Portable implementations of common Unix CLI utilities missing in Git Bash on Windows. These polyfills enable cross-platform compatibility without requiring admin rights or native binary installations — critical for locked-down Federal Government systems.

All tools work identically on Windows 11 (Git Bash) and Fedora Linux.

## Files

### `bin/` — Polyfill Scripts

#### Python3 Tools (stdlib only, no external dependencies)

| Script | Wrapper | Purpose |
|--------|---------|---------|
| `bin/jq.py` | — | JSON processing and filtering (jq-like) |
| `bin/rg.py` | `bin/rg` | Recursive file search with regex (ripgrep-like) |
| `bin/tree.py` | `bin/tree` | Directory tree visualization |
| `bin/ctags.py` | — | Code symbol indexing (9+ languages) |
| `bin/watch.py` | — | Execute command repeatedly at intervals |
| `bin/peek.py` | `bin/peek` | Bounded file preview with line numbers |

#### Bash Tools

| Script | Purpose |
|--------|---------|
| `bin/head.sh` | Display first N lines of file(s) |
| `bin/tail.sh` | Display last N lines of file(s) |
| `bin/copy` | Copy stdin/file to Windows clipboard (`clip.exe`) |
| `bin/paste` | Print Windows clipboard contents to stdout |
| `bin/winpath` | Convert Unix/Git Bash paths to Windows paths |
| `bin/unixpath` | Convert Windows paths to Unix/Git Bash paths |
| `bin/tool-audit` | Check which agent utility tools are installed |

### `agent-tools-audit`

Bash audit script for high-ROI Git Bash agent utility tools. Checks PATH, command resolution, alias shadowing, and runs smoke tests. Reports PASS/WARN/FAIL per tool.

```bash
./agent-tools-audit
```

## Tool Reference

### `rg` — Recursive Search

```bash
rg PATTERN [PATH...]
rg -i PATTERN          # case-insensitive
rg -l PATTERN          # files only
rg -n PATTERN          # with line numbers
rg -w PATTERN          # whole word
rg -c PATTERN          # count matches
rg -A/-B/-C NUM        # context lines
rg -F PATTERN          # fixed string (no regex)
rg -v PATTERN          # invert match
echo "text" | rg PATTERN  # stdin search
```

Exit codes: `0` = match found, `1` = no match, `2` = invalid regex.

### `tree` — Directory Tree

```bash
tree [PATH]
tree -L 2              # limit depth
tree -d                # directories only
tree -a                # include hidden files
tree --ignore PATTERN  # skip matching entries
```

### `jq` — JSON Processing

```bash
echo '{"key":"value"}' | jq '.key'
jq '.nested.property' file.json
jq '.[]' file.json     # array iteration
jq '.[0]' file.json    # array index
```

### `peek` — File Preview

```bash
peek FILE              # first 20 lines (default)
peek -n 5 FILE         # first 5 lines
peek -t 5 FILE         # last 5 lines
cat FILE | peek -n 10  # stdin
```

### `ctags` — Symbol Indexing

```bash
ctags -R .             # recursive scan, writes ./tags
ctags -o mytags FILE   # custom output file
ctags -a FILE          # append mode
```

Supports: Python, JavaScript, TypeScript, Java, C/C++, Ruby, Go, Rust, PHP.

### `watch` — Repeat Command

```bash
watch COMMAND          # repeat every 2s (default)
watch -n 5 COMMAND     # repeat every 5s
watch -t COMMAND       # no header
watch -p COMMAND       # precise timing (adjusts for execution time)
```

### `copy` / `paste` — Clipboard

```bash
echo "text" | copy     # copy to clipboard
copy FILE              # copy file to clipboard
paste                  # print clipboard to stdout
paste | grep foo       # pipe clipboard content
```

### `winpath` / `unixpath` — Path Conversion

```bash
winpath /c/Users/foo   # → C:\Users\foo
unixpath 'C:\Users\foo'  # → /c/Users/foo
```

### `head.sh` / `tail.sh`

```bash
head -n 5 FILE         # first 5 lines
tail -n 5 FILE         # last 5 lines
cat FILE | head -n 10  # stdin
```

### `tool-audit`

```bash
./bin/tool-audit       # check which tools are installed
```

### `agent-tools-audit`

```bash
./agent-tools-audit    # full audit: PATH, resolution, smoke tests
```

## Setup

### Add `bin/` to PATH

**Git Bash (`~/.bashrc`):**
```bash
export PATH="$HOME/scripts:$PATH"
# or wherever you symlink/copy the bin/ scripts
```

Copy or symlink the scripts from `bin/` to a directory on your PATH (e.g., `~/scripts`).

### Python Requirement

Python3 is required for the `.py` tools. On Windows, Python 3.12 is expected at:
```
C:\Program Files\Python312\python.exe
```

The Bash wrappers (`rg`, `tree`, `peek`) auto-detect `python3` or `python` on PATH.

## Why These Exist

Git Bash on Windows lacks standard Unix utilities. Federal systems often prohibit installing native binaries or require admin rights. These pure-script implementations:

- Require no external dependencies (stdlib only)
- Need no admin rights to install
- Work identically on Windows 11 and Fedora Linux
- Are safe to copy to any directory on PATH
