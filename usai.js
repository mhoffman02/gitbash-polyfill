#!/usr/bin/env node

// USAi API Chat Script (Node.js)
// Submits questions to USAi AI REST endpoint

const fs = require('fs');
const path = require('path');
const https = require('https');

const SCRIPT_DIR = __dirname;
const ENV_FILE = path.join(SCRIPT_DIR, '.env');
const API_BASE = 'https://api.prod.gsai.mcaas.fcs.gsa.gov/api/v1';
const VALID_MODELS = ['claude_4_5_sonnet', 'gemini-2.5-flash', 'gemini-2.5-pro'];
const CONTEXT_DIR = path.join(SCRIPT_DIR, '.usai');
const CONTEXT_FILE = path.join(CONTEXT_DIR, 'context.json');

// Load .env file
function loadEnv() {
  if (!fs.existsSync(ENV_FILE)) {
    console.error(`Error: .env file not found in ${SCRIPT_DIR}`);
    process.exit(1);
  }

  const envContent = fs.readFileSync(ENV_FILE, 'utf8');
  envContent.split('\n').forEach(line => {
    line = line.trim();
    if (line && !line.startsWith('#')) {
      const [key, ...valueParts] = line.split('=');
      if (key && valueParts.length > 0) {
        let value = valueParts.join('=').trim();
        // Remove quotes if present
        if ((value.startsWith('"') && value.endsWith('"')) || 
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }
        process.env[key.trim()] = value;
      }
    }
  });

  if (!process.env.API_KEY) {
    console.error('Error: API_KEY not found in .env file');
    process.exit(1);
  }
}

// System prompts cache
let SYSTEM_PROMPTS_CACHE = null;
const SYSTEM_PROMPTS_DIR = path.join(SCRIPT_DIR, 'system-prompts');

// Clear cache for testing
function clearSystemPromptsCache() {
  SYSTEM_PROMPTS_CACHE = null;
}

// Parse frontmatter from system prompt file
function parsePromptFrontmatter(fileContent) {
  const match = fileContent.match(/<!--\s*([\s\S]*?)\s*-->/);
  if (!match) return null;
  
  const metadata = {};
  const lines = match[1].split('\n');
  
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    
    const colonIndex = trimmed.indexOf(':');
    if (colonIndex === -1) continue;
    
    const key = trimmed.substring(0, colonIndex).trim();
    const value = trimmed.substring(colonIndex + 1).trim();
    
    if (key === 'keywords' || key === 'extensions') {
      metadata[key] = value.split(',').map(v => v.trim());
    } else if (key === 'priority') {
      metadata[key] = parseInt(value) || 50;
    } else {
      metadata[key] = value;
    }
  }
  
  return metadata;
}

// Load all system prompts from system-prompts directory
function loadSystemPrompts() {
  if (SYSTEM_PROMPTS_CACHE) return SYSTEM_PROMPTS_CACHE;
  
  const prompts = new Map();
  
  if (!fs.existsSync(SYSTEM_PROMPTS_DIR)) {
    console.warn(`Warning: System prompts directory not found: ${SYSTEM_PROMPTS_DIR}`);
    SYSTEM_PROMPTS_CACHE = prompts;
    return prompts;
  }
  
  try {
    const files = fs.readdirSync(SYSTEM_PROMPTS_DIR);
    
    for (const file of files) {
      if (!file.endsWith('.md')) continue;
      
      const filePath = path.join(SYSTEM_PROMPTS_DIR, file);
      const promptName = file.replace(/\.md$/, '');
      
      try {
        const content = fs.readFileSync(filePath, 'utf8');
        const firstChunk = content.substring(0, 500);
        const metadata = parsePromptFrontmatter(firstChunk);
        
        if (metadata && metadata.name) {
          prompts.set(promptName, {
            ...metadata,
            filePath,
            promptName,
            priority: metadata.priority || 50
          });
        } else {
          // No metadata or missing name, use filename as display name
          prompts.set(promptName, {
            name: promptName,
            filePath,
            promptName,
            priority: 50
          });
        }
      } catch (e) {
        console.warn(`Warning: Could not load system prompt ${file}: ${e.message}`);
      }
    }
  } catch (e) {
    console.warn(`Warning: Could not read system prompts directory: ${e.message}`);
  }
  
  SYSTEM_PROMPTS_CACHE = prompts;
  return prompts;
}

