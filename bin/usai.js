#!/usr/bin/env node
/**
 * @file bin/usai.js
 * @description 🚀 USAi Gemini CLI Entry Point.
 * @author USAi-Claude-Sonnet-4.5 <michael.hoffman@gsa.gov>
 *
 * SEMANTIC BEACON:
 * This is the primary orchestrator for the USAi CLI. It handles command-line argument parsing,
 * configuration loading, tool registration with the global registry, and routing between
 * interactive REPL mode and non-interactive single-shot execution. It also manages
 * experimental features like MCP server connections, API endpoint probing/fallback,
 * and repository-wide architecture mapping.
 *
 * KEY EXPORTS/FUNCTIONALITY:
 * - Argument parsing via minimist
 * - Dynamic tool registration (P3-P7.3 toolsuites)
 * - API connectivity probing and fallback logic
 * - Main execution loop (REPL or Single-shot)
 */

import minimist from 'minimist';
import { loadConfig, resolveModel, pickBestCoderModel } from '../src/config.js';
import { listModels, discoverWaterfall, checkConnectivity } from '../src/client.js';
import { runRepl, runSingleShot } from '../src/repl.js';
import { registry } from '../src/tools/registry.js';
import { readFileTool }        from '../src/tools/read_file.js';
import { writeFileTool }       from '../src/tools/write_file.js';
import { editTool }            from '../src/tools/edit.js';
import { globTool }            from '../src/tools/glob.js';
import { grepSearchTool }      from '../src/tools/grep_search.js';
import { astQueryTool }        from '../src/tools/ast_query.js';
import { npmOutdatedTool }     from '../src/tools/npm_outdated.js';
import { runShellCommandTool } from '../src/tools/run_shell_command.js';
import { listDirectoryTool }   from '../src/tools/list_directory.js';
import { replaceInFilesTool }  from '../src/tools/replace_in_files.js';
import { gitDiffTool }         from '../src/tools/git_diff.js';
import { gitStatusTool }       from '../src/tools/git_status.js';
import { gitLogTool }          from '../src/tools/git_log.js';
import { saveMemoryTool }      from '../src/tools/save_memory.js';
import { webFetchTool }        from '../src/tools/web_fetch.js';
import { moveFileTool }        from '../src/tools/move_file.js';
import { deleteFileTool }      from '../src/tools/delete_file.js';
import { chromeTabsTool }      from '../src/tools/chrome/chrome_tabs.js';
import { chromeNavigateTool }  from '../src/tools/chrome/chrome_navigate.js';
import { chromeEvalTool }      from '../src/tools/chrome/chrome_eval.js';
import { chromeScreenshotTool } from '../src/tools/chrome/chrome_screenshot.js';
import { chromeSearchTool }    from '../src/tools/chrome/chrome_search.js';
import { makeDelegateToCoder }    from '../src/tools/delegate_to_coder.js';
import { makeDelegateParallel }   from '../src/tools/delegate_parallel.js';
import { makeDelegateToReviewer } from '../src/tools/delegate_to_reviewer.js';
import { repoMapTool }          from '../src/tools/repo_map.js';
import { updateActiveContextTool } from '../src/tools/update_active_context.js';
import { initProjectClaudeTool }  from '../src/tools/init_project_claude.js';
import { readFile, unlink } from 'node:fs/promises';
import { saveSession, listSessions } from '../src/session.js';
import { connectMcpServer, connectMcpServerStdio } from '../src/mcp-client.js';
import { readPdfTool } from '../src/tools/read_pdf.js';
import { spawnBackgroundIndexer } from '../src/background-indexer.js';
import { installPostCommitHook } from '../src/git-hook-manager.js';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import chalk from 'chalk';

let ollamaProcess = null;

/**
 * Stop the local Ollama server if we started it.
 */
function cleanupOllama() {
  if (ollamaProcess) {
    // Note: use sync or simple kill here as this runs on exit
    ollamaProcess.kill();
    ollamaProcess = null;
  }
}

// Ensure cleanup on various exit signals
process.on('exit', cleanupOllama);
process.on('SIGINT', () => { cleanupOllama(); process.exit(); });
process.on('SIGTERM', () => { cleanupOllama(); process.exit(); });

