# Python Polyfills Implementation Plan

**Project Type:** NodeJS client-only (Python standalone scripts)  
**Platform:** Cross-platform (Windows 11 + Fedora Linux)  
**Dependencies:** Pure Python stdlib only (no external packages)  
**Target Environment:** Locked-down Federal systems (no admin rights)

## Project Overview

Building three pure Python polyfills to replace BASH utilities missing or problematic on Git Bash/Windows 11:
1. [`rg`](rg) - ripgrep polyfill for fast recursive code search
2. [`tree`](tree) - directory tree visualization
3. [`ctags`](ctags) - code tag generation for navigation
4. [`watch`](watch) - Unix watch command polyfill for repeated command execution

## Architecture Decisions

### Shared Design Principles

**Documentation Style:**
- Follow [`jq`](jq) complexity model for feature-rich tools
- Simple header comment for purpose (like [`head`](head), [`tail`](tail))
- Function docstrings using standard Python conventions
- Include usage examples in module docstring or `--help` output

**Argument Parsing:**
- Use [`argparse`](https://docs.python.org/3/library/argparse.html) for consistency and automatic `--help`
- Manual parsing only if argparse overhead unwanted (simple flags)
- Support both short (`-i`) and long (`--ignore-case`) flags where sensible

**Cross-Platform Compatibility:**
- Use [`pathlib.Path`](https://docs.python.org/3/library/pathlib.html) for all path operations
- Handle Windows encoding with `encoding='utf-8', errors='replace'`
- Use [`os.scandir()`](https://docs.python.org/3/library/os.html#os.scandir) instead of `os.walk()` for performance
- Test unicode handling (box-drawing chars for tree)

**Error Handling:**
- Catch specific exceptions (IOError, PermissionError, UnicodeDecodeError)
- Write errors to stderr using `print(..., file=sys.stderr)`
- Use exit codes: 0 (success), 1 (general error), 2 (usage error)
- Gracefully skip inaccessible files/directories (warn, don't crash)

**Performance Considerations:**
- Use generators where possible (memory efficiency)
- Consider [`mmap`](https://docs.python.org/3/library/mmap.html) for large file searching (rg)
- Limit default recursion depth to prevent runaway operations
- Skip binary files in text search (rg)

### Tool 1: `rg` (ripgrep polyfill)

**Core Architecture:**
```
main() -> parse_args() -> search_directory() -> search_file() -> print_results()
                       -> parse_gitignore()
```

**Key Modules:**
- `argparse` - flag parsing
- `pathlib` - path handling
- `re` - pattern matching
- `os` - file scanning
- `sys` - stdin/stderr handling
- Optional: `mmap` for large files

**Gitignore Parsing Strategy:**
- Walk up directory tree to find `.gitignore` files
- Parse into list of compiled regex patterns
- Support: `*` (wildcard), `**` (recursive), `!` (negation), `#` (comments)
- Default ignore: `.git/`, `node_modules/`, `__pycache__/`, `*.pyc`
- Use [`fnmatch`](https://docs.python.org/3/library/fnmatch.html) to translate glob patterns

**Binary Detection:**
- Read first 8KB of file
- Check for null bytes (`\x00`)
- Skip if binary (unless `--text` flag)

**Output Format:**
- Default: `filepath:line_number:line_content`
- With `-l`: `filepath` only
- With `-C N`: show N lines context before/after
- ANSI color codes (optional, check if terminal with `sys.stdout.isatty()`)

**Priority Flags:**
- `-i` / `--ignore-case` - case insensitive
- `-l` / `--files-with-matches` - show filenames only
- `-n` / `--line-number` - show line numbers (default on)
- `-C NUM` / `--context NUM` - show context lines
- `--no-ignore` - don't respect gitignore
- Pattern (positional arg) and paths (optional, default `.`)

**Risk Mitigation:**
- Gitignore parsing complexity → Start with basic glob support, iterate
- Performance on large repos → Implement early-exit when possible
- Windows path handling → Test with pathlib thoroughly

### Tool 2: `tree` (directory tree polyfill)

**Core Architecture:**
```
main() -> parse_args() -> walk_tree() -> format_tree_line() -> print()
                       -> parse_gitignore() (optional)
```

**Key Modules:**
- `argparse` - flag parsing  
- `pathlib` - path handling
- `os` - directory scanning
- `sys` - encoding handling

**Tree Formatting:**
- Unicode box chars: `├──`, `└──`, `│   `, `    ` (4-space indent)
- Track prefix string as recursion state
- Handle encoding errors on Windows (fallback to ASCII `+--`, `\--`, `|`)

**Traversal Logic:**
- Use [`os.scandir()`](https://docs.python.org/3/library/os.html#os.scandir) for efficiency
- Sort entries: directories first, then alphabetically
- Track depth and enforce max depth
- Count files/directories for summary

**Priority Flags:**
- `-L NUM` / `--level NUM` - max depth (default unlimited)
- `-d` / `--dirs-only` - directories only
- `-a` / `--all` - show hidden files
- `--gitignore` - respect gitignore (optional, off by default)
- Path (positional arg, default `.`)

**Summary Output:**
```
X directories, Y files
```

**Risk Mitigation:**
- Unicode on Windows → Detect and fallback to ASCII
- Deep recursion → Limit default depth or use iteration
- Permission errors → Skip and continue

### Tool 3: `ctags` (code tags polyfill)

**Core Architecture:**
```
main() -> parse_args() -> scan_files() -> extract_tags() -> write_tags_file()
```

**Key Modules:**
- `argparse` - flag parsing
- `pathlib` - path handling
- `re` - symbol extraction
- `os` - recursive scanning

**Tag Format:**
```
symbol_name\tfile_path\t/^line_content$/
```
- Tab-separated fields
- Search pattern wrapped in `/^ $/` for Vim compatibility
- Sort alphabetically by symbol name

**Language Support (Regex Patterns):**

**Python:**
```python
r'^def\s+(\w+)'        # functions
r'^class\s+(\w+)'      # classes
r'^\s+def\s+(\w+)'     # methods (indented)
```

**JavaScript/TypeScript:**
```python
r'function\s+(\w+)'              # function declarations
r'const\s+(\w+)\s*=\s*function'  # const functions
r'class\s+(\w+)'                 # classes
r'(\w+)\s*:\s*function'          # object methods
```

**Java/C/C++:**
```python
r'^\w+\s+\w+\s+(\w+)\s*\('  # function definitions
r'^class\s+(\w+)'            # classes
r'^struct\s+(\w+)'           # structs (C)
```

**File Extension Mapping:**
```python
LANGUAGES = {
    '.py': 'python',
    '.js': 'javascript',
    '.ts': 'typescript',
    '.java': 'java',
    '.c': 'c',
    '.cpp': 'cpp',
    '.h': 'c',
}
```

**Priority Flags:**
- `-R` / `--recurse` - recursive scanning (default on)
- `-o FILE` / `--output FILE` - output file (default `tags`)
- Path(s) (positional args, default `.`)

**Output File:**
- Default: `tags` in current directory
- Overwrite if exists
- Sorted alphabetically

**Risk Mitigation:**
- Regex accuracy → Focus on common patterns, document limitations
- Performance → Process files in batches if needed
- Complex syntax → Skip edge cases (operator overloads, templates)

## Shared Components

### Gitignore Parser (used by rg and optionally tree)

```python
def parse_gitignore(root_path):
    """Parse .gitignore and return list of exclusion patterns"""
    patterns = []
    gitignore_path = root_path / '.gitignore'
    
    if gitignore_path.exists():
        with open(gitignore_path) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#'):
                    # Convert to regex pattern
                    pattern = fnmatch.translate(line)
                    patterns.append(re.compile(pattern))
    
    return patterns

def should_ignore(path, patterns):
    """Check if path matches any ignore pattern"""
    path_str = str(path)
    for pattern in patterns:
        if pattern.match(path_str):
            return True
    return False
```

## Testing Strategy

### Unit Testing with Python `unittest`

All tools will use Python's stdlib [`unittest`](https://docs.python.org/3/library/unittest.html) module for automated testing. No external dependencies (no pytest).

**Test Organization:**
```
tests/
  test_rg.py       # unittest suite for rg
  test_tree.py     # unittest suite for tree
  test_ctags.py    # unittest suite for ctags
  fixtures/        # test data
    sample.py      # Python sample file
    sample.js      # JavaScript sample file
    sample.java    # Java sample file
    binary.dat     # binary file for testing
    .gitignore     # gitignore patterns
    nested/        # nested directory structure
```

**Running Tests:**
```bash
# Run all tests for a tool
python -m unittest tests/test_rg.py

# Run specific test class
python -m unittest tests.test_rg.TestGitignoreParsing

# Run with verbose output
python -m unittest tests/test_rg.py -v
```

### Test Coverage Requirements

**For `rg` (ripgrep polyfill) - [`tests/test_rg.py`](tests/test_rg.py):**

Test classes:
- `TestGitignoreParsing` - Parse gitignore patterns
  - Test wildcard patterns (`*.pyc`, `*.log`)
  - Test directory patterns (`node_modules/`, `.git/`)
  - Test negation patterns (`!important.log`)
  - Test comment lines (`# comment`)
  - Test `**` double-star patterns (if implemented)
  
- `TestBinaryDetection` - Detect binary files
  - Test null byte detection (`\x00`)
  - Test text files (no nulls)
  - Test empty files
  - Test first 8KB threshold
  
- `TestSearch` - Core search functionality
  - Test exact string match
  - Test case-insensitive search (`-i`)
  - Test multiline files
  - Test no matches (exit code 1)
  - Test Unicode content
  
- `TestOutputFormats` - Result formatting
  - Test default format (`file:line:content`)
  - Test files-only mode (`-l`)
  - Test line numbers (`-n`)
  - Test context lines (`-C NUM`)
  
- `TestRecursion` - Directory traversal
  - Test recursive scanning
  - Test gitignore respect
  - Test `--no-ignore` flag
  - Test permission errors (graceful skip)

**For `tree` (directory tree) - [`tests/test_tree.py`](tests/test_tree.py):**

Test classes:
- `TestTreeFormatting` - Tree character rendering
  - Test Unicode box chars (`├──`, `└──`, `│`)
  - Test ASCII fallback (`+--`, `\--`, `|`)
  - Test indentation levels
  - Test last-child detection
  
- `TestTraversal` - Directory walking
  - Test depth limiting (`-L NUM`)
  - Test directory-only mode (`-d`)
  - Test hidden files (`-a`)
  - Test sorting (dirs first, alphabetical)
  
- `TestCounting` - File/directory statistics
  - Test accurate file counts
  - Test accurate directory counts
  - Test summary output format
  
- `TestGitignoreSupport` - Optional gitignore
  - Test with `--gitignore` flag
  - Test without flag (show all)
  
- `TestEdgeCases` - Error handling
  - Test nonexistent directory
  - Test empty directory
  - Test permission errors
  - Test depth 0 (root only)

**For `ctags` (code tags) - [`tests/test_ctags.py`](tests/test_ctags.py):**

Test classes:
- `TestPythonExtraction` - Python symbol parsing
  - Test function definitions (`def func():`)
  - Test class definitions (`class Foo:`)
  - Test methods (indented `def`)
  - Test decorators (optional)
  
- `TestJavaScriptExtraction` - JS/TS symbol parsing
  - Test function declarations
  - Test const/let function assignments
  - Test class definitions
  - Test object methods
  
- `TestJavaExtraction` - Java symbol parsing
  - Test method definitions
  - Test class definitions
  
- `TestTagFormat` - Output format validation
  - Test tab-separated fields
  - Test search pattern format (`/^...$/`)
  - Test alphabetical sorting
  - Test file path handling
  
- `TestFileScanning` - Recursive scanning
  - Test single file
  - Test multiple files
  - Test recursive (`-R`) flag
  - Test language detection by extension
  - Test unknown file types (skip)
  
- `TestOutputFile` - Tags file generation
  - Test default `tags` filename
  - Test custom output (`-o FILE`)
  - Test overwrite existing file

### Unit Test Pattern Example

```python
#!/usr/bin/env python3
"""
Unit tests for rg (ripgrep polyfill)
Run with: python -m unittest tests/test_rg.py
"""

import unittest
import tempfile
import os
from pathlib import Path
import sys

# Import functions from rg script
# Note: This assumes rg is structured with testable functions
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
import rg


class TestGitignoreParsing(unittest.TestCase):
    """Test gitignore pattern parsing and matching"""
    
    def setUp(self):
        """Create temporary test directory"""
        self.test_dir = tempfile.mkdtemp()
        self.gitignore_path = Path(self.test_dir) / '.gitignore'
    
    def tearDown(self):
        """Clean up test directory"""
        import shutil
        shutil.rmtree(self.test_dir)
    
    def test_wildcard_pattern(self):
        """Test *.ext patterns"""
        self.gitignore_path.write_text('*.log\n*.pyc\n')
        patterns = rg.parse_gitignore(Path(self.test_dir))
        
        self.assertTrue(rg.should_ignore(Path('test.log'), patterns))
        self.assertTrue(rg.should_ignore(Path('debug.pyc'), patterns))
        self.assertFalse(rg.should_ignore(Path('test.py'), patterns))
    
    def test_directory_pattern(self):
        """Test directory/ patterns"""
        self.gitignore_path.write_text('node_modules/\n.git/\n')
        patterns = rg.parse_gitignore(Path(self.test_dir))
        
        self.assertTrue(rg.should_ignore(Path('node_modules/pkg'), patterns))
        self.assertFalse(rg.should_ignore(Path('src/main.js'), patterns))
    
    def test_negation_pattern(self):
        """Test !pattern negation"""
        self.gitignore_path.write_text('*.log\n!important.log\n')
        patterns = rg.parse_gitignore(Path(self.test_dir))
        
        # Implementation note: negation may be complex, start simple
        self.assertTrue(rg.should_ignore(Path('debug.log'), patterns))
        # Negation test depends on implementation


class TestBinaryDetection(unittest.TestCase):
    """Test binary file detection"""
    
    def setUp(self):
        """Create temporary test files"""
        self.test_dir = tempfile.mkdtemp()
    
    def tearDown(self):
        """Clean up test directory"""
        import shutil
        shutil.rmtree(self.test_dir)
    
    def test_binary_file_with_nulls(self):
        """Test files with null bytes are detected as binary"""
        binary_file = Path(self.test_dir) / 'binary.dat'
        binary_file.write_bytes(b'hello\x00world\x00')
        
        self.assertTrue(rg.is_binary(binary_file))
    
    def test_text_file_no_nulls(self):
        """Test text files are not detected as binary"""
        text_file = Path(self.test_dir) / 'text.txt'
        text_file.write_text('hello world\n')
        
        self.assertFalse(rg.is_binary(text_file))
    
    def test_empty_file(self):
        """Test empty files are not binary"""
        empty_file = Path(self.test_dir) / 'empty.txt'
        empty_file.touch()
        
        self.assertFalse(rg.is_binary(empty_file))


if __name__ == '__main__':
    unittest.main()
```

### Manual Integration Testing

After unit tests pass, perform manual integration testing with real repositories:

**For `rg`:**
```bash
# Basic search
./rg "pattern" .
./rg -i "PATTERN" .
./rg -l "pattern" src/
./rg -C 2 "pattern" .

# Gitignore respect
./rg "test" .  # should skip node_modules
./rg --no-ignore "test" .  # should include node_modules

# Edge cases
./rg "nonexistent" .  # exit code 1
./rg "" .  # should match everything
```

**For `tree`:**
```bash
# Basic usage
./tree
./tree -L 2
./tree -d
./tree src/

# Edge cases
./tree /nonexistent  # error handling
./tree -L 0  # should show root only
```

**For `ctags`:**
```bash
# Basic usage
./ctags -R .
cat tags  # verify format

# Specific files
./ctags file1.py file2.js
./ctags -o output.tags src/

# Language detection
./ctags test.unknown  # should skip
```

### Acceptance Criteria

**`rg` (ripgrep polyfill):**
- ✓ Searches recursively from specified directory
- ✓ Respects `.gitignore` by default
- ✓ Supports `-i`, `-l`, `-n`, `-C` flags
- ✓ Skips binary files automatically
- ✓ Outputs in `file:line:content` format
- ✓ Returns exit code 1 if no matches found
- ✓ Handles permission errors gracefully
- ✓ Works identically on Windows + Linux
- ✓ **Passes all unit tests in [`tests/test_rg.py`](tests/test_rg.py)**

**`tree` (directory tree polyfill):**
- ✓ Displays directory structure with tree format
- ✓ Supports `-L` depth limiting
- ✓ Supports `-d` directories-only mode
- ✓ Shows file/directory counts at end
- ✓ Handles unicode box chars on Linux
- ✓ Falls back to ASCII on Windows if needed
- ✓ Works identically on Windows + Linux
- ✓ **Passes all unit tests in [`tests/test_tree.py`](tests/test_tree.py)**

**`ctags` (code tags polyfill):**
- ✓ Generates tags file in standard format
- ✓ Extracts functions/classes from Python, JS, Java
- ✓ Supports recursive scanning with `-R`
- ✓ Sorts output alphabetically
- ✓ Handles multiple languages in same scan
- ✓ Creates valid Vim-compatible tags file
- ✓ Works identically on Windows + Linux
- ✓ **Passes all unit tests in [`tests/test_ctags.py`](tests/test_ctags.py)**

## Known Limitations

**`rg` polyfill:**
- No regex patterns (literal string search only, or basic regex via `re`)
- No parallel searching (single-threaded)
- Limited gitignore pattern support (no `**` double-star initially)
- No file type filtering (`--type py`)

**`tree` polyfill:**
- No color output (keep simple)
- No file size display
- No permission indicators
- No symlink following detection

**`ctags` polyfill:**
- Basic regex patterns only (no full language parsing)
- No tag kinds/types (just symbol names)
- No scope information
- Limited language support (5 languages vs 50+)
- May miss complex syntax (lambdas, decorators, etc)

## Session Breakdown

### Session 0 (Current)
Architecture plan + TODO checklist

### Sessions 1.x: `rg` (ripgrep polyfill)

**Session 1.1: Initial Implementation**
- Create [`rg`](rg) script with core functionality
- Implement argument parsing with [`argparse`](https://docs.python.org/3/library/argparse.html)
- Implement recursive directory search with gitignore support
- Implement binary file detection
- Implement pattern matching and output formatting
- Basic manual testing during development

**Session 1.2: Develop Unit Tests**
- Create [`tests/test_rg.py`](tests/test_rg.py) using [`unittest`](https://docs.python.org/3/library/unittest.html)
- Implement test classes: `TestGitignoreParsing`, `TestBinaryDetection`, `TestSearch`, `TestOutputFormats`, `TestRecursion`
- Create test fixtures in [`tests/fixtures/`](tests/fixtures/)
- Ensure tests are runnable with `python -m unittest tests/test_rg.py`

**Session 1.3: Test-Fix-Test Cycle**
- Run unit tests and capture failures
- Fix bugs discovered through testing
- Add edge case handling (empty files, permission errors, Unicode)
- Iterate until all tests pass
- Manual integration testing with real repositories
- Cross-platform validation (Windows + Linux)

### Sessions 2.x: `tree` (directory tree polyfill)

**Session 2.1: Initial Implementation**
- Create [`tree`](tree) script with core functionality
- Implement argument parsing with [`argparse`](https://docs.python.org/3/library/argparse.html)
- Implement recursive directory traversal with [`os.scandir()`](https://docs.python.org/3/library/os.html#os.scandir)
- Implement tree formatting with Unicode box chars
- Implement depth limiting and directory-only mode
- Basic manual testing during development

**Session 2.2: Develop Unit Tests**
- Create [`tests/test_tree.py`](tests/test_tree.py) using [`unittest`](https://docs.python.org/3/library/unittest.html)
- Implement test classes: `TestTreeFormatting`, `TestTraversal`, `TestCounting`, `TestGitignoreSupport`, `TestEdgeCases`
- Create nested directory fixtures in [`tests/fixtures/`](tests/fixtures/)
- Ensure tests are runnable with `python -m unittest tests/test_tree.py`

**Session 2.3: Test-Fix-Test Cycle**
- Run unit tests and capture failures
- Fix bugs discovered through testing
- Add ASCII fallback for Windows encoding issues
- Handle empty directories and permission errors
- Iterate until all tests pass
- Manual integration testing with real directory structures
- Cross-platform validation (Windows + Linux)

### Sessions 3.x: `ctags` (code tags polyfill)

**Session 3.1: Initial Implementation**
- Create [`ctags`](ctags) script with core functionality
- Implement argument parsing with [`argparse`](https://docs.python.org/3/library/argparse.html)
- Implement language detection and symbol extraction using [`re`](https://docs.python.org/3/library/re.html)
- Implement recursive file scanning
- Implement tags file generation (tab-separated format)
- Basic manual testing during development

**Session 3.2: Develop Unit Tests**
- Create [`tests/test_ctags.py`](tests/test_ctags.py) using [`unittest`](https://docs.python.org/3/library/unittest.html)
- Implement test classes: `TestPythonExtraction`, `TestJavaScriptExtraction`, `TestJavaExtraction`, `TestTagFormat`, `TestFileScanning`, `TestOutputFile`
- Create source code fixtures in [`tests/fixtures/`](tests/fixtures/) (sample.py, sample.js, sample.java)
- Ensure tests are runnable with `python -m unittest tests/test_ctags.py`

**Session 3.3: Test-Fix-Test Cycle**
- Run unit tests and capture failures
- Fix bugs discovered through testing
- Refine regex patterns for each language
- Handle edge cases (decorators, lambdas, complex syntax)
- Iterate until all tests pass
- Manual integration testing with real codebases
- Verify Vim-compatible tags file format
- Cross-platform validation (Windows + Linux)

## Assumptions

- Python 3.6+ available on both platforms (uses f-strings)
- Standard library only (no pip packages accessible)
- Scripts will be added to PATH (no `.py` extension needed)
- User comfortable with basic regex patterns
- Search patterns are literal strings by default (regex optional via flag)
- Tools are "good enough" replacements (not feature-complete)

---

## TODO Checklist

### Session 1.1: Implement `rg` Core Functionality

- [ ] Create [`rg`](rg) Python script with shebang and execute permissions
- [ ] Implement argument parsing using [`argparse`](https://docs.python.org/3/library/argparse.html) for flags: `-i`, `-l`, `-n`, `-C`, `--no-ignore`
- [ ] Implement [`parse_gitignore()`](rg) to parse `.gitignore` files using [`fnmatch`](https://docs.python.org/3/library/fnmatch.html)
- [ ] Implement [`should_ignore()`](rg) to check paths against gitignore patterns
- [ ] Implement [`is_binary()`](rg) to detect binary files (check for null bytes in first 8KB)
- [ ] Implement [`search_file()`](rg) to search file content for pattern matches
- [ ] Implement [`search_directory()`](rg) for recursive directory traversal using [`os.scandir()`](https://docs.python.org/3/library/os.html#os.scandir)
- [ ] Implement output formatting: `file:line:content`, `-l` (files only), `-C` (context lines)
- [ ] Add error handling for permission errors and Unicode decode errors
- [ ] Test manually on Windows 11 and verify basic functionality

### Session 1.2: Develop `rg` Unit Tests

- [ ] Create [`tests/`](tests/) directory structure
- [ ] Create [`tests/fixtures/`](tests/fixtures/) with sample files: `.gitignore`, text files, binary files
- [ ] Create [`tests/test_rg.py`](tests/test_rg.py) using [`unittest`](https://docs.python.org/3/library/unittest.html)
- [ ] Implement `TestGitignoreParsing` class with tests for wildcard, directory, negation patterns
- [ ] Implement `TestBinaryDetection` class with tests for null bytes, text files, empty files
- [ ] Implement `TestSearch` class with tests for exact match, case-insensitive, Unicode
- [ ] Implement `TestOutputFormats` class with tests for default, `-l`, `-n`, `-C` flags
- [ ] Implement `TestRecursion` class with tests for gitignore respect, `--no-ignore`, permission errors
- [ ] Add test fixtures: nested directories, various file types, `.gitignore` patterns
- [ ] Verify tests run successfully: `python -m unittest tests/test_rg.py`

### Session 1.3: Test-Fix-Test Cycle for `rg`

- [ ] Run `python -m unittest tests/test_rg.py -v` and document failures
- [ ] Fix gitignore parsing bugs (pattern matching, negation handling)
- [ ] Fix binary detection edge cases (empty files, large files)
- [ ] Fix Unicode handling issues (Windows encoding, invalid UTF-8)
- [ ] Fix permission error handling (graceful skip and continue)
- [ ] Add edge case tests discovered during debugging
- [ ] Re-run tests until all pass on Windows 11
- [ ] Perform manual integration testing on real repository
- [ ] Test on Fedora Linux (if accessible) or document cross-platform validation needed
- [ ] Update documentation with known limitations

### Session 2.1: Implement `tree` Core Functionality

- [ ] Create [`tree`](tree) Python script with shebang and execute permissions
- [ ] Implement argument parsing using [`argparse`](https://docs.python.org/3/library/argparse.html) for flags: `-L`, `-d`, `-a`, `--gitignore`
- [ ] Implement tree formatting with Unicode box chars: `├──`, `└──`, `│`
- [ ] Implement ASCII fallback detection for Windows encoding issues
- [ ] Implement [`walk_tree()`](tree) for recursive traversal using [`os.scandir()`](https://docs.python.org/3/library/os.html#os.scandir)
- [ ] Implement depth limiting (`-L NUM`) logic
- [ ] Implement directory-only mode (`-d`) and hidden files (`-a`)
- [ ] Implement file/directory counting for summary output
- [ ] Add optional gitignore support (`--gitignore` flag)
- [ ] Test manually on Windows 11 and verify Unicode/ASCII fallback

### Session 2.2: Develop `tree` Unit Tests

- [ ] Create nested directory fixtures in [`tests/fixtures/`](tests/fixtures/)
- [ ] Create [`tests/test_tree.py`](tests/test_tree.py) using [`unittest`](https://docs.python.org/3/library/unittest.html)
- [ ] Implement `TestTreeFormatting` class with tests for Unicode chars, ASCII fallback, indentation
- [ ] Implement `TestTraversal` class with tests for depth limiting, directory-only, hidden files, sorting
- [ ] Implement `TestCounting` class with tests for file counts, directory counts, summary output
- [ ] Implement `TestGitignoreSupport` class with tests for optional gitignore flag
- [ ] Implement `TestEdgeCases` class with tests for nonexistent dirs, empty dirs, permission errors, depth 0
- [ ] Add test fixtures: deep directory structures, hidden files, mixed content
- [ ] Verify tests run successfully: `python -m unittest tests/test_tree.py`

### Session 2.3: Test-Fix-Test Cycle for `tree`

- [ ] Run `python -m unittest tests/test_tree.py -v` and document failures
- [ ] Fix tree formatting bugs (Unicode/ASCII detection, indentation, last-child logic)
- [ ] Fix depth limiting edge cases (depth 0, unlimited depth)
- [ ] Fix sorting logic (directories first, alphabetical)
- [ ] Fix counting accuracy (files vs directories, hidden files)
- [ ] Fix Windows encoding issues with ASCII fallback
- [ ] Add edge case tests discovered during debugging
- [ ] Re-run tests until all pass on Windows 11
- [ ] Perform manual integration testing on real directory structures
- [ ] Test on Fedora Linux (if accessible) or document cross-platform validation needed
- [ ] Update documentation with known limitations

### Session 3.1: Implement `ctags` Core Functionality

- [ ] Create [`ctags`](ctags) Python script with shebang and execute permissions
- [ ] Implement argument parsing using [`argparse`](https://docs.python.org/3/library/argparse.html) for flags: `-R`, `-o FILE`
- [ ] Define language detection mapping: `.py`, `.js`, `.ts`, `.java`, `.c`, `.cpp`, `.h`
- [ ] Implement Python symbol extraction: `def`, `class` using [`re`](https://docs.python.org/3/library/re.html)
- [ ] Implement JavaScript/TypeScript symbol extraction: `function`, `const`, `class`
- [ ] Implement Java/C/C++ symbol extraction: function definitions, classes, structs
- [ ] Implement [`scan_files()`](ctags) for recursive file scanning
- [ ] Implement [`extract_tags()`](ctags) to parse source files and extract symbols
- [ ] Implement tags file generation: tab-separated format, `/^...$/` search patterns
- [ ] Implement alphabetical sorting of tags output
- [ ] Test manually on sample Python/JavaScript/Java files

### Session 3.2: Develop `ctags` Unit Tests

- [ ] Create source code fixtures in [`tests/fixtures/`](tests/fixtures/): `sample.py`, `sample.js`, `sample.java`
- [ ] Create [`tests/test_ctags.py`](tests/test_ctags.py) using [`unittest`](https://docs.python.org/3/library/unittest.html)
- [ ] Implement `TestPythonExtraction` class with tests for functions, classes, methods, decorators
- [ ] Implement `TestJavaScriptExtraction` class with tests for function declarations, const functions, classes, object methods
- [ ] Implement `TestJavaExtraction` class with tests for method definitions, class definitions
- [ ] Implement `TestTagFormat` class with tests for tab-separated fields, search pattern format, alphabetical sorting
- [ ] Implement `TestFileScanning` class with tests for single file, multiple files, recursive flag, language detection
- [ ] Implement `TestOutputFile` class with tests for default `tags` filename, custom output (`-o`), overwrite behavior
- [ ] Add test fixtures: sample source code with various symbol types
- [ ] Verify tests run successfully: `python -m unittest tests/test_ctags.py`

### Session 3.3: Test-Fix-Test Cycle for `ctags`

- [ ] Run `python -m unittest tests/test_ctags.py -v` and document failures
- [ ] Fix Python regex patterns (methods, decorators, edge cases)
- [ ] Fix JavaScript regex patterns (arrow functions, object methods, classes)
- [ ] Fix Java/C regex patterns (method signatures, templates)
- [ ] Fix tag format issues (tab separation, search pattern escaping, sorting)
- [ ] Fix language detection edge cases (unknown extensions, mixed-case)
- [ ] Add edge case tests discovered during debugging
- [ ] Re-run tests until all pass on Windows 11
- [ ] Perform manual integration testing on real codebase
- [ ] Verify Vim-compatible tags file format (test with `:tag` command if Vim available)
- [ ] Test on Fedora Linux (if accessible) or document cross-platform validation needed
- [ ] Update documentation with known limitations and supported symbol types

### Session 4.1: Implement `watch` Core Functionality

- [x] Create [`watch`](watch) Python script with shebang and execute permissions
- [x] Implement argument parsing using [`argparse`](https://docs.python.org/3/library/argparse.html) for flags: `-n`, `-t`, `-p`
- [x] Implement cross-platform screen clearing ([`clear_screen()`](watch:72))
- [x] Implement header formatting with timestamp and interval ([`format_header()`](watch:80))
- [x] Implement platform-aware command execution ([`run_command()`](watch:113))
- [x] Implement precise timing mode (subtracts execution time from interval)
- [x] Add Windows ANSI support and UTF-8 encoding
- [x] Implement clean Ctrl+C exit handling (exit code 0)
- [x] Test manually on Windows 11 and verify functionality

### Session 4.2: Develop `watch` Tests

- [x] Create [`test-watch.py`](test-watch.py) Python test suite (118 lines)
- [x] Implement automated test runner with multiple test cases
- [x] Test default 2s interval with date command
- [x] Test custom 5s interval with ls command
- [x] Test fast 1s interval with rg search
- [x] Verify clean exit on Ctrl+C (SIGINT)
- [x] Create [`test-watch.sh`](test-watch.sh) Bash test script using timeout command

### Session 4.3: Finalize `watch` Documentation

- [x] Update [`README.md`](README.md) to include watch in Python3 Tools section
- [x] Update [`CLAUDE.md`](CLAUDE.md) with watch polyfill documentation
- [x] Update this implementation plan status (mark watch as completed)
- [x] Document known limitations and cross-platform considerations
