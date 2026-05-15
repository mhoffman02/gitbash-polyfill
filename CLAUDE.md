# USAi API Chat CLI Tool

## Overview
Bash CLI tool for interacting with the GSA USAi AI REST API. Supports multiple AI models (Claude, Gemini) with configurable parameters for chat completions.

## Purpose
- Command-line interface for USAi API chat completions
- Cross-platform support (Windows 11 + Fedora Linux via Git Bash)
- US Federal internal tool for AI-assisted workflows
- Supports file-based and inline prompts with flexible configuration

## Files

### [`usai`](usai)
Bash wrapper script (20 lines)
- Shebang: `#!/bin/bash`
- Checks for Node.js availability
- Executes [`usai.js`](usai.js) with all arguments
- Allows invocation as `./usai` without typing `node`

### [`usai.js`](usai.js)
Node.js implementation (330 lines)
- Shebang: `#!/usr/bin/env node`
- Core logic for USAi API interaction
- Built-in JSON processing (no external dependencies)
- Uses Node.js `https` module for API requests
- Cross-platform compatible (Windows + Linux)

### [`.env`](.env)
Environment configuration (gitignored)
- **Required**: `API_KEY` for USAi API authentication
- **Optional**: Default values for model, system prompt, temperature, max_tokens, top_p
- Loaded at runtime via [`usai.js:14`](usai.js:14)
- Command-line flags override `.env` defaults
- See [`.env.sample`](.env.sample) for template

### [`.env.sample`](.env.sample)
Template for environment configuration
- Documents required `API_KEY` variable
- Shows all available configuration options with examples
- Includes commented optional parameters
- Copy to `.env` and populate with actual credentials

## Git Bash Utilities

Portable implementations of common BASH CLI utilities missing in Git Bash on Windows. These polyfills enable cross-platform compatibility without requiring admin rights or native binary installations—critical for locked-down Federal Government systems.

### [`head`](head)
Bash script polyfill (35 lines)
- Displays first N lines of a file
- Syntax: `head [-n NUM] [FILE]`
- Default: 10 lines
- Pure Bash implementation, no external dependencies

### [`tail`](tail)
Bash script polyfill (35 lines)
- Displays last N lines of a file
- Syntax: `tail [-n NUM] [FILE]`
- Default: 10 lines
- Pure Bash implementation, no external dependencies

### [`jq`](jq)
Python3 script polyfill (405 lines)
- JSON processing and filtering
- Supports piping: `echo '{"key":"value"}' | ./jq '.key'`
- Key features:
  - Object property access (`.key`, `.nested.property`)
  - Array operations (`.[]`, `.[0]`, `.[-1]`)
  - Filtering and selection
  - Pretty-printing JSON output
- **Critical dependency**: The original Bash implementation required `jq` for JSON processing, which isn't available on locked-down Federal Windows systems
- Python3 is available on both Windows 11 and Fedora Linux without additional installation

### [`rg`](rg)
Python3 script polyfill (220 lines)
- Recursive file search (ripgrep-like)
- Syntax: `rg [OPTIONS] PATTERN [PATH]`
- Key features:
  - Regex pattern matching with colorized output
  - Binary file detection and skipping
  - Gitignore-style filtering (`.git/`, `node_modules/`, etc.)
  - Flags: `-i` (ignore case), `-l` (files only), `-n` (line numbers), `-c` (count), `-w` (word boundaries), `-C NUM` (context)
  - ANSI color support on Windows
- Cross-platform (Windows 11 + Fedora Linux)
- Stdlib only (no external dependencies)

### [`tree`](tree)
Python3 script polyfill (230 lines)
- Directory tree visualization
- Syntax: `tree [OPTIONS] [PATH]`
- Key features:
  - Unicode box characters (`├──`, `└──`, `│`)
  - Depth limiting (`-L NUM`)
  - Directory-only mode (`-d`)
  - Hidden file handling (`-a` flag, skips `.git` by default)
  - Green colorized directory names
  - File/directory count summary
- Cross-platform with proper UTF-8 encoding
- Stdlib only (no external dependencies)

