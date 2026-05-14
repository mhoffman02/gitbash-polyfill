# Jest Testing Strategy for usai CLI Tool

## Project Type
**NodeJS client-only automation** - CLI tool for USAi API interaction with file I/O, argument parsing, and HTTPS API calls.

## Platform Requirements
- **Cross-platform:** Windows 11 + Fedora Linux
- **Pure JavaScript:** No native binaries (Jest is pure JS, acceptable)
- **No API key required for tests:** Mock all external API calls

## Test Architecture

### Test Organization
```
tests/
├── unit/
│   ├── env.test.js              # loadEnv()
│   ├── frontmatter.test.js      # parsePromptFrontmatter()
│   ├── language.test.js         # detectLanguage(), isTextFile()
│   ├── system-prompts.test.js   # loadSystemPrompts(), detectSystemPrompt(), scorePromptByKeywords()
│   ├── threads.test.js          # loadThread(), saveThread()
│   ├── context.test.js          # captureContext(), loadContext()
│   ├── args.test.js             # parseArgs()
│   └── prompt-builder.test.js   # buildUserPrompt()
├── integration/
│   ├── file-ops.test.js         # Plan files, code validation, formatCodeFile()
│   └── end-to-end.test.js       # Full CLI workflow without API calls
└── mocks/
    ├── api.test.js              # listModels(), makeRequest() with nock
    └── fixtures/                # Sample .env, .md, .json files
```

### Testing Strategy by Function Category

#### 1. Environment & Configuration
**Functions:** [`loadEnv()`](usai.js:18-45)
- Test valid .env parsing with various formats
- Test missing .env file (should exit with error)
- Test missing API_KEY (should exit with error)
- Test quoted values (single/double quotes)
- Test comments and empty lines

#### 2. Frontmatter Parsing
**Functions:** [`parsePromptFrontmatter()`](usai.js:52-79)
- Test valid HTML comment frontmatter
- Test missing frontmatter (should return null)
- Test keywords/extensions array parsing
- Test priority integer parsing
- Test malformed frontmatter

#### 3. File Type Detection
**Functions:** [`detectLanguage()`](usai.js:502-505), [`isTextFile()`](usai.js:508-520)
- Test all extensions in [`LANG_MAP`](usai.js:481-499)
- Test unknown extensions (should return 'text')
- Test binary file detection (null bytes)
- Test empty files
- Test large text files

#### 4. System Prompt Management
**Functions:** [`loadSystemPrompts()`](usai.js:82-132), [`detectSystemPrompt()`](usai.js:369-411), [`scorePromptByKeywords()`](usai.js:414-448), [`loadSystemPromptContent()`](usai.js:344-366)
- Test loading from system-prompts/ directory
- Test caching (should not re-read on subsequent calls)
- Test auto-detection by file extension (.js → nodejs-architect)
- Test keyword matching from user prompt
- Test priority-based tie-breaking
- Test missing system-prompts directory
- Test corrupt/invalid prompt files

#### 5. Thread Management
**Functions:** [`loadThread()`](usai.js:137-158), [`saveThread()`](usai.js:160-171)
- Test loading existing thread
- Test missing thread (should return empty array)
- Test corrupt thread JSON (should return empty array and warn)
- Test saving thread with timestamps
- Test thread directory creation

#### 6. Context Snapshots
**Functions:** [`captureContext()`](usai.js:217-258), [`loadContext()`](usai.js:260-271), [`listContext()`](usai.js:273-295)
- Test context capture when ENABLE_CONTEXT_SNAPSHOTS=true
- Test context capture disabled (should return null)
- Test hidden file filtering
- Test 20-file limit
- Test directory read errors

#### 7. Argument Parsing
**Functions:** [`parseArgs()`](usai.js:656-773), [`showHelp()`](usai.js:776-866)
- Test all short flags (-p, -m, -s, -r, -c, -f, -t, -o, -j, -h, -l, -M, -T)
- Test all long flags (--prompt, --model, etc.)
- Test multiple code files (-c file1.js file2.js file3.js)
- Test flag precedence (inline > role > auto-detect > env default)
- Test invalid flags (should show help and exit)
- Test no arguments (should show help)