// Thread management
const THREADS_DIR = path.join(SCRIPT_DIR, '.usai', 'threads');

function loadThread(threadName) {
  const threadPath = path.join(THREADS_DIR, `${threadName}.json`);
  
  if (!fs.existsSync(threadPath)) {
    return [];
  }
  
  try {
    const content = fs.readFileSync(threadPath, 'utf8');
    const messages = JSON.parse(content);
    
    if (!Array.isArray(messages)) {
      console.warn(`Warning: Thread file ${threadName} is corrupted (not an array), starting fresh`);
      return [];
    }
    
    return messages;
  } catch (e) {
    console.warn(`Warning: Could not load thread ${threadName}: ${e.message}, starting fresh`);
    return [];
  }
}

function saveThread(threadName, messages) {
  try {
    if (!fs.existsSync(THREADS_DIR)) {
      fs.mkdirSync(THREADS_DIR, { recursive: true });
    }
    
    const threadPath = path.join(THREADS_DIR, `${threadName}.json`);
    fs.writeFileSync(threadPath, JSON.stringify(messages, null, 2));
  } catch (e) {
    console.error(`Error saving thread ${threadName}: ${e.message}`);
  }
}

// Plan file management
function extractPlanFromResponse(content) {
  // Look for markdown code blocks first
  const markdownBlockMatch = content.match(/```markdown\s*\n([\s\S]*?)\n```/);
  if (markdownBlockMatch) {
    return markdownBlockMatch[1].trim();
  }
  
  // Look for any code block that starts with a heading
  const codeBlockMatch = content.match(/```\s*\n(#[\s\S]*?)\n```/);
  if (codeBlockMatch) {
    return codeBlockMatch[1].trim();
  }
  
  // If content starts with a heading, assume it's the plan
  if (content.trim().startsWith('#')) {
    return content.trim();
  }
  
  // Otherwise return full content
  return content.trim();
}

function savePlan(planFile, content) {
  try {
    // Resolve plan file path relative to CWD
    const resolvedPath = path.isAbsolute(planFile) ? planFile : path.join(process.cwd(), planFile);
    
    // Create parent directory if needed
    const parentDir = path.dirname(resolvedPath);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    
    // Atomic write: temp file + rename
    const tempPath = resolvedPath + '.tmp';
    fs.writeFileSync(tempPath, content, 'utf8');
    fs.renameSync(tempPath, resolvedPath);
  } catch (e) {
    console.error(`Error saving plan file ${planFile}: ${e.message}`);
  }
}

// Context snapshot management
function captureContext() {
  try {
    // Return null if feature not enabled
    if (process.env.ENABLE_CONTEXT_SNAPSHOTS !== 'true') {
      return null;
    }
    
    const cwd = process.cwd();
    
    // Read directory contents, filter hidden files, limit to 20
    let files = [];
    try {
      const allFiles = fs.readdirSync(cwd);
      files = allFiles
        .filter(f => !f.startsWith('.'))
        .slice(0, 20);
    } catch (e) {
      console.warn(`Warning: Could not read directory contents: ${e.message}`);
    }
    
    // Build context object
    const context = {
      timestamp: new Date().toISOString(),
      cwd: cwd,
      files: files,
      lastCommand: process.argv.slice(2).join(' ')
    };
    
    // Create context directory
    if (!fs.existsSync(CONTEXT_DIR)) {
      fs.mkdirSync(CONTEXT_DIR, { recursive: true });
    }
    
    // Write context file
    fs.writeFileSync(CONTEXT_FILE, JSON.stringify(context, null, 2));
    
    return context;
  } catch (e) {
    console.warn(`Warning: Could not capture context: ${e.message}`);
    return null;
  }
}

function loadContext() {
  try {
    if (!fs.existsSync(CONTEXT_FILE)) {
      return null;
    }
    
    const content = fs.readFileSync(CONTEXT_FILE, 'utf8');
    return JSON.parse(content);
  } catch (e) {
    return null;
  }
}

function listContext() {
  const context = loadContext();
  
  console.log('Context Snapshot:');
  console.log('─────────────────────────────────────────────────────────');
  
  if (!context) {
    console.log('No context snapshot found');
    process.exit(0);
  }
  
  console.log(`\nTimestamp: ${context.timestamp}`);
  console.log(`Working Directory: ${context.cwd}`);
  console.log(`Files: ${context.files.length} visible files`);
  console.log(`Last Command: ${context.lastCommand || '(none)'}`);
  
  if (context.files.length > 0) {
    console.log('\nFiles in directory:');
    context.files.forEach(f => console.log(`  ${f}`));
  }
  
  process.exit(0);
}

