# HANDOFF — gitbash-polyfill

## Objective
Portable Unix CLI polyfill toolkit for Git Bash on Windows (Federal locked-down systems). No admin rights, no external deps. All tools copy-to-`~/bin` and work immediately.

## Current Status
**Clean. All to-dos complete. Audit: 60 PASS / 1 WARN / 0 FAIL.**

Last 3 commits:
- `321dee2` fix: fail-loud and robustness fixes from simplify review
- `ce2954d` feat: add new polyfill tools, install script, audit fixes
- `eb4666d` chore: remove usai-cli artifacts, normalize polyfill toolkit

## Repo Structure
```
bin/                  # All deliverables — copy entire dir to ~/bin
  <tool>              # 3-line Bash wrapper: exec python "$(dirname "$0")/<tool>.py" "$@"
  <tool>.py           # Python implementation (stdlib only, shebang: #!/usr/bin/env python)
install               # Interactive installer (--force/--dry-run/--backup/--uninstall)
agent-tools-audit     # Full audit: PATH, resolution, help, smoke tests
```

## Tools Inventory

| Tool | Type | Status |
|------|------|--------|
| rg | Python (ripgrep-like search) | ✅ deployed |
| tree | Python (directory tree) | ✅ deployed |
| peek | Python (bounded file preview) | ✅ deployed |
| jq | Python (JSON query) | ✅ deployed |
| ctags | Python (symbol indexer) | ✅ deployed |
| watch | Python (repeat command) | ✅ deployed |
| fd | Python (fast file finder) | ✅ deployed |
| jsonpp | Python (JSON pretty-print + color) | ✅ deployed |
| jsonget | Python (dotted-path JSON extractor) | ✅ deployed |
| csvcols | Python (list CSV columns) | ✅ deployed |
| csvhead | Python (first N rows of CSV) | ✅ deployed |
| csvcut | Python (select CSV columns by name) | ✅ deployed |
| copy | Bash (stdin/file → Windows clipboard) | ✅ deployed |
| paste | Bash (clipboard → stdout) | ✅ deployed |
| winpath | Bash (Unix → Windows path) | ✅ deployed |
| unixpath | Bash (Windows → Unix path) | ✅ deployed |
| head.sh | Bash (first N lines) | ✅ in bin/, not yet in ~/bin |
| tail.sh | Bash (last N lines) | ✅ in bin/, not yet in ~/bin |
| tool-audit | Bash (quick tool check) | ✅ deployed |

## Coding Conventions (MUST follow)
- **Bash wrappers**: `#!/usr/bin/env bash` + `set -euo pipefail` + `exec python "$(dirname "$0")/<tool>.py" "$@"`
- **Python impls**: `#!/usr/bin/env python` (never `python3`) — `python` is defined in `.bashrc`
- **No shared modules** — every `.py` is standalone (copy-to-bin model)
- **argparse** with `add_help=False`; `--help`/`-h` prints `__doc__.strip()`, exits 0
- **`--test`** flag runs subprocess-based self-tests
- **Exit codes**: 0=success, 1=error/no-match, 2=invalid args
- **Errors** → stderr; fail-fast, fail-loud (no silent swallowing)
- **ANSI color** inline in each file, TTY-only (`_IS_TTY = sys.stdout.isatty()`)

## Remaining 1 WARN in Audit
`fd -e py` smoke test warns. The audit passes `fd app $TMPDIR` but the `-e py` test uses `fd -e py $TMPDIR` — the `fd` wrapper resolves from `~/bin` but the `.py` file in `~/bin` still has the old version (pre-fix). Run `./install --force` to sync.

## Known Gaps / Future Work
- `head.sh` / `tail.sh` not yet deployed to `~/bin` (install script will handle)
- `fd -e py` audit WARN: needs `./install --force` to push latest `fd.py` to `~/bin`
- CSV tools (`csvcols`, `csvhead`, `csvcut`) partially written rows on `csv.Error` mid-stream — documented limitation, acceptable for polyfill use
- No `--version` flag on any tool

## Install
```bash
cd ~/projects/gitbash-polyfill
./install              # interactive
./install --force      # overwrite all
./install --dry-run    # preview
```

## Verify
```bash
bash agent-tools-audit
```
Target: 0 FAIL, 0 WARN.

## Next Steps
1. Run `./install --force` to sync all latest fixes to `~/bin`
2. Re-run `agent-tools-audit` — should hit 0 WARN
3. Consider adding `--version` to tools if needed
4. `usai-cli` project (`~/projects/usai-cli`) received `gas-architect.md` and `nodejs-architect.md` system prompts copied from this repo during cleanup