#### 8. User Prompt Building
**Functions:** [`buildUserPrompt()`](usai.js:583-653)
- Test plan file inclusion
- Test code file formatting
- Test prompt file inclusion
- Test inline prompt
- Test combined inputs (all sources)
- Test missing prompt (should exit with error)
- Test --update-plan flag appending instruction

#### 9. File Operations
**Functions:** [`validateCodeFiles()`](usai.js:537-580), [`formatCodeFile()`](usai.js:523-534), [`savePlan()`](usai.js:196-214), [`extractPlanFromResponse()`](usai.js:174-194)
- Test file size validation (1MB limit)
- Test missing files (should exit with error)
- Test empty files (should skip with warning)
- Test binary files (should exit with error)
- Test token estimation warning (>8000 tokens)
- Test plan file extraction (markdown blocks, raw markdown)
- Test atomic plan file writing (temp file + rename)

#### 10. API Mocking
**Functions:** [`listModels()`](usai.js:869-904), [`makeRequest()`](usai.js:907-1095)
- Use `nock` to mock HTTPS requests to api.prod.gsai.mcaas.fcs.gsa.gov
- Test successful API response
- Test 401/403 errors (invalid API key)
- Test 429 rate limiting
- Test network errors
- Test response parsing
- Test output file saving (-o flag)
- Test JSON output (-j flag)
- Test thread saving after response

## Jest Configuration

### package.json (new file)
```json
{
  "name": "usai-cli",
  "version": "1.0.0",
  "description": "USAi API CLI tool for US Federal internal use",
  "main": "usai.js",
  "scripts": {
    "test": "jest",
    "test:watch": "jest --watch",
    "test:coverage": "jest --coverage"
  },
  "jest": {
    "testEnvironment": "node",
    "coverageDirectory": "coverage",
    "collectCoverageFrom": [
      "usai.js"
    ],
    "testMatch": [
      "**/tests/**/*.test.js"
    ],
    "coverageThreshold": {
      "global": {
        "branches": 70,
        "functions": 80,
        "lines": 80,
        "statements": 80
      }
    }
  },
  "devDependencies": {
    "jest": "^29.7.0",
    "nock": "^13.5.0"
  },
  "keywords": ["usai", "cli", "ai", "gsa"],
  "author": "US Federal",
  "license": "UNLICENSED",
  "private": true
}
```

### jest.config.js (optional, if package.json config insufficient)
```javascript
module.exports = {
  testEnvironment: 'node',
  coverageDirectory: 'coverage',
  collectCoverageFrom: ['usai.js'],
  testMatch: ['**/tests/**/*.test.js'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true
};
```

### tests/setup.js (global test setup)
```javascript
// Mock console.error/warn/log to avoid clutter during tests
global.console = {
  ...console,
  error: jest.fn(),
  warn: jest.fn(),
  log: jest.fn()
};

// Mock process.exit to prevent tests from terminating
process.exit = jest.fn();
```

## Refactoring Requirements for Testability

### Issue 1: Global State & Side Effects
**Problem:** Lines 1097-1102 execute immediately on module load:
```javascript
// Main
loadEnv();
const config = parseArgs();
if (config) {
  makeRequest(config);
}
```

**Solution:** Extract to main() function, export functions individually:
```javascript
// Export for testing
module.exports = {
  loadEnv,
  parsePromptFrontmatter,
  loadSystemPrompts,
  detectSystemPrompt,
  scorePromptByKeywords,
  loadSystemPromptContent,
  detectLanguage,
  isTextFile,
  formatCodeFile,
  validateCodeFiles,
  buildUserPrompt,
  parseArgs,
  loadThread,
  saveThread,
  captureContext,
  loadContext,
  listContext,
  savePlan,
  extractPlanFromResponse,
  listModels,
  makeRequest
};

// Only run if executed directly (not imported)
if (require.main === module) {
  loadEnv();
  const config = parseArgs();
  if (config) {
    makeRequest(config);
  }
}
```