// P3 — core code dev tools
registry.register(readFileTool);
registry.register(writeFileTool);
registry.register(editTool);
registry.register(globTool);
registry.register(grepSearchTool);
registry.register(astQueryTool);
registry.register(npmOutdatedTool);
registry.register(runShellCommandTool);
// P4 — enhanced pipeline tools
registry.register(listDirectoryTool);
registry.register(replaceInFilesTool);
registry.register(gitDiffTool);
registry.register(gitStatusTool);
registry.register(gitLogTool);
registry.register(saveMemoryTool);
registry.register(webFetchTool);
registry.register(moveFileTool);
registry.register(deleteFileTool);
// P4 — Chrome DevTools Protocol
registry.register(chromeTabsTool);
registry.register(chromeNavigateTool);
registry.register(chromeEvalTool);
registry.register(chromeSearchTool);
// P7.3 — Browser Vision
registry.register(chromeScreenshotTool);
// P5 — repo mapping
registry.register(repoMapTool);
// P7.1 — active task scratchpad
registry.register(updateActiveContextTool);
// N2 — PDF reading via vision path
registry.register(readPdfTool);
// Project bootstrap
registry.register(initProjectClaudeTool);

const argv = minimist(process.argv.slice(2), {
  boolean: ['safe', 'verbose', 'list-models', 'help', 'version', 'auto-commit', 'checkpoint', 'json', 'map-digest', 'ask', 'fallback', 'quota-probe', 'offline'],
  string: ['model', 'loop-model', 'coder-model', 'loop-thinking', 'coder-thinking', 'key', 'base-url', 'system-prompt', 'max-turns', 'run-command', 'output', 'mcp-server', 'mcp-stdio', 'mode'],
  alias: { h: 'help', v: 'version', m: 'model' },
});

/**
 * Read stdin input stream until EOF.
 *
 * @returns {Promise<string>} The concatenated stdin content as a string.
 * @throws {Error} If reading from stdin fails.
 */
async function readStdin() {
  try {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString().trim();
  } catch (err) {
    throw new Error(`Failed to read stdin: ${err.message}\n${err.stack}`);
  }
}

/**
 * Print CLI help text to stdout.
 */
function printHelp() {
  console.log(`
Usage: usai [options] [message]

Options:
  --loop-model <name>       Model for agentic loop / tool calls (default: gemini-2.5-flash)
  --coder-model <name>      Model for code generation via delegate_to_coder (default: auto-pick best, min gemini-2.5-flash)
  -m, --model <name>        Set both loop and coder model to the same value
  --loop-thinking <level>   Thinking level for loop model: high | medium | low | none (default: none)
  --coder-thinking <level>  Thinking level for coder model: high | medium | low | none (default: high)
  --list-models             List available models from API
  --ask                     Start in ask mode — answers questions without making file edits
  --mode <name>             Start in named mode: default | ask | architect | coder (--ask is shorthand for --mode ask)
  --safe                    Prompt for confirmation before tool execution
  --verbose                 Print full tool results (not truncated 120-char preview)
  --max-turns <n>           Max agentic loop turns (default: 30)
  --key <key>               API key (overrides USAI_API_KEY env var)
  --base-url <url>          API base URL override
  --system-prompt <path>    Path to system prompt file
  --output <file>           Write final response to file (single-shot mode)
  --auto-commit             Auto git-commit after each file write/edit (opt-in)
  --checkpoint              Git-stash before each file write/edit; enables /undo (opt-in)
  --fallback                Probe GSA endpoint on startup; auto-switch to fallback (Gemini) if unreachable
  --offline                 Use local Ollama endpoint (http://localhost:11434/v1) and Gemma 4 models
  --mcp-server <url>        Connect to an MCP server (HTTP+SSE transport) and register its tools
  --mcp-stdio <command>     Connect to an MCP server via stdio (e.g. "node server.js")
  --json                    Emit NDJSON events instead of colored text (headless/CI mode)
  -h, --help                Show this help
  -v, --version             Show version

Env vars: USAI_LOOP_MODEL, USAI_CODER_MODEL, USAI_MODEL, USAI_LOOP_THINKING, USAI_CODER_THINKING,
          USAI_API_KEY, USAI_SAFE_MODE, USAI_MAX_TURNS

Examples:
  usai "explain this codebase"
  usai --loop-model gemini-2.5-flash --coder-model claude_4_5_sonnet "refactor src/agent.js"
  usai --model gemini-2.5-flash "quick question"
  usai --coder-thinking medium "write a complex algorithm"
  echo "fix this" | usai
  usai --list-models
`.trim());
}

