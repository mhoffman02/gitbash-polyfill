---
name: install
description: Install polyfill scripts to ~/bin
---

# Install Polyfill Scripts

Copy all scripts from `bin/` to `~/bin`, then run `agent-tools-audit` to verify.

## Commands

```bash
# Interactive — prompt before overwriting changed files
./install

# Overwrite all without prompting (CI / after updates)
./install --force

# Preview what would change (no writes)
./install --dry-run

# Backup existing files before overwriting
./install --backup

# Remove all installed files from ~/bin
./install --uninstall

# Install without running audit afterward
./install --no-audit
```

## After Install

Run the audit to verify all tools resolve correctly:

```bash
bash agent-tools-audit
```

Target: **0 FAIL, 0 WARN**.
