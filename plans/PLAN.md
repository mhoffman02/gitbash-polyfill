# Test Fix Plan: 32 Failing Tests

**Project:** NodeJS client-only CLI tool ([`usai.js`](../usai.js:1))  
**Platform:** Windows 11 + Fedora Linux (cross-platform)  
**Test Framework:** Jest 29.7 (pure JS, no native deps)

## Summary

32 tests failing across 7 test suites. Failures grouped into 3 categories:

1. **Test infrastructure issues** (10 tests) - `process.exit()` mock needs `toThrow` wrapper
2. **System prompt logic bugs** (11 tests) - `detectSystemPrompt()` and `scorePromptByKeywords()` returning wrong values
3. **Test expectations vs implementation** (11 tests) - Misaligned test mocks or assertions

## Priority-Ordered Fix Tasks

### TASK 1: Fix `process.exit()` Test Infrastructure (High Priority, Quick Win)
**Files:** [`tests/setup.js`](../tests/setup.js:14), [`tests/unit/args.test.js`](../tests/unit/args.test.js:27-34), [`tests/unit/env.test.js`](../tests/unit/env.test.js:101-110), [`tests/unit/context.test.js`](../tests/unit/context.test.js:339), [`tests/mocks/api.test.js`](../tests/mocks/api.test.js:181)

**Problem:** Tests expect thrown errors from `process.exit()` mock but call functions directly instead of wrapping in `expect().toThrow()`.

**Affected Tests (10):**
- `args.test.js`: "shows help when no arguments provided" + 5 more
- `env.test.js`: ".env file not found", "API_KEY not found"
- `context.test.js`: "displays no context available" + 3 more
- `api.test.js`: "401 unauthorized error", "invalid model"

**Fix:**
Update tests to wrap function calls that trigger `process.exit()`:
```javascript
// BEFORE (fails)
const result = parseArgs();
expect(process.exit).toHaveBeenCalledWith(1);

// AFTER (passes)
expect(() => parseArgs()).toThrow('process.exit called with code');
expect(console.error).toHaveBeenCalledWith(expect.stringContaining('expected message'));
```

**Scope:** ~15-20 test case updates, single session

---

### TASK 2: Fix `detectSystemPrompt()` Logic Bug (High Priority, Core Functionality)
**Files:** [`usai.js`](../usai.js:369-411), [`tests/unit/system-prompts.test.js`](../tests/unit/system-prompts.test.js:255)

**Problem:** Function returns `"prompt0"`, `"prompt1"` instead of actual prompt names like `"nodejs-architect"`, `"gas-architect"`.

**Root Cause:** Likely iterating over prompts array/object incorrectly and returning index/key instead of name value.

**Affected Tests (4):**
- "single JS file matches nodejs prompt" → Expected `"nodejs-architect"`, got `"prompt0"`
- "single GS file matches GAS prompt" → Expected `"gas-architect"`, got `"prompt1"`
- "multiple extensions match highest priority" → Expected `"nodejs-architect"`, got `"prompt0"`
- "tie-breaking by priority" → Expected `"high-priority"`, got `"prompt0"`

**Fix Strategy:**
1. Read [`detectSystemPrompt()`](../usai.js:369-411) lines 369-411
2. Check how `SYSTEM_PROMPTS_CACHE` is iterated
3. Ensure function returns prompt **name** (string key), not array index
4. Verify priority-based sorting works correctly

**Scope:** Single function fix, ~30 lines, test with `npm test tests/unit/system-prompts.test.js`

---

### TASK 3: Fix `scorePromptByKeywords()` Logic Bug (High Priority, Core Functionality)
**Files:** [`usai.js`](../usai.js:414-448), [`tests/unit/system-prompts.test.js`](../tests/unit/system-prompts.test.js:348)

**Problem:** Function returns wrong prompt names or `null` for valid keyword matches.

**Affected Tests (4):**
- "exact keyword match" → Expected `"nodejs-architect"`, got `"prompt1"`
- "multiple keyword matches" → Expected `"gas-architect"`, got `"prompt0"`
- "case-insensitive matching" → Expected `"nodejs-architect"`, got `null`
- "priority tie-breaking" → Expected `"high-priority"`, got `"prompt1"`

**Fix Strategy:**
1. Read [`scorePromptByKeywords()`](../usai.js:414-448) lines 414-448
2. Check case-insensitive keyword matching (toLowerCase())
3. Verify scoring/sorting logic
4. Ensure return value is prompt name, not index

**Scope:** Single function fix, ~35 lines, test with `npm test tests/unit/system-prompts.test.js`

---

### TASK 4: Fix `loadSystemPromptContent()` Frontmatter Stripping (Medium Priority)
**Files:** [`usai.js`](../usai.js:344-366), [`tests/unit/system-prompts.test.js`](../tests/unit/system-prompts.test.js:387)