### [`ctags`](ctags)
Python3 script polyfill (310 lines)
- Code symbol indexing for navigation
- Syntax: `ctags [OPTIONS] [FILES...]`
- Key features:
  - Multi-language support: Python, JavaScript, TypeScript, Java, C/C++, Ruby, Go, Rust, PHP
  - Standard ctags format: `symbol\tfile\t/^pattern$/`
  - Recursive scanning (`-R`)
  - Custom output file (`-o FILE`)
  - Append mode (`-a`)
  - Alphabetical sorting
- Generates `tags` file for code navigation in editors
- Stdlib only (no external dependencies)

### [`watch`](watch)
Python3 script polyfill (218 lines)
- Execute command repeatedly at intervals
- Syntax: `watch [OPTIONS] COMMAND [ARGS...]`
- Key features:
  - Configurable interval (`-n NUM`, default 2.0s)
  - Header with timestamp and command (`-t` to hide)
  - Precise timing mode (`-p` adjusts for execution time)
  - Clean Ctrl+C exit (exit code 0)
  - ANSI color support and UTF-8 encoding on Windows
  - Platform-aware command execution (shell=True on Windows, shell=False on Linux)
- Cross-platform (Windows 11 + Fedora Linux)
- Stdlib only (no external dependencies)

**Why These Are Included:**
- Git Bash on Windows lacks these standard Unix utilities
- Federal systems often prohibit installing native binaries or require admin rights
- These pure-script implementations work identically on Windows 11 and Fedora Linux
- Enable the tool to function in restricted environments without external dependencies

## Setup

### Initial Configuration

1. **Copy the environment template:**
   ```bash
   cp .env.sample .env
   ```

2. **Add your API key to `.env`:**
   - Get your API key from: https://api.prod.gsai.mcaas.fcs.gsa.gov
   - Edit `.env` and replace `your_api_key_here` with your actual key
   - **CRITICAL**: Never commit `.env` to version control (already in [`.gitignore`](.gitignore))

3. **Verify setup:**
   ```bash
   ./usai --list-models
   ```

### Security Notes

⚠️ **IMPORTANT**: The `.env` file contains sensitive credentials and is excluded from git via [`.gitignore`](.gitignore). If you accidentally commit an API key:
1. Immediately rotate the key at https://api.prod.gsai.mcaas.fcs.gsa.gov
2. Remove the file from git history: `git rm --cached .env`
3. Verify [`.gitignore`](.gitignore) contains `.env`

## Architecture

### API Configuration
- **Base URL**: `https://api.prod.gsai.mcaas.fcs.gsa.gov/api/v1` ([`usai:8`](usai:8))
- **Authentication**: Bearer token via `API_KEY` environment variable
- **Endpoints**:
  - `GET /models` - List available models ([`usai:86`](usai:86))
  - `POST /chat/completions` - Submit chat requests ([`usai:229`](usai:229))

### Supported Models
Defined in [`VALID_MODELS`](usai:33) array:
- `claude_4_5_sonnet` (default) - Anthropic Claude 4.5 Sonnet
- `gemini-2.5-flash` - Google Gemini 2.5 Flash
- `gemini-2.5-pro` - Google Gemini 2.5 Pro

### Core Functions

#### [`show_help()`](usai:36)
Displays usage information, options, valid models, and examples

#### [`list_models()`](usai:84)
Fetches and displays available models from API
- Makes GET request to `/models` endpoint
- Shows both API response and locally configured valid models
- Exits after display

#### [`validate_model()`](usai:99)
Validates model name against [`VALID_MODELS`](usai:33) array
- Returns 0 (success) if valid
- Returns 1 (failure) if invalid

### Command-Line Options

| Flag | Long Form | Description | Default |
|------|-----------|-------------|---------|
| `-l` | `--list-models` | List available models | - |
| `-m` | `--model` | Specify model | From `.env` (`DEFAULT_MODEL`) or `claude_4_5_sonnet` |
| `-s` | `--system` | System prompt | From `.env` (`DEFAULT_SYSTEM_PROMPT`) or `"You are a helpful assistant."` |
| `-f` | `--file` | Read prompt from file | - |
| `-p` | `--prompt` | Inline user prompt | - |
| `-t` | `--temperature` | Temperature (0.0-2.0) | From `.env` (`DEFAULT_TEMPERATURE`) or API default |
| `-M` | `--max-tokens` | Max response tokens | From `.env` (`DEFAULT_MAX_TOKENS`) or API default |
| `-T` | `--top-p` | Top-p sampling (0.0-1.0) | From `.env` (`DEFAULT_TOP_P`) or API default |
| `-o` | `--output` | Save response to file | - |
| `-j` | `--json` | Show full JSON response | `false` |
| `-h` | `--help` | Show help message | - |