### Issue 2: Process.exit() Calls
**Problem:** 23 occurrences of `process.exit()` make testing difficult.

**Solution:** Mock `process.exit` in test setup (already in setup.js above).

### Issue 3: File System Dependencies
**Problem:** Many functions directly access [`fs`](usai.js:6) without abstraction.

**Solution:** Use Jest's manual mocks or mock individual functions per test:
```javascript
jest.mock('fs');
const fs = require('fs');

beforeEach(() => {
  fs.existsSync.mockReturnValue(true);
  fs.readFileSync.mockReturnValue('API_KEY=test123');
});
```

### Issue 4: HTTPS Requests
**Problem:** Direct `https.request()` calls are not easily testable.

**Solution:** Use `nock` to intercept and mock HTTP requests:
```javascript
const nock = require('nock');

nock('https://api.prod.gsai.mcaas.fcs.gsa.gov')
  .get('/api/v1/models')
  .reply(200, { models: ['claude_4_5_sonnet'] });
```

### Issue 5: Global Caches
**Problem:** [`SYSTEM_PROMPTS_CACHE`](usai.js:48) persists across tests.

**Solution:** Reset cache before each test:
```javascript
beforeEach(() => {
  // Access private cache via module internals (requires refactor)
  // Or call loadSystemPrompts() and clear manually
  jest.resetModules(); // Nuclear option
});
```

## Test Execution Plan

1. **Initialize:** Create package.json, install Jest + nock (pure JS, no native deps)
2. **Refactor:** Add module.exports and `if (require.main === module)` guard
3. **Unit Tests:** Write 8 test files for isolated functions
4. **Integration Tests:** Write 2 test files for combined workflows
5. **Mock Tests:** Write 1 test file for API calls with nock
6. **Run Tests:** Execute `npm test` and document failures
7. **Fix Issues:** Debug and fix any discovered bugs in usai.js
8. **Coverage:** Verify >70% branch coverage, >80% line coverage
9. **Document:** Update README with test execution instructions

## Expected Issues to Fix

Based on code review, likely issues to discover:

1. **Line 934:** System prompt precedence logic may not correctly handle all edge cases
2. **Line 570-576:** Token estimation is rough (divide by 4); may need calibration
3. **Line 208-210:** Atomic write with temp file doesn't handle write errors before rename
4. **Line 361:** Frontmatter stripping regex may fail on nested HTML comments
5. **Line 514:** Binary file detection only checks first 1024 bytes (may miss embedded binaries)
6. **Line 377-380:** Extension set size check may not handle case-insensitive extensions
7. **Line 925-928:** Context hint prepending may double-space if finalUserPrompt starts with newline

## Success Criteria

- ✅ All 11 test files created and passing
- ✅ >80% code coverage (functions, lines, statements)
- ✅ >70% branch coverage
- ✅ Tests run successfully on Windows 11 (no path issues)
- ✅ Tests run successfully on Fedora Linux (CI-ready)
- ✅ No native dependencies (Jest + nock are pure JS)
- ✅ All discovered issues fixed and verified
- ✅ Test documentation in README or docs/

## Cross-Platform Considerations

- **Path separators:** Tests must use `path.join()`, never hardcoded slashes
- **Line endings:** Mock fixtures should use LF (Jest normalizes)
- **File permissions:** Don't test Unix-specific permissions
- **Environment variables:** Use `process.env` mocks, not real .env files in tests
- **Temp directories:** Use `os.tmpdir()` for test file creation

## Maintenance Strategy

- **Pre-commit hook:** Run `npm test` before commits (optional, manual for now)
- **Coverage threshold:** Enforce 80% minimum in CI (future)
- **Snapshot testing:** Avoid for CLI output (too brittle)
- **Test file co-location:** Keep tests/ separate for clarity
- **Fixture management:** Store in tests/mocks/fixtures/, commit to repo