/**
 * Probe the primary API endpoint. In TTY mode shows an 8s countdown;
 * spacebar skips immediately to fallback. In non-TTY, uses a 3s hard timeout.
 * Returns true if primary is reachable, false if fallback should be used.
 *
 * @param {Object} config - The CLI configuration object.
 * @returns {Promise<boolean>} True if primary endpoint is reachable.
 * @throws {Error} If probing logic encounters a critical failure.
 */
async function probeWithCountdown(config) {
  try {
    const COUNTDOWN_MS = 8000;
    const NONTTY_TIMEOUT_MS = 3000;
    const probeUrl = `${config.baseUrl}/models`;
    const probeKey = config.apiKey;

    const controller = new AbortController();
    const probePromise = fetch(probeUrl, {
      headers: { Authorization: `Bearer ${probeKey}` },
      signal: controller.signal,
    }).then(() => 'ok').catch(() => 'fail');

    if (!process.stdin.isTTY) {
      // Non-TTY: silent probe with hard timeout
      const timer = setTimeout(() => controller.abort(), NONTTY_TIMEOUT_MS);
      const result = await probePromise;
      clearTimeout(timer);
      return result === 'ok';
    }

    // TTY: animated countdown + spacebar to skip
    process.stdin.setRawMode(true);
    process.stdin.resume();

    let spacePressed = false;
    const onKey = (buf) => {
      if (buf[0] === 32) { spacePressed = true; }     // spacebar
      if (buf[0] === 3)  { process.exit(1); }          // Ctrl-C
    };
    process.stdin.on('data', onKey);

    const TICK_MS = 100;
    let elapsed = 0;

    const countdownResult = await new Promise((resolve) => {
      const interval = setInterval(() => {
        elapsed += TICK_MS;
        if (spacePressed) {
          clearInterval(interval);
          resolve('skip');
          return;
        }
        if (elapsed >= COUNTDOWN_MS) {
          clearInterval(interval);
          resolve('timeout');
          return;
        }
        const remaining = ((COUNTDOWN_MS - elapsed) / 1000).toFixed(1);
        process.stderr.write(`\r  ${chalk.yellow('⚡')} Probing GSA endpoint... ${chalk.bold(remaining + 's')}  [SPACE = skip to fallback]   `);
      }, TICK_MS);

      // If probe resolves before countdown, cancel interval
      probePromise.then((r) => {
        if (r === 'ok') { clearInterval(interval); resolve('probe-ok'); }
      });
    });

    process.stdin.removeListener('data', onKey);
    process.stdin.setRawMode(false);
    process.stderr.write('\r' + ' '.repeat(70) + '\r'); // clear line

    if (countdownResult === 'probe-ok') return true;

    controller.abort(); // cancel any in-flight probe
    return false;
  } catch (err) {
    throw new Error(`Endpoint probe failed: ${err.message}\n${err.stack}`);
  }
}

/**
 * Main entry point: parse args, load config, register factory tools, and run REPL or single-shot.
 *
 * @returns {Promise<void>}
 * @throws {Error} If critical initialization or execution fails.
 */
