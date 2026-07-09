# gitbash-polyfill

Portable implementations of common Unix CLI utilities missing in Git Bash on Windows. No external dependencies, no admin rights required — designed for locked-down Federal Government systems.

All tools work identically on **Windows 11 (Git Bash)** and **Fedora Linux**.

---

## Tools

### Python3 Polyfills (`bin/`)

Each tool has a `.py` implementation and a thin Bash wrapper that calls `python`.

| Tool | Purpose |
|------|---------|
| `rg` | Recursive file search with regex (ripgrep-like) |
| `tree` | Directory tree visualization |
| `jq` | JSON processing and filtering |
| `jsonpp` | Pretty-print JSON with color syntax highlighting |
| `jsonget` | Extract values from JSON using dotted path notation |
| `fd` | Fast file finder with pattern matching and extension filtering |
| `csvcols` | List column names from a CSV file |
| `csvhead` | Display header and first N rows of a CSV file |
| `csvcut` | Select and reorder columns from a CSV by name |
| `ctags` | Code symbol indexing (9+ languages) |
| `watch` | Execute command repeatedly at intervals |
| `peek` | Bounded file preview with line numbers |

### Bash Utilities (`bin/`)

| Tool | Purpose |
|------|---------|
| `copy` | Copy stdin/file to Windows clipboard |
| `paste` | Print Windows clipboard to stdout |
| `winpath` | Convert Unix paths to Windows paths |
| `unixpath` | Convert Windows paths to Unix paths |
| `head.sh` | Display first N lines of file(s) |
| `tail.sh` | Display last N lines of file(s) |
| `tool-audit` | Check which tools are installed |

### Audit Script

`agent-tools-audit` — full audit of high-ROI Git Bash agent tools: PATH check, command resolution, alias shadowing, smoke tests. Reports PASS/WARN/FAIL.

```bash
./agent-tools-audit
```

---

## Quick Start

```bash
# 1. Run the install script (copies bin/ to ~/bin, creates ~/bin if needed)
./install

# 2. Ensure ~/bin is on PATH (add to ~/.bashrc)
export PATH="$HOME/bin:$PATH"

# 3. Verify
tool-audit

# 4. Run tests
./test
```

### Install Options

```bash
./install --dry-run     # preview changes without modifying files
./install --force       # overwrite all without prompting
./install --backup      # back up existing files before overwriting
./install --uninstall   # remove installed files from ~/bin
```

---

## Usage Examples

```bash
# Search files recursively
rg TODO src/

# Find files by name pattern
fd '\.py$' src/

# Directory tree (depth 2)
tree -L 2

# JSON query
echo '{"name":"Ada"}' | jq '.name'

# Pretty-print JSON
cat data.json | jsonpp

# Extract nested JSON value
jsonget nested.key file.json

# List CSV columns
csvcols data.csv

# Preview CSV header + first 5 rows
csvhead -n 5 data.csv

# Select specific CSV columns
csvcut -c name,email data.csv

# Preview a file (first 20 lines)
peek README.md

# Copy output to clipboard
cat file.txt | copy

# Convert path for Windows tools
winpath /c/Users/foo    # → C:\Users\foo

# Watch a command every 5s
watch -n 5 git status

# Index code symbols
ctags -R .
```

---

## Requirements

- **Git Bash** (Windows) or bash (Linux)
- **Python 3** for `.py` tools
  - Windows: expected at `C:\Program Files\Python312\python.exe`
  - Ensure `python` resolves to Python 3 in your PATH (set in `~/.bashrc`)

---

## Why These Exist

Git Bash on Windows lacks standard Unix utilities. Federal systems often prohibit installing native binaries or require admin rights. These pure-script implementations:

- Require no external dependencies (stdlib only)
- Need no admin rights to install
- Work identically on Windows 11 and Fedora Linux
- Are safe to copy to any directory on PATH
