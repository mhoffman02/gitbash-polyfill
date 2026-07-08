# gitbash-polyfill

Portable implementations of common Unix CLI utilities missing in Git Bash on Windows. No external dependencies, no admin rights required — designed for locked-down Federal Government systems.

All tools work identically on **Windows 11 (Git Bash)** and **Fedora Linux**.

---

## Tools

### Python3 Polyfills (`bin/`)

| Tool | Purpose |
|------|---------|
| `rg` | Recursive file search with regex (ripgrep-like) |
| `tree` | Directory tree visualization |
| `jq` | JSON processing and filtering |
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
# 1. Copy bin/ scripts to a directory on your PATH
cp bin/* ~/scripts/

# 2. Ensure ~/scripts is on PATH (add to ~/.bashrc)
export PATH="$HOME/scripts:$PATH"

# 3. Verify
tool-audit
```

---

## Usage Examples

```bash
# Search files recursively
rg TODO src/

# Directory tree (depth 2)
tree -L 2

# JSON query
echo '{"name":"Ada"}' | jq '.name'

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
  - The bash wrappers (`rg`, `tree`, `peek`) auto-detect `python3` or `python` on PATH

---

## Why These Exist

Git Bash on Windows lacks standard Unix utilities. Federal systems often prohibit installing native binaries or require admin rights. These pure-script implementations:

- Require no external dependencies (stdlib only)
- Need no admin rights to install
- Work identically on Windows 11 and Fedora Linux
- Are safe to copy to any directory on PATH