### Configuration Hierarchy

Settings are applied in this order (later overrides earlier):
1. **Hardcoded fallbacks** in script ([`usai:18-24`](usai:18))
2. **`.env` file** variables ([`usai:11`](usai:11))
3. **Command-line flags** (highest priority)

Example `.env` configuration:
```bash
API_KEY=your_api_key_here
DEFAULT_MODEL=gemini-2.5-flash
DEFAULT_SYSTEM_PROMPT="You are a helpful coding assistant."
DEFAULT_TEMPERATURE=0.7
DEFAULT_MAX_TOKENS=2000
```

With this `.env`, running `./usai -p "Hello"` uses Gemini 2.5 Flash at temperature 0.7, but `./usai -m claude_4_5_sonnet -p "Hello"` overrides to use Claude.

### Prompt Handling
Prompts are concatenated in order ([`usai:172-187`](usai:172)):
1. File content (if `-f` specified)
2. Inline prompt (if `-p` specified)
3. Error if neither provided

Example combining both:
```bash
./usai -f context.txt -p "Based on the above, what should I do?"
```

### Request Flow

1. **Environment Setup** ([`usai:11-21`](usai:11))
   - Load `.env` file
   - Validate `API_KEY` exists

2. **Argument Parsing** ([`usai:110-161`](usai:110))
   - Parse command-line flags
   - Store in variables

3. **Validation** ([`usai:164-193`](usai:164))
   - Validate model name
   - Build final user prompt
   - Check prompt exists

4. **JSON Payload Construction** ([`usai:196-221`](usai:196))
   - Build base payload with `jq`
   - Add optional parameters (temperature, max_tokens, top_p)

5. **API Request** ([`usai:228-233`](usai:228))
   - POST to `/chat/completions`
   - Include Authorization header
   - Capture HTTP status code

6. **Response Handling** ([`usai:236-259`](usai:236))
   - Extract HTTP status and body
   - Check for errors (non-200 status)
   - Parse JSON response
   - Display content or full JSON

7. **Output** ([`usai:262-273`](usai:262))
   - Save to file if `-o` specified
   - Display token usage

## Usage Examples

### Basic Query
```bash
./usai -p "What is the capital of France?"
```

### Use Specific Model
```bash
./usai -m gemini-2.5-flash -p "Explain quantum computing"
```

### Custom System Prompt
```bash
./usai -s "You are a code expert." -p "Write a hello world in Python"
```

### File-Based Prompt
```bash
./usai -f my_prompt.txt
```

### Advanced Configuration
```bash
./usai -m gemini-2.5-pro -t 0.7 -M 1000 -T 0.9 -p "Summarize AI trends"
```

### Save Response
```bash
./usai -o response.txt -p "Explain machine learning"
```

### Full JSON Output
```bash
./usai -j -p "What is AI?"
```

### List Available Models
```bash
./usai --list-models
```

## Dependencies

### Required Tools
- **Node.js** - JavaScript runtime (any recent version with `https` module)
- **No external packages** - Uses only Node.js built-in modules

### Platform Support
- **Linux**: Native Node.js support
- **Windows**: Node.js via standard installer or portable version
- **Fed Gov Locked-Down Systems**: Works without admin rights (portable Node.js)

### Why Node.js Instead of Bash
Original bash implementation required `jq` for JSON processing, which is not available on locked-down Federal Government Windows systems. Node.js provides:
- Built-in JSON support
- Native HTTPS client
- Cross-platform compatibility
- No external dependencies
- Already installed in most development environments

## Security

### API Key Management
- API key stored in [`.env`](.env) file (gitignored)
- Never hardcoded in script
- Loaded at runtime via `source` ([`usai:12`](usai:12))
- Transmitted via Authorization header (Bearer token)

### Best Practices
- Keep `.env` file permissions restricted (600 on Linux)
- Never commit `.env` to version control
- Use [`.env.sample`](.env.sample) as template only
- Rotate API keys periodically

## Error Handling