function listThreads() {
  console.log('Available Threads:');
  console.log('─────────────────────────────────────────────────────────');
  
  if (!fs.existsSync(THREADS_DIR)) {
    console.log('No threads found (directory does not exist)');
    process.exit(0);
  }
  
  try {
    const files = fs.readdirSync(THREADS_DIR);
    const threadFiles = files.filter(f => f.endsWith('.json'));
    
    if (threadFiles.length === 0) {
      console.log('No threads found');
      process.exit(0);
    }
    
    for (const file of threadFiles) {
      const threadName = file.replace(/\.json$/, '');
      const threadPath = path.join(THREADS_DIR, file);
      
      try {
        const stats = fs.statSync(threadPath);
        const content = fs.readFileSync(threadPath, 'utf8');
        const messages = JSON.parse(content);
        const messageCount = Array.isArray(messages) ? messages.length : 0;
        const lastModified = stats.mtime.toISOString().replace('T', ' ').substring(0, 19);
        
        console.log(`\n${threadName}`);
        console.log(`  Messages: ${messageCount}`);
        console.log(`  Last Modified: ${lastModified}`);
      } catch (e) {
        console.log(`\n${threadName}`);
        console.log(`  Error: Could not read thread file`);
      }
    }
    
    console.log(`\nUse with: ${path.basename(process.argv[1])} -t <name> -p "Your message"`);
  } catch (e) {
    console.error(`Error listing threads: ${e.message}`);
  }
  
  process.exit(0);
}

// Load system prompt content (strips frontmatter)
function loadSystemPromptContent(promptName) {
  const prompts = loadSystemPrompts();
  const metadata = prompts.get(promptName);
  
  if (!metadata) {
    console.error(`Error: System prompt role '${promptName}' not found`);
    const available = Array.from(prompts.keys());
    if (available.length > 0) {
      console.error('Available roles:', available.join(', '));
    }
    console.error('Use --list-prompts for details');
    process.exit(1);
  }
  
  try {
    const content = fs.readFileSync(metadata.filePath, 'utf8');
    // Strip HTML comment frontmatter
    return content.replace(/<!--\s*[\s\S]*?\s*-->\s*/, '').trim();
  } catch (e) {
    console.error(`Error reading system prompt file: ${e.message}`);
    process.exit(1);
  }
}

// Detect system prompt based on code file extensions
function detectSystemPrompt(codeFiles) {
  if (!codeFiles || codeFiles.length === 0) return null;
  
  const prompts = loadSystemPrompts();
  if (prompts.size === 0) return null;
  
  // Extract unique extensions from code files
  const extensions = new Set();
  for (const file of codeFiles) {
    const ext = path.extname(file);
    if (ext) extensions.add(ext);
  }
  
  if (extensions.size === 0) return null;
  
  // Score each prompt based on extension matches
  let bestPrompt = null;
  let bestPromptKey = null;
  let bestScore = 0;
  
  for (const [promptName, metadata] of prompts) {
    if (!metadata.extensions || metadata.extensions.length === 0) continue;
    
    let matchCount = 0;
    for (const ext of extensions) {
      if (metadata.extensions.includes(ext)) {
        matchCount++;
      }
    }
    
    if (matchCount > 0) {
      const score = matchCount / extensions.size;
      const priority = metadata.priority || 50;
      
      // Use priority as tiebreaker
      if (score > bestScore || (score === bestScore && priority > (bestPromptKey ? prompts.get(bestPromptKey).priority : 0))) {
        bestScore = score;
        bestPrompt = metadata.name;
        bestPromptKey = promptName;
      }
    }
  }
  
  return bestPrompt;
}

