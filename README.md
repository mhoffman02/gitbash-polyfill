# USAi API Chat CLI Tool

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node.js-%3E%3D14.0.0-brightgreen.svg)](https://nodejs.org/)
[![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-lightgrey.svg)](https://github.com)

A cross-platform command-line interface for interacting with the GSA USAi AI REST API. Supports multiple AI models (Claude, Gemini) with configurable parameters for chat completions.

---

## Table of Contents

- [Quick Start](#quick-start)
- [Features](#features)
- [Installation](#installation)
- [Configuration](#configuration)
- [Usage](#usage)
  - [Basic Examples](#basic-examples)
  - [Advanced Usage](#advanced-usage)
- [Command-Line Options](#command-line-options)
- [API Reference](#api-reference)
- [Troubleshooting](#troubleshooting)
- [Security](#security)
- [Contributing](#contributing)
- [License](#license)

---

## Quick Start

```bash
# 1. Copy environment template
cp .env.sample .env

# 2. Add your API key to .env
# Edit .env and replace 'your_api_key_here' with your actual key

# 3. Make script executable (Linux/Git Bash)
chmod +x usai

# 4. Test your setup
./usai --list-models

# 5. Send your first query
./usai -p "What is the capital of France?"
```

---

## Features

- **Multiple AI Models**: Support for Claude 4.5 Sonnet, Gemini 2.5 Flash, and Gemini 2.5 Pro
- **Cross-Platform**: Works on Windows 11 and Fedora Linux via Git Bash
- **Zero Dependencies**: Uses only Node.js built-in modules (no external packages)
- **Flexible Input**: Accept prompts from command-line or files
- **Configurable Defaults**: Set preferences via `.env` file, override with CLI flags
- **JSON Output**: View full API responses for debugging and integration
- **File Output**: Save responses directly to files
- **Secure**: API keys stored in gitignored `.env` file
- **US Federal Ready**: Designed for locked-down government systems without admin rights

---

## Installation

### Prerequisites

- **Node.js** (version 14.0.0 or higher)
- **Git Bash** (Windows users) or standard bash shell (Linux users)

### Setup Steps

1. **Clone or download the repository:**
   ```bash
   git clone <repository-url>
   cd <repository-directory>
   ```

2. **Copy the environment template:**
   ```bash
   cp .env.sample .env
   ```

3. **Configure your API key:**
   - Get your API key from: https://api.prod.gsai.mcaas.fcs.gsa.gov
   - Edit `.env` and replace `your_api_key_here` with your actual key:
     ```bash
     API_KEY=your_actual_api_key_here
     ```

4. **Make the script executable (Linux/Git Bash):**
   ```bash
   chmod +x usai
   ```

5. **Verify installation:**
   ```bash
   ./usai --list-models
   ```

### Adding to PATH (Optional)

**Linux/macOS:**
```bash
# Add to ~/.bashrc or ~/.zshrc
export PATH="$PATH:/path/to/usai/directory"
```

**Windows (Git Bash):**

Create a wrapper batch file `usai.bat` in a directory on your PATH:
```batch
@echo off
"%ProgramFiles%\Git\bin\bash.exe" -c "'/path/to/usai' %*"
```

Then invoke as: `usai -p "Hello, world!"`

---

## Configuration

### Environment Variables

Configuration is managed through the `.env` file. Settings are applied in this order (later overrides earlier):

1. **Hardcoded fallbacks** in script
2. **`.env` file** variables
3. **Command-line flags** (highest priority)

### Available Configuration Options

| Variable | Description | Default |
|----------|-------------|---------|
| `API_KEY` | **Required** - Your USAi API authentication key | None |
| `DEFAULT_MODEL` | Default AI model to use | `claude_4_5_sonnet` |
| `DEFAULT_SYSTEM_PROMPT` | Default system prompt for AI | `"You are a helpful assistant."` |
| `DEFAULT_TEMPERATURE` | Default temperature (0.0-2.0) | API default |
| `DEFAULT_MAX_TOKENS` | Default max response tokens | API default |
| `DEFAULT_TOP_P` | Default top-p sampling (0.0-1.0) | API default |

### Example `.env` Configuration

```bash
# Required
API_KEY=your_actual_api_key_here

# Optional (customize defaults)
DEFAULT_MODEL=gemini-2.5-flash
DEFAULT_SYSTEM_PROMPT="You are a helpful coding assistant."
DEFAULT_TEMPERATURE=0.7
DEFAULT_MAX_TOKENS=2000
DEFAULT_TOP_P=0.9
```

---

## Usage

### Basic Examples

**Simple query:**
```bash
./usai -p "What is the capital of France?"
```

**Use a specific model:**
```bash
./usai -m gemini-2.5-flash -p "Explain quantum computing"
```

**Custom system prompt:**
```bash
./usai -s "You are a code expert." -p "Write a hello world in Python"
```

**Read prompt from file:**
```bash
./usai -f my_prompt.txt
```

**Combine file and inline prompt:**
```bash
./usai -f context.txt -p "Based on the above, what should I do?"
```

### Advanced Usage

**Configure all parameters:**
```bash
./usai -m gemini-2.5-pro \
       -t 0.7 \
       -M 1000 \
       -T 0.9 \
       -s "You are an expert analyst." \
       -p "Summarize AI trends"
```

**Save response to file:**
```bash
./usai -o response.txt -p "Explain machine learning"
```

**View full JSON response:**
```bash
./usai -j -p "What is AI?"
```

**List available models:**
```bash
./usai --list-models
```

---

## Command-Line Options

| Flag | Long Form | Description | Default |
|------|-----------|-------------|---------|
| `-l` | `--list-models` | List available models from API | - |
| `-m` | `--model` | Specify AI model | `claude_4_5_sonnet` or from `.env` |
| `-s` | `--system` | System prompt for AI behavior | `"You are a helpful assistant."` or from `.env` |
| `-f` | `--file` | Read user prompt from file | - |
| `-p` | `--prompt` | Inline user prompt | - |
| `-t` | `--temperature` | Temperature (0.0-2.0, higher = more creative) | API default or from `.env` |
| `-M` | `--max-tokens` | Maximum response tokens | API default or from `.env` |
| `-T` | `--top-p` | Top-p sampling (0.0-1.0) | API default or from `.env` |
| `-o` | `--output` | Save response to file | - |
| `-j` | `--json` | Show full JSON response | `false` |
| `-h` | `--help` | Show help message | - |

### Supported Models

- `claude_4_5_sonnet` - Anthropic Claude 4.5 Sonnet (default)
- `gemini-2.5-flash` - Google Gemini 2.5 Flash
- `gemini-2.5-pro` - Google Gemini 2.5 Pro

---

## API Reference

### API Configuration

- **Base URL**: `https://api.prod.gsai.mcaas.fcs.gsa.gov/api/v1`
- **Authentication**: Bearer token via `API_KEY` environment variable
- **Endpoints**:
  - `GET /models` - List available models
  - `POST /chat/completions` - Submit chat requests

### Request Flow

1. **Environment Setup** - Load `.env` file and validate `API_KEY`
2. **Argument Parsing** - Parse command-line flags and store in variables
3. **Validation** - Validate model name and build final user prompt
4. **JSON Payload Construction** - Build request payload with optional parameters
5. **API Request** - POST to `/chat/completions` with Authorization header
6. **Response Handling** - Parse JSON response and extract content
7. **Output** - Display content and optionally save to file

### Response Format

**Default Output:**
```
Sending request to USAi API...
Model: claude_4_5_sonnet
---
[AI response content]
Tokens: 150
```

**JSON Output (`-j` flag):**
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

---

## Troubleshooting

### Common Issues

**Problem: "API_KEY not set in .env file"**
- **Solution**: Ensure `.env` file exists and contains `API_KEY=your_actual_key`
- Verify no spaces around the `=` sign

**Problem: "Invalid model"**
- **Solution**: Run `./usai --list-models` to see available models
- Use one of: `claude_4_5_sonnet`, `gemini-2.5-flash`, `gemini-2.5-pro`

**Problem: "No such file or directory" when using `-f`**
- **Solution**: Verify the file path is correct and the file exists
- Use relative or absolute paths

**Problem: HTTP error responses**
- **Solution**: Use `-j` flag to see full API response for debugging
- Check API key validity at https://api.prod.gsai.mcaas.fcs.gsa.gov
- Verify network connectivity to API endpoint

**Problem: "node: command not found"**
- **Solution**: Install Node.js from https://nodejs.org/
- Verify installation with `node --version`

### Debugging Tips

- Use `-j` flag to see full API response
- Check HTTP status codes in error messages
- Verify `.env` file exists and contains valid API key
- Test with `./usai --list-models` to verify API connectivity
- Ensure `.env` variables are properly formatted (no spaces around `=`)

### Known Limitations

- No streaming support (responses are complete only)
- No conversation history management (single-turn only)
- No retry logic for failed requests
- No rate limiting handling
- No proxy support

---

## Security

### ⚠️ CRITICAL SECURITY WARNINGS

**API Key Protection:**
- The `.env` file contains sensitive credentials and is excluded from git via `.gitignore`
- **NEVER** commit `.env` to version control
- **NEVER** hardcode API keys in scripts or share them in plain text

**If you accidentally commit an API key:**
1. **Immediately** rotate the key at https://api.prod.gsai.mcaas.fcs.gsa.gov
2. Remove the file from git history: `git rm --cached .env`
3. Verify `.gitignore` contains `.env`
4. Force push to remote (if already pushed): `git push --force`

### Best Practices

- Keep `.env` file permissions restricted (600 on Linux): `chmod 600 .env`
- Never commit `.env` to version control
- Use `.env.sample` as template only (no real credentials)
- Rotate API keys periodically
- Use separate API keys for different environments/projects
- API keys are transmitted via HTTPS Authorization header (Bearer token)

---

## Contributing

Contributions are welcome! This tool is designed for US Federal internal use but follows open source best practices.

### Development Guidelines

- Maintain cross-platform compatibility (Windows 11 + Fedora Linux)
- Use only Node.js built-in modules (no external dependencies)
- Follow existing code style and conventions
- Test on both Windows and Linux before submitting changes
- Update documentation for any new features or changes

### Testing Requirements

Before marking any change complete, execute at least:
- 1 happy path test (expected valid input/behavior)
- 1 unhappy path test (error handling/edge cases)

### Adding New Models

1. Update `VALID_MODELS` array in [`usai.js`](usai.js)
2. Update help text in `show_help()` function
3. Test with `./usai -l` to verify API availability

### Adding New Configuration Options

1. Add variable to `.env.sample` with documentation
2. Update script to load with fallback: `VARIABLE="${ENV_VARIABLE:-default_value}"`
3. Document in this README
4. Update help text if user-facing

---

## License

[Specify your license here - e.g., MIT, Apache 2.0, etc.]

---

## Related Documentation

- [USAi API Documentation](https://api.prod.gsai.mcaas.fcs.gsa.gov)
- [Technical Documentation](CLAUDE.md) - Detailed technical reference for developers
- [Project Stack Reference](/docs/stack-reference.md)

---

## Included Utility Scripts

This repository includes several cross-platform utility scripts for Git Bash/Windows compatibility in the [`bin/`](bin) directory:

**BASH Tools:**
- [`bin/head`](bin/head), [`bin/tail`](bin/tail) - Standard text file utilities

**Python3 Tools:**
- [`bin/jq`](bin/jq) - JSON processing and filtering
- [`bin/rg`](bin/rg) - Recursive file search (ripgrep-like) with gitignore support
- [`bin/tree`](bin/tree) - Directory tree visualization with Unicode box characters
- [`bin/ctags`](bin/ctags) - Code symbol indexing for 9+ programming languages
- [`bin/watch`](bin/watch) - Execute command repeatedly at intervals (Unix watch polyfill)

These tools require no external dependencies and work on locked-down Federal Government systems without admin rights.

For detailed documentation on these utilities, see [`CLAUDE.md`](CLAUDE.md#git-bash-utilities).

---

## Support

For issues, questions, or feature requests, please contact your system administrator or refer to the USAi API documentation.

**API Access**: https://api.prod.gsai.mcaas.fcs.gsa.gov
