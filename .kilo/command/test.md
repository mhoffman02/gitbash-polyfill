---
name: test
description: Run the gitbash-polyfill test suite
---

# Run Test Suite

Run all unit and smoke tests for every tool in this project.

## Commands

```bash
# Run all 12 tools (82 tests)
bash test

# Verbose — show each individual test
bash test -v

# Specific tools only
bash test peek rg jq

# Stop on first failure
bash test -f
```

## Expected Output

```
── gitbash-polyfill test suite ──────────────────────
  Tools:   12 total
  Pass:    12
```

## On Failure

Show the failing tool's full output and fix the underlying script.
Then re-run `bash test` to confirm green.