async function main() {
  try {
    if (argv.help) { printHelp(); process.exit(0); }
    if (argv.version) { console.log('usai v0.1.0'); process.exit(0); }

    // 0. OFFLINE OVERRIDE: If --offline is set, force Ollama defaults early
    if (argv.offline) {
      process.env.USAI_BASE_URL = 'http://localhost:11434/v1';
      process.env.USAI_API_KEY = process.env.USAI_API_KEY || 'ollama';
      if (!argv.model && !argv['loop-model']) {
        process.env.USAI_LOOP_MODEL = 'gemma4:e4b';
      }
      if (!argv.model && !argv['coder-model']) {
        process.env.USAI_CODER_MODEL = 'gemma4:e4b';
      }
    }

    // 1. FAIL-FAST: Connectivity check before any heavy API calls
    const isMock = (argv.key || process.env.USAI_API_KEY || '').startsWith('mock-');
    let connectivity = { anyAvailable: true, gsaAvailable: true, geminiAvailable: true, ollamaAvailable: true };

    if (!isMock && !argv.json) {
      connectivity = await checkConnectivity();
      if (!connectivity.anyAvailable) {
        console.error(chalk.red('\n  ⚠  OFFLINE: No connection to GSA, Gemini, or Ollama endpoints detected.'));
        console.error(chalk.dim('  Please check your network connection or ensure Ollama is running locally.\n'));
        if (!argv.fallback && !argv.offline) process.exit(1);
      }

      if (argv.offline && !connectivity.ollamaAvailable) {
        console.error(chalk.yellow('\r  ⚡ Ollama not running. Attempting to start local server... '));
        try {
          // Use full path if binary is in ~/bin
          const homeBin = path.join(os.homedir(), 'bin', 'ollama');
          ollamaProcess = spawn(homeBin, ['serve'], { detached: true, stdio: 'ignore' });
          ollamaProcess.unref();

          let ready = false;
          for (let i = 0; i < 15; i++) {
            await new Promise(r => setTimeout(r, 1000));
            const check = await checkConnectivity();
            if (check.ollamaAvailable) {
              ready = true;
              break;
            }
            process.stderr.write(chalk.dim('.'));
          }

          if (ready) {
            console.error(chalk.green(' done.\n'));
            connectivity.ollamaAvailable = true;
          } else {
            console.error(chalk.red(' failed.\n'));
            process.exit(1);
          }
        } catch (err) {
          console.error(chalk.red(`\n  ⚠  Failed to start Ollama: ${err.message}`));
          process.exit(1);
        }
      }
    }

    let config;
    try {
      config = loadConfig(argv);
    } catch (err) {
      console.error(chalk.red(`Configuration error: ${err.message}`));
      process.exit(1);
    }

    // 2. Fetch live model list ONLY if endpoint is reachable and not in mock mode
    let liveModels = [];
    const shouldFetchModels = !isMock && (connectivity.gsaAvailable || argv.fallback || (argv.offline && connectivity.ollamaAvailable));

    if (shouldFetchModels) {
      try {
        // If GSA is down but we have fallback, listModels might still fail if called before swap
        // so we guard it or wait until after fallback swap.
        if (connectivity.gsaAvailable || (argv.offline && connectivity.ollamaAvailable)) {
          liveModels = await listModels(config);
        }
      } catch {
        // Silently skip if endpoint unreachable — we'll handle swap/offline below
      }
    }

    // 3. Resolve models (using live list if we got one)
    if (liveModels.length) {
      config.loopModel = resolveModel(config.loopModel, liveModels);
      // Resolve coder model: explicit flags take precedence, then use config default
      const isCoderExplicit = argv['coder-model'] || process.env.USAI_CODER_MODEL;
      if (isCoderExplicit) {
        config.coderModel = resolveModel(config.coderModel, liveModels);
      } else {
        // Use DEFAULT_CODER_MODEL; only fallback to pickBestCoderModel if not available
        const resolved = resolveModel(config.coderModel, liveModels);
        if (resolved === config.coderModel && !liveModels.includes(config.coderModel)) {
          // Default not found in live models, pick best available
          const bestCoder = pickBestCoderModel(liveModels);
          if (bestCoder) config.coderModel = bestCoder;
        } else {
          config.coderModel = resolved;
        }
      }
    }

    // 4. --fallback: probe primary; swap if needed
    if (argv['fallback']) {
      if (!config.fallbackBaseUrl) {
        console.error(chalk.yellow('Warning: --fallback set but USAI_FALLBACK_BASE_URL is not configured. Skipping probe.'));
      } else {
        // If we already know GSA is down from the early check, swap immediately
        const useFallback = !connectivity.gsaAvailable || !(await probeWithCountdown(config));

        if (!useFallback) {
          console.error(chalk.green('✓ GSA endpoint reachable — using primary config'));
        } else {
          // Loud fallback banner
          console.error(chalk.bgYellow.black('\n  ⚠  GSA UNREACHABLE — SWITCHING TO FALLBACK (GEMINI)  ⚠  \n'));
          console.error(chalk.yellow(`  Base URL : ${config.fallbackBaseUrl}`));
          console.error(chalk.yellow(`  Loop model: ${config.fallbackLoopModel || config.loopModel}`));
          console.error(chalk.yellow(`  Coder model: ${config.fallbackCoderModel || config.coderModel}`));
          console.error('');
          config.baseUrl    = config.fallbackBaseUrl;
          if (config.fallbackApiKey)    config.apiKey    = config.fallbackApiKey;
          if (config.fallbackLoopModel) config.loopModel = config.fallbackLoopModel;
          if (config.fallbackCoderModel) config.coderModel = config.fallbackCoderModel;
          // Re-resolve model names against fallback endpoint's model list
          try {
            liveModels = await listModels(config);
            config.loopModel  = resolveModel(config.loopModel,  liveModels);

            // Re-apply dynamic pick on fallback endpoint if coder wasn't explicit
            const isCoderExplicit = argv['coder-model'] || process.env.USAI_CODER_MODEL || argv.model || process.env.USAI_MODEL;
            if (!isCoderExplicit) {
              const bestCoder = pickBestCoderModel(liveModels);
              if (bestCoder) {
                config.coderModel = bestCoder;
              } else {
                config.coderModel = resolveModel(config.coderModel, liveModels);
              }
            } else {
              config.coderModel = resolveModel(config.coderModel, liveModels);
            }

            // Initialize model waterfall for fallback strategy
            await discoverWaterfall(config);
          } catch { /* proceed with typed names */ }
        }
      }
    }

    // 5. --offline: Initialize waterfall for local models
    if (argv.offline && liveModels.length) {
      await discoverWaterfall(config);
    }

    if (argv['list-models']) {
      (liveModels.length ? liveModels : ['(could not reach API)']).forEach(m => console.log(m));
      process.exit(0);
    }

    // Opt-in flags wired into config so repl/agent can thread them to registry.execute()
    config.autoCommit = argv['auto-commit'] ?? false;
    config.checkpoint = argv['checkpoint'] ?? false;
    config.initialMode = argv['mode'] || (argv['ask'] ? 'ask' : undefined);

    // Register factory tools after config is fully resolved (need coderModel)
    registry.register(makeDelegateToCoder(config));
    registry.register(makeDelegateParallel(config));
    registry.register(makeDelegateToReviewer(config));

    // --mcp-server <url>: connect to an MCP server and register its tools before routing
    if (argv['mcp-server']) {
      try {
        const { tools: mcpTools } = await connectMcpServer(argv['mcp-server']);
        for (const t of mcpTools) registry.register(t);
        if (!argv.json) {
          console.error(chalk.dim(`MCP: connected to ${argv['mcp-server']} — ${mcpTools.length} tool(s) registered`));
        }
      } catch (err) {
        console.error(chalk.red(`MCP connection failed: ${err.message}`));
        process.exit(1);
      }
    }

    // --mcp-stdio <command>: spawn an MCP server process and register its tools
    if (argv['mcp-stdio']) {
      try {
        const parts = argv['mcp-stdio'].trim().split(/\s+/);
        const [cmd, ...cmdArgs] = parts;
        const { tools: mcpTools } = await connectMcpServerStdio(cmd, cmdArgs);
        for (const t of mcpTools) registry.register(t);
        if (!argv.json) {
          console.error(chalk.dim(`MCP stdio: connected to "${argv['mcp-stdio']}" — ${mcpTools.length} tool(s) registered`));
        }
      } catch (err) {
        console.error(chalk.red(`MCP stdio connection failed: ${err.message}`));
        process.exit(1);
      }
    }

    // --map-digest: generate semantic architecture digest via one loop-model call, cache to ~/.usai/map-digest.md
    if (argv['map-digest']) {
      try {
        const { generateDigest } = await import('../src/map-digest.js');
        const { writeFile } = await import('node:fs/promises');
        const digest = await generateDigest(config);
        if (digest) {
          const digestPath = path.join(os.homedir(), '.usai', 'map-digest.md');
          await writeFile(digestPath, `<!-- builtAt: ${Date.now()} -->\n${digest}\n`, 'utf-8');
          if (!argv.json) {
            console.error(chalk.dim('map-digest: cached to ~/.usai/map-digest.md'));
          }
        }
      } catch (err) {
        console.error(chalk.yellow(`Warning: digest generation failed: ${err.message}\n${err.stack}`));
      }
    }

    // Background file indexer: spawn detached process to update cache
    // Only in interactive mode (TTY) — skip for single-shot and non-interactive
    if (process.stdin.isTTY && !argv['run-command'] && !argv._[0]) {
      try {
        spawnBackgroundIndexer(process.cwd());
      } catch (err) {
        // Graceful degradation: non-blocking on failure
        if (process.env.DEBUG) {
          console.error(chalk.dim(`[background-indexer] Spawn failed: ${err.message}`));
        }
      }

      // Install git post-commit hook for automatic cache updates
      try {
        installPostCommitHook(process.cwd());
      } catch (err) {
        // Graceful degradation: non-blocking on failure
        if (process.env.DEBUG) {
          console.error(chalk.dim(`[git-hook] Installation failed: ${err.message}`));
        }
      }
    }

    // --json: structured NDJSON output for headless/CI use
    config.jsonMode = argv.json ?? false;

    // --run-command <cmd>: execute a single slash command non-interactively and exit.
    if (argv['run-command']) {
      const [command, ...cmdArgs] = argv['run-command'].replace(/^\//, '').split(/\s+/);
      switch (command) {
      case 'tools': {
        const tools = registry.list();
        tools.forEach(t => console.log(`  ${t.name}: ${t.description}`));
        console.log(`\nTotal: ${tools.length} tools`);
        break;
      }
      case 'models':
        console.log(`Loop model:  ${config.loopModel}`);
        console.log(`Coder model: ${config.coderModel}`);
        break;
      case 'memory': {
        const sub = cmdArgs[0] || 'show';
        const memFile = path.join(os.homedir(), '.usai', 'memory.md');
        if (sub === 'show') {
          try {
            const content = await readFile(memFile, 'utf-8');
            console.log(content.trimEnd());
          } catch (err) {
            if (err.code === 'ENOENT') console.log('No memory file yet — use save_memory tool to add entries');
            else throw err;
          }
        } else if (sub === 'clear') {
          try {
            await unlink(memFile);
            console.log('Memory cleared');
          } catch (err) {
            if (err.code === 'ENOENT') console.log('No memory file to clear');
            else throw err;
          }
        }
        break;
      }
      case 'session': {
        const sub = cmdArgs[0];
        if (sub === 'save') {
          const { filename } = await saveSession([]);
          console.log(`Session saved: ${filename}`);
        } else if (sub === 'list') {
          const files = await listSessions();
          if (files.length === 0) console.log('No saved sessions');
          else files.forEach((f, i) => console.log(`  ${i + 1}. ${f}`));
        } else {
          console.error('Usage: --run-command "session save|list"');
          process.exit(1);
        }
        break;
      }
      default:
        console.error(`Unknown --run-command: ${command}`);
        process.exit(1);
      }
      process.exit(0);
    }

    if (argv._[0]) {
      await runSingleShot(argv._[0], config);
      return;
    }

    if (!process.stdin.isTTY) {
      const input = await readStdin();
      if (input) await runSingleShot(input, config);
      return;
    }

    await runRepl(config);
  } catch (err) {
    throw new Error(`Main execution failed: ${err.message}\n${err.stack}`);
  }
}

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  const stack = reason instanceof Error ? reason.stack : '';
  console.error(chalk.red(`Unhandled error: ${msg}`));
  console.error(chalk.dim(stack));
  process.exit(1);
});

main().catch(err => {
  console.error(chalk.red(`Fatal Error: ${err.message}`));
  console.error(chalk.dim(err.stack));
  process.exit(1);
});