**Problem:** Function not stripping frontmatter from prompt content correctly.

**Affected Tests (3):**
- "strips frontmatter from content" → Expected content without frontmatter, got `"# Prompt"`
- "handles content without frontmatter" → Expected `"# Simple Prompt\nNo frontmatter here."`, got wrong content
- "exits with error on file read failure" → Expected `process.exit(1)`, but doesn't exit

**Fix Strategy:**
1. Read [`loadSystemPromptContent()`](../usai.js:344-366) lines 344-366
2. Check frontmatter regex pattern
3. Verify it matches HTML comment format: `<!-- key: value -->`
4. Ensure content after frontmatter is returned, not raw file

**Scope:** Frontmatter parsing fix + error handling, ~20 lines

---

### TASK 5: Fix `loadSystemPrompts()` Priority Default (Low Priority)
**Files:** [`usai.js`](../usai.js:82-132), [`tests/unit/system-prompts.test.js`](../tests/unit/system-prompts.test.js:140)

**Problem:** Priority field not defaulting to 50 when missing from frontmatter.

**Affected Tests (1):**
- "loads prompt with partial metadata" → Expected `priority: 50`, got `undefined`

**Fix:**
```javascript
// In loadSystemPrompts() or parsePromptFrontmatter()
priority: metadata.priority || 50
```

**Scope:** Single default value fix, 1 line

---

### TASK 6: Fix `buildUserPrompt()` Exit Behavior (Low Priority)
**Files:** [`usai.js`](../usai.js:583-653), [`tests/unit/prompt-builder.test.js`](../tests/unit/prompt-builder.test.js:94-105)

**Problem:** Tests expect `process.exit()` on missing prompt file or no prompt, but not wrapped in `expect().toThrow()`.

**Affected Tests (2):**
- "should exit if prompt file does not exist"
- "should exit if no prompt provided"

**Fix:** Same as TASK 1—wrap test calls in `expect().toThrow()`.

**Scope:** 2 test case updates

---

### TASK 7: Fix `validateCodeFiles()` Exit Behavior (Low Priority)
**Files:** [`usai.js`](../usai.js:537-580), [`tests/integration/file-ops.test.js`](../tests/integration/file-ops.test.js:148)

**Problem:** Tests expect `process.exit()` on validation errors, but not wrapped in `expect().toThrow()`.

**Affected Tests (3):**
- "validates missing file"
- "validates file exceeds 1MB limit"
- "validates binary file"

**Fix:** Same as TASK 1—wrap test calls in `expect().toThrow()`.

**Scope:** 3 test case updates

---

## Execution Order

```mermaid
graph TD
    A[TASK 1: Fix process.exit tests] --> B[TASK 2: Fix detectSystemPrompt]
    B --> C[TASK 3: Fix scorePromptByKeywords]
    C --> D[TASK 4: Fix loadSystemPromptContent]
    D --> E[TASK 5: Fix priority default]
    E --> F[TASK 6: Fix buildUserPrompt tests]
    F --> G[TASK 7: Fix validateCodeFiles tests]
```

**Rationale:**
1. **TASK 1 first** → Fixes 10 tests quickly, establishes correct test pattern
2. **TASKS 2-3 next** → Core logic bugs affecting 8 tests, must be fixed before downstream tests
3. **TASK 4** → Depends on TASK 2 (system prompts must load correctly)
4. **TASKS 5-7 last** → Minor fixes, non-blocking

## Token Budget Estimates

- **TASK 1:** ~15k tokens (test file updates only)
- **TASK 2:** ~25k tokens (read function, identify bug, fix, verify)
- **TASK 3:** ~25k tokens (read function, identify bug, fix, verify)
- **TASK 4:** ~20k tokens (frontmatter parsing logic)
- **TASK 5:** ~5k tokens (single line default)
- **TASK 6:** ~8k tokens (2 test updates)
- **TASK 7:** ~10k tokens (3 test updates)

**Total:** ~108k tokens (well under 200k budget)

## Verification Steps

After each task:
```bash
# Run specific test suite
npm test tests/unit/system-prompts.test.js

# Run all tests
npm test

# Check coverage (should stay >80%)
npm run test:coverage
```

## Notes

- All fixes preserve existing [`usai.js`](../usai.js:1) architecture (no refactoring)
- Tests already mock `fs`, `console`, `process.exit`—no changes to mocks needed
- Cross-platform: Pure JS, no OS-specific logic in fixes
- After all fixes: 177 tests should pass, 0 fail

## Next Steps for Code Mode

Start with **TASK 1** (high impact, quick win). For each task:
1. Read relevant source lines
2. Identify root cause
3. Implement fix
4. Run `npm test <specific-file>`
5. Verify fix, mark task complete
6. Move to next task