### Validation Errors
- Missing `.env` file → Exit with error ([`usai:14`](usai:14))
- Missing `API_KEY` → Exit with error ([`usai:19`](usai:19))
- Invalid model → Display valid models and exit ([`usai:164`](usai:164))
- Missing prompt → Show help and exit ([`usai:189`](usai:189))
- Missing prompt file → Exit with error ([`usai:175`](usai:175))

### API Errors
- Non-200 HTTP status → Display error and exit ([`usai:240`](usai:240))
- JSON parse failure → Display raw response ([`usai:256`](usai:256))

## Response Format

### Default Output
```
Sending request to USAi API...
Model: claude_4_5_sonnet
---
[AI response content]
Tokens: 150
```

### JSON Output (`-j` flag)
```json
{
  "id": "chatcmpl-...",
  "object": "chat.completion",
  "created": 1234567890,
  "model": "claude_4_5_sonnet",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "..."
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 20,
    "completion_tokens": 130,
    "total_tokens": 150
  }
}
```

## Installation

1. Clone or copy [`usai`](usai) script to desired location
2. Copy [`.env.sample`](.env.sample) to [`.env`](.env):
   ```bash
   cp .env.sample .env
   ```
3. Edit [`.env`](.env) and configure:
   ```bash
   # Required
   API_KEY=your_actual_api_key_here
   
   # Optional (customize defaults)
   DEFAULT_MODEL=claude_4_5_sonnet
   DEFAULT_SYSTEM_PROMPT="You are a helpful assistant."
   # DEFAULT_TEMPERATURE=0.7
   # DEFAULT_MAX_TOKENS=2000
   ```
4. Make script executable (Linux/Git Bash):
   ```bash
   chmod +x usai
   ```
5. Run script:
   ```bash
   ./usai -p "Hello, world!"
   ```

### Adding to PATH

**Linux/macOS:**
```bash
# Add to ~/.bashrc or ~/.zshrc
export PATH="$PATH:/path/to/script/directory"
```

**Windows (Git Bash):**
Create wrapper batch file `usai.bat` in a directory on your PATH:
```batch
@echo off
"%ProgramFiles%\Git\bin\bash.exe" -c "'/path/to/usai' %*"
```

Then invoke as: `usai -p "Hello, world!"`

## Maintenance Notes

### Configuration Management
- All user-configurable defaults are in [`.env`](.env)
- Script uses bash parameter expansion for fallbacks: `${DEFAULT_MODEL:-claude_4_5_sonnet}`
- Command-line flags always override `.env` settings
- Keep [`.env.sample`](.env.sample) updated when adding new configuration options

### Adding New Models
1. Update [`VALID_MODELS`](usai:27) array
2. Update help text in [`show_help()`](usai:38)
3. Test with `./usai -l` to verify API availability

### Modifying API Endpoint
Update [`API_BASE`](usai:8) variable if endpoint changes

### Adding New Configuration Options
1. Add variable to [`.env.sample`](.env.sample) with documentation
2. Update script to load with fallback: `VARIABLE="${ENV_VARIABLE:-default_value}"`
3. Document in [`CLAUDE.md`](CLAUDE.md) Configuration Hierarchy section
4. Update help text if user-facing

### Debugging
- Use `-j` flag to see full API response
- Check HTTP status codes in error messages
- Verify [`.env`](.env) file exists and contains valid API key
- Test with `./usai --list-models` to verify API connectivity
- Check that `.env` variables are properly exported (no spaces around `=`)

## Development Rules

### Mandatory Testing Before Completion

**RULE**: When you change script or code, YOU MUST TEST it before marking it complete. Execute at least:
- 1 happy path test (expected valid input/behavior)
- 1 unhappy path test (error handling/edge cases)

Fix any issues discovered during testing, then mark the task complete.

## Known Limitations
- No streaming support (responses are complete only)
- No conversation history management (single-turn only)
- No retry logic for failed requests
- No rate limiting handling
- No proxy support

## Future Enhancements
- Add conversation history file support
- Implement retry logic with exponential backoff
- Add streaming response support
- Support for multi-turn conversations
- Add rate limit detection and handling
- Configuration file for default settings
- Colorized output for better readability
- Progress indicator for long requests

## Related Documentation
- USAi API Documentation: https://api.prod.gsai.mcaas.fcs.gsa.gov
- Project stack reference: `/docs/stack-reference.md`