// Score prompts by keyword matching
function scorePromptByKeywords(userPrompt) {
  if (!userPrompt) return null;
  
  const prompts = loadSystemPrompts();
  if (prompts.size === 0) return null;
  
  const userWords = userPrompt.toLowerCase().split(/\s+/);
  
  let bestPrompt = null;
  let bestPromptKey = null;
  let bestScore = 0;
  
  for (const [promptName, metadata] of prompts) {
    if (!metadata.keywords || metadata.keywords.length === 0) continue;
    
    let matchCount = 0;
    for (const keyword of metadata.keywords) {
      const keywordLower = keyword.toLowerCase();
      // Check if any user word contains the keyword (case-insensitive)
      if (userWords.some(word => word.includes(keywordLower) || keywordLower.includes(word))) {
        matchCount++;
      }
    }
    
    if (matchCount > 0) {
      const score = matchCount / metadata.keywords.length;
      const priority = metadata.priority || 50;
      
      if (score > bestScore || (score === bestScore && priority > (bestPromptKey ? prompts.get(bestPromptKey).priority : 0))) {
        bestScore = score;
        bestPrompt = metadata.name;
        bestPromptKey = promptName;
      }
    }
  }
  
  return bestPrompt;
}

// List available system prompts
function listSystemPrompts() {
  console.log('Available System Prompts:');
  console.log('─────────────────────────────────────────────────────────');
  
  const prompts = loadSystemPrompts();
  
  if (prompts.size === 0) {
    console.log('No system prompts found in system-prompts/ directory');
    process.exit(0);
  }
  
  for (const [promptName, metadata] of prompts) {
    console.log(`\n${promptName}`);
    console.log(`  Name: ${metadata.name}`);
    if (metadata.description) {
      console.log(`  Description: ${metadata.description}`);
    }
    if (metadata.extensions && metadata.extensions.length > 0) {
      console.log(`  Extensions: ${metadata.extensions.join(', ')}`);
    }
    if (metadata.keywords && metadata.keywords.length > 0) {
      console.log(`  Keywords: ${metadata.keywords.join(', ')}`);
    }
  }
  
  console.log(`\nUse with: ${path.basename(process.argv[1])} -r <name> -c file.js -p "Review this code"`);
  process.exit(0);
}

// Language mapping for code formatting
const LANG_MAP = {
  '.js': 'javascript',
  '.mjs': 'javascript',
  '.cjs': 'javascript',
  '.ts': 'typescript',
  '.py': 'python',
  '.html': 'html',
  '.htm': 'html',
  '.css': 'css',
  '.sh': 'bash',
  '.bash': 'bash',
  '.json': 'json',
  '.xml': 'xml',
  '.yaml': 'yaml',
  '.yml': 'yaml',
  '.md': 'markdown',
  '.txt': 'text',
  '.gs': 'javascript'
};

// Detect language from file extension
function detectLanguage(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return LANG_MAP[ext] || 'text';
}

// Check if file is text (not binary)
function isTextFile(filePath) {
  try {
    const buffer = fs.readFileSync(filePath);
    const sample = buffer.slice(0, Math.min(1024, buffer.length));
    
    for (let i = 0; i < sample.length; i++) {
      if (sample[i] === 0) return false;
    }
    return true;
  } catch (e) {
    return false;
  }
}

