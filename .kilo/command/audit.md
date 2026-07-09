---
name: audit
description: Run agent-tools-audit to verify all tools are installed and working
---

# Run Agent Tools Audit

Full audit of all polyfill tools: PATH check, command resolution, alias shadowing, help checks, and smoke tests.

## Command

```bash
bash agent-tools-audit
```

## Exit Codes

- `0` — all pass
- `1` — warnings only (tools missing or resolving from wrong location)
- `2` — failures (high-priority tools missing or broken)

## Target

```
Pass: 60+
Warn: 0
Fail: 0
```

## Common Fixes

| Issue | Fix |
|-------|-----|
| Tool MISSING | Run `./install --force` to deploy latest from `bin/` |
| Resolves outside `~/bin` | Check PATH order in `~/.bashrc` |
| `~/bin` not on PATH | Add `export PATH="$HOME/bin:$PATH"` to `~/.bashrc` |
| `python` not found | Ensure `~/.bashrc` defines `python` pointing to Python 3.12 |