// Format a single code file with header
function formatCodeFile(filePath) {
  const fileName = path.basename(filePath);
  const language = detectLanguage(filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  
  return `---
### File: ${fileName} (${language})
\`\`\`${language}
${content}
\`\`\`
`;
}

// Validate code files
function validateCodeFiles(files) {
  const MAX_FILE_SIZE = 1024 * 1024; // 1MB
  const validFiles = [];
  
  for (const file of files) {
    const resolvedPath = path.resolve(file);
    
    if (!fs.existsSync(resolvedPath)) {
      console.error(`Error: Code file '${file}' not found`);
      process.exit(1);
    }
    
    const stats = fs.statSync(resolvedPath);
    
    if (stats.size === 0) {
      console.warn(`Warning: File '${file}' is empty, skipping...`);
      continue;
    }
    
    if (stats.size > MAX_FILE_SIZE) {
      console.error(`Error: File '${file}' exceeds 1MB limit (${(stats.size / 1024).toFixed(0)}KB)`);
      process.exit(1);
    }
    
    if (!isTextFile(resolvedPath)) {
      console.error(`Error: File '${file}' appears to be binary, not text`);
      process.exit(1);
    }
    
    validFiles.push(resolvedPath);
  }
  
  // Token estimation warning
  if (validFiles.length > 0) {
    const totalSize = validFiles.reduce((sum, file) => sum + fs.statSync(file).size, 0);
    const estimatedTokens = Math.ceil(totalSize / 4);
    
    if (estimatedTokens >= 8000) {
      console.warn(`Warning: Combined files may exceed token limits (est. ${estimatedTokens} tokens)`);
    }
  }
  
  return validFiles;
}

// Build user prompt from plan file, code files, prompt file, and inline prompt
function buildUserPrompt(config) {
  let finalPrompt = '';
  
  // 1. Load plan file if provided
  if (config.planFile) {
    const resolvedPath = path.isAbsolute(config.planFile) ? config.planFile : path.join(process.cwd(), config.planFile);
    
    if (fs.existsSync(resolvedPath)) {
      try {
        const planContent = fs.readFileSync(resolvedPath, 'utf8');
        finalPrompt += '# Current Project Plan\n\n';
        finalPrompt += planContent;
        finalPrompt += '\n\n---\n\n';
      } catch (e) {
        console.warn(`Warning: Could not read plan file '${config.planFile}': ${e.message}`);
      }
    }
    // Silently skip if plan file doesn't exist
  }
  
  // 2. Format code files if provided
  if (config.codeFiles && config.codeFiles.length > 0) {
    const validFiles = validateCodeFiles(config.codeFiles);
    
    if (validFiles.length > 0) {
      finalPrompt += '# Code Review Request\n\n';
      finalPrompt += 'The following files are uploaded for review/enhancement:\n\n';
      
      for (const file of validFiles) {
        finalPrompt += formatCodeFile(file);
      }
      
      finalPrompt += '\n';
    }
  }
  
  // 3. Append prompt file content
  if (config.promptFile) {
    if (!fs.existsSync(config.promptFile)) {
      console.error(`Error: Prompt file '${config.promptFile}' not found`);
      process.exit(1);
    }
    const fileContent = fs.readFileSync(config.promptFile, 'utf8');
    if (finalPrompt) {
      finalPrompt += '\n---\n\n' + fileContent;
    } else {
      finalPrompt = fileContent;
    }
  }
  
  // 4. Append inline prompt
  if (config.userPrompt) {
    if (finalPrompt) {
      finalPrompt += '\n\n' + config.userPrompt;
    } else {
      finalPrompt = config.userPrompt;
    }
  }
  
  if (!finalPrompt) {
    console.error('Error: No prompt provided. Use -p for inline prompt, -f for file-based prompt, or -c for code files.');
    process.exit(1);
  }
  
  // 5. Add update-plan instruction if requested
  if (config.updatePlan) {
    finalPrompt += '\n\nBased on this conversation, provide an updated version of the plan file in markdown format.';
  }
  
  return finalPrompt;
}

// Parse command-line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  
  // If no arguments, show help
  if (args.length === 0) {
    showHelp({ model: process.env.DEFAULT_MODEL || 'claude_4_5_sonnet', systemPrompt: process.env.DEFAULT_SYSTEM_PROMPT || 'You are a helpful assistant.' });
    return null;
  }
  
  const config = {
    model: process.env.DEFAULT_MODEL || 'claude_4_5_sonnet',
    systemPrompt: process.env.DEFAULT_SYSTEM_PROMPT || 'You are a helpful assistant.',
    userPrompt: '',
    promptFile: '',
    temperature: process.env.DEFAULT_TEMPERATURE || '',
    maxTokens: process.env.DEFAULT_MAX_TOKENS || '',
    topP: process.env.DEFAULT_TOP_P || '',
    outputFile: '',
    showJson: false,
    codeFiles: [],
    roleFile: '',
    threadName: '',
    newThread: false,
    planFile: '',
    updatePlan: false,
    disableContext: false
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '-l':
      case '--list-models':
        listModels();
        return null;
      case '--list-prompts':
        listSystemPrompts();
        return null;
      case '--list-threads':
        listThreads();
        return null;
      case '--show-context':
        listContext();
        return null;
      case '-m':
      case '--model':
        config.model = args[++i];
        break;
      case '-s':
      case '--system':
        config.systemPrompt = args[++i];
        break;
      case '-r':
      case '--role':
        config.roleFile = args[++i];
        break;
      case '-c':
      case '--code':
        // Collect all subsequent non-flag arguments as code files
        while (i + 1 < args.length && !args[i + 1].startsWith('-')) {
          config.codeFiles.push(args[++i]);
        }
        break;
      case '-f':
      case '--file':
        config.promptFile = args[++i];
        break;
      case '--plan':
        config.planFile = args[++i];
        break;
      case '--update-plan':
        config.updatePlan = true;
        break;
      case '--disable-context':
        config.disableContext = true;
        break;
      case '-p':
      case '--prompt':
        config.userPrompt = args[++i];
        break;
      case '-t':
      case '--thread':
        config.threadName = args[++i];
        break;
      case '--new-thread':
        config.newThread = true;
        break;
      case '--temperature':
        config.temperature = args[++i];
        break;
      case '-M':
      case '--max-tokens':
        config.maxTokens = args[++i];
        break;
      case '-T':
      case '--top-p':
        config.topP = args[++i];
        break;
      case '-o':
      case '--output':
        config.outputFile = args[++i];
        break;
      case '-j':
      case '--json':
        config.showJson = true;
        break;
      case '-h':
      case '--help':
        showHelp(config);
        return null;
      default:
        console.error(`Error: Unknown option ${args[i]}`);
        showHelp(config);
        process.exit(1);
    }
  }

  return config;
}

// Show help
function showHelp(config) {
  console.log(`Usage: ${path.basename(process.argv[1])} [OPTIONS]

Options:
  -l, --list-models          List all available models
  --list-prompts             List all available system prompt roles
  --list-threads             List all saved conversation threads
  --show-context             Display current context snapshot
  -m, --model MODEL          Specify which model to use (default from .env: ${config.model})
  -s, --system PROMPT        Set inline system prompt (overrides all other prompt options)
  -r, --role NAME            Load system prompt from system-prompts/ directory
                             Example: nodejs-architect, gas-architect
  -c, --code FILES           Upload code files for review/enhancement (space-separated)
  -f, --file FILE            Read user prompt from file (concatenated before inline prompt)
  --plan FILE                Load project plan file as context (prepended to prompt)
  --update-plan              Request AI to provide updated plan in response
  -p, --prompt PROMPT        Provide user prompt inline (appended after file prompt)
  -t, --thread NAME          Use named conversation thread (enables multi-turn context)
  --new-thread               Start fresh thread (ignore existing history)
  --disable-context          Skip context snapshot capture for this invocation
  --temperature TEMP         Set temperature (0.0-2.0, default from .env or API default)
  -M, --max-tokens NUM       Set maximum tokens for response (default from .env or API default)
  -T, --top-p VALUE          Set top-p sampling (0.0-1.0, default from .env or API default)
  -o, --output FILE          Save response to file
  -j, --json                 Show full JSON response
  -h, --help                 Show this help message

Valid Models:
  claude_4_5_sonnet          (Claude 4.5 Sonnet - Anthropic)
  gemini-2.5-flash           (Gemini 2.5 Flash - Google)
  gemini-2.5-pro             (Gemini 2.5 Pro - Google)

Configuration:
  Defaults are loaded from .env file. Command-line flags override .env settings.
  See .env.sample for available configuration options.

System Prompt Priority (highest to lowest):
  1. Explicit -s/--system inline prompt
  2. Explicit -r/--role file selection
  3. Auto-detect from -c/--code file extensions
  4. Keyword match from -p/--prompt content
  5. DEFAULT_SYSTEM_PROMPT from .env

Examples:
  # List available models
  ${path.basename(process.argv[1])} --list-models

  # List available system prompt roles
  ${path.basename(process.argv[1])} --list-prompts

  # Simple inline prompt (uses defaults from .env)
  ${path.basename(process.argv[1])} -p "What is the capital of France?"

  # Use specific model with custom system prompt
  ${path.basename(process.argv[1])} -m gemini-2.5-flash -s "You are a code expert." -p "Write a hello world in Python"

  # Read prompt from file
  ${path.basename(process.argv[1])} -f my_prompt.txt

  # Combine file and inline prompts
  ${path.basename(process.argv[1])} -f context.txt -p "Based on the above, what should I do?"

  # Upload single code file for review
  ${path.basename(process.argv[1])} -c app.js -p "Review for security issues"

  # Upload multiple files with auto-detected system prompt
  ${path.basename(process.argv[1])} -c src/auth.js src/db.js -p "Check for SQL injection vulnerabilities"

  # Explicit role selection
  ${path.basename(process.argv[1])} -r nodejs-architect -c server.js utils.js -p "Optimize performance"

  # Auto-detect from file extension (.js → nodejs-architect)
  ${path.basename(process.argv[1])} -c app.js utils.js -p "Review error handling"

  # GAS files auto-detect (.gs → gas-architect)
  ${path.basename(process.argv[1])} -c Code.gs Client.html -p "Review this GAS app"

  # Override auto-detection with explicit role
  ${path.basename(process.argv[1])} -r gas-architect -c api-client.js -p "Review GAS integration"

  # Override everything with inline system prompt
  ${path.basename(process.argv[1])} -s "You are a security expert." -c app.js -p "Find vulnerabilities"

  # Advanced options with temperature and max tokens
  ${path.basename(process.argv[1])} -m gemini-2.5-pro -t 0.7 -M 1000 -p "Explain quantum computing"

  # Save response to file and show full JSON
  ${path.basename(process.argv[1])} -j -o response.txt -p "Summarize AI trends"
`);
  process.exit(0);
}

// List models
function listModels() {
  console.log('Fetching available models from USAi API...');
  
  const options = {
    hostname: 'api.prod.gsai.mcaas.fcs.gsa.gov',
    path: '/api/v1/models',
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${process.env.API_KEY}`,
      'Accept': 'application/json'
    }
  };

  const req = https.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      try {
        const json = JSON.parse(data);
        console.log(JSON.stringify(json, null, 2));
        console.log('\nValid models configured for this script:');
        VALID_MODELS.forEach(model => console.log(model));
      } catch (e) {
        console.error('Error parsing response:', e.message);
      }
      process.exit(0);
    });
  });

  req.on('error', (e) => {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  });

  req.end();
}

// Make API request
function makeRequest(config) {
  // Validate model
  if (!VALID_MODELS.includes(config.model)) {
    console.error(`Error: Invalid model '${config.model}'`);
    console.error('Valid models are:');
    VALID_MODELS.forEach(model => console.error(`  ${model}`));
    process.exit(1);
  }

  // Capture context snapshot (if enabled and not disabled for this invocation)
  let context = null;
  if (!config.disableContext) {
    context = captureContext();
  }

  // Build user prompt from all sources
  let finalUserPrompt = buildUserPrompt(config);
  
  // Prepend context hint if available
  if (context && !config.disableContext) {
    finalUserPrompt = `[Project: ${context.files.length} files in ${path.basename(context.cwd)}]\n\n${finalUserPrompt}`;
  }

  // System prompt resolution (priority order)
  let systemPromptSource = 'default (.env)';
  let finalSystemPrompt = config.systemPrompt; // Default from .env

  // 1. Explicit inline system prompt (highest priority)
  if (config.systemPrompt !== process.env.DEFAULT_SYSTEM_PROMPT) {
    systemPromptSource = 'custom (inline)';
    // Already set to config.systemPrompt
  }
  // 2. Explicit role file selection
  else if (config.roleFile) {
    const content = loadSystemPromptContent(config.roleFile);
    const prompts = loadSystemPrompts();
    const metadata = prompts.get(config.roleFile);
    finalSystemPrompt = content;
    systemPromptSource = `${metadata.name} (role: ${config.roleFile})`;
  }
  // 3. Auto-detection from code files
  else if (config.codeFiles && config.codeFiles.length > 0) {
    const detected = detectSystemPrompt(config.codeFiles);
    if (detected) {
      const content = loadSystemPromptContent(detected);
      const prompts = loadSystemPrompts();
      const metadata = prompts.get(detected);
      finalSystemPrompt = content;
      const firstExt = path.extname(config.codeFiles[0]);
      systemPromptSource = `${metadata.name} (auto-detected from ${firstExt} files)`;
    }
  }
  // 4. Keyword matching from user prompt
  else if (config.userPrompt) {
    const matched = scorePromptByKeywords(config.userPrompt);
    if (matched) {
      const content = loadSystemPromptContent(matched);
      const prompts = loadSystemPrompts();
      const metadata = prompts.get(matched);
      finalSystemPrompt = content;
      systemPromptSource = `${metadata.name} (keyword-matched)`;
    }
  }
  // 5. Fallback to DEFAULT_SYSTEM_PROMPT (already set)

  // Load thread history if specified
  let threadHistory = [];
  if (config.threadName && !config.newThread) {
    threadHistory = loadThread(config.threadName);
    if (threadHistory.length > 0) {
      console.log(`Loaded thread '${config.threadName}' with ${threadHistory.length} messages`);
    }
  }

  // Build messages array: system prompt, then thread history, then current user prompt
  const messages = [
    { role: 'system', content: finalSystemPrompt }
  ];
  
  // Add thread history (without timestamps for API)
  threadHistory.forEach(msg => {
    messages.push({ role: msg.role, content: msg.content });
  });
  
  // Add current user prompt
  messages.push({ role: 'user', content: finalUserPrompt });

  // Build JSON payload
  const payload = {
    model: config.model,
    messages: messages
  };

  if (config.temperature) payload.temperature = parseFloat(config.temperature);
  if (config.maxTokens) payload.max_tokens = parseInt(config.maxTokens);
  if (config.topP) payload.top_p = parseFloat(config.topP);

  const postData = JSON.stringify(payload);

  console.log('Sending request to USAi API...');
  console.log(`Model: ${config.model}`);
  console.log(`System Prompt: ${systemPromptSource}`);
  console.log('---');

  const options = {
    hostname: 'api.prod.gsai.mcaas.fcs.gsa.gov',
    path: '/api/v1/chat/completions',
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.API_KEY}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Content-Length': Buffer.byteLength(postData)
    }
  };

  const req = https.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      if (res.statusCode !== 200) {
        console.error(`Error: HTTP Status ${res.statusCode}`);
        try {
          console.error(JSON.stringify(JSON.parse(data), null, 2));
        } catch (e) {
          console.error(data);
        }
        process.exit(1);
      }

      try {
        const json = JSON.parse(data);
        
        if (config.showJson) {
          console.log(JSON.stringify(json, null, 2));
        } else {
          const content = json.choices[0].message.content;
          console.log(content);
        }

        // Save to file if requested
        if (config.outputFile) {
          const outputContent = config.showJson ? JSON.stringify(json, null, 2) : json.choices[0].message.content;
          fs.writeFileSync(config.outputFile, outputContent);
          console.log(`Response saved to: ${config.outputFile}`);
        }

        // Save thread if specified
        if (config.threadName) {
          const assistantResponse = json.choices[0].message.content;
          const timestamp = new Date().toISOString();
          
          // Build updated thread history
          const updatedThread = [...threadHistory];
          updatedThread.push({ role: 'user', content: finalUserPrompt, timestamp });
          updatedThread.push({ role: 'assistant', content: assistantResponse, timestamp });
          
          saveThread(config.threadName, updatedThread);
          console.log(`Thread '${config.threadName}' saved`);
        }

        // Save plan if update requested
        if (config.updatePlan && config.planFile) {
          const assistantResponse = json.choices[0].message.content;
          const planContent = extractPlanFromResponse(assistantResponse);
          savePlan(config.planFile, planContent);
          console.log(`Plan updated: ${config.planFile}`);
        }

        // Display token usage
        const totalTokens = json.usage?.total_tokens || 'N/A';
        console.log(`Tokens: ${totalTokens}`);

      } catch (e) {
        console.error('Error parsing response:', e.message);
        console.error(data);
        process.exit(1);
      }
    });
  });

  req.on('error', (e) => {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  });

  req.write(postData);
  req.end();
}

// Export for testing
module.exports = {
  loadEnv,
  parsePromptFrontmatter,
  loadSystemPrompts,
  clearSystemPromptsCache,
  detectSystemPrompt,
  scorePromptByKeywords,
  loadSystemPromptContent,
  detectLanguage,
  isTextFile,
  formatCodeFile,
  validateCodeFiles,
  buildUserPrompt,
  parseArgs,
  showHelp,
  loadThread,
  saveThread,
  captureContext,
  loadContext,
  listContext,
  listThreads,
  listSystemPrompts,
  savePlan,
  extractPlanFromResponse,
  listModels,
  makeRequest,
  // Export constants for testing
  LANG_MAP,
  VALID_MODELS,
  API_BASE,
  SCRIPT_DIR,
  ENV_FILE,
  CONTEXT_DIR,
  CONTEXT_FILE,
  THREADS_DIR,
  SYSTEM_PROMPTS_DIR
};

// Only run if executed directly (not imported)
if (require.main === module) {
  loadEnv();
  const config = parseArgs();
  if (config) {
    makeRequest(config);
  }
}
