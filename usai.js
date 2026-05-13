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

// Parse command-line arguments
function parseArgs() {
  const args = process.argv.slice(2);
  const config = {
    model: process.env.DEFAULT_MODEL || 'claude_4_5_sonnet',
    systemPrompt: process.env.DEFAULT_SYSTEM_PROMPT || 'You are a helpful assistant.',
    userPrompt: '',
    promptFile: '',
    temperature: process.env.DEFAULT_TEMPERATURE || '',
    maxTokens: process.env.DEFAULT_MAX_TOKENS || '',
    topP: process.env.DEFAULT_TOP_P || '',
    outputFile: '',
    showJson: false
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '-l':
      case '--list-models':
        listModels();
        return null;
      case '-m':
      case '--model':
        config.model = args[++i];
        break;
      case '-s':
      case '--system':
        config.systemPrompt = args[++i];
        break;
      case '-f':
      case '--file':
        config.promptFile = args[++i];
        break;
      case '-p':
      case '--prompt':
        config.userPrompt = args[++i];
        break;
      case '-t':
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
  -m, --model MODEL          Specify which model to use (default from .env: ${config.model})
  -s, --system PROMPT        Set system prompt (default from .env: "${config.systemPrompt}")
  -f, --file FILE            Read user prompt from file (concatenated before inline prompt)
  -p, --prompt PROMPT        Provide user prompt inline (appended after file prompt)
  -t, --temperature TEMP     Set temperature (0.0-2.0, default from .env or API default)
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

Examples:
  # List available models
  ${path.basename(process.argv[1])} --list-models

  # Simple inline prompt (uses defaults from .env)
  ${path.basename(process.argv[1])} -p "What is the capital of France?"

  # Use specific model with custom system prompt
  ${path.basename(process.argv[1])} -m gemini-2.5-flash -s "You are a code expert." -p "Write a hello world in Python"

  # Read prompt from file
  ${path.basename(process.argv[1])} -f my_prompt.txt

  # Combine file and inline prompts
  ${path.basename(process.argv[1])} -f context.txt -p "Based on the above, what should I do?"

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

  // Build user prompt
  let finalUserPrompt = '';
  if (config.promptFile) {
    if (!fs.existsSync(config.promptFile)) {
      console.error(`Error: Prompt file '${config.promptFile}' not found`);
      process.exit(1);
    }
    finalUserPrompt = fs.readFileSync(config.promptFile, 'utf8');
  }

  if (config.userPrompt) {
    if (finalUserPrompt) {
      finalUserPrompt += '\n\n' + config.userPrompt;
    } else {
      finalUserPrompt = config.userPrompt;
    }
  }

  if (!finalUserPrompt) {
    console.error('Error: No prompt provided. Use -p for inline prompt or -f for file-based prompt.');
    process.exit(1);
  }

  // Build JSON payload
  const payload = {
    model: config.model,
    messages: [
      { role: 'system', content: config.systemPrompt },
      { role: 'user', content: finalUserPrompt }
    ]
  };

  if (config.temperature) payload.temperature = parseFloat(config.temperature);
  if (config.maxTokens) payload.max_tokens = parseInt(config.maxTokens);
  if (config.topP) payload.top_p = parseFloat(config.topP);

  const postData = JSON.stringify(payload);

  console.log('Sending request to USAi API...');
  console.log(`Model: ${config.model}`);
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

// Main
loadEnv();
const config = parseArgs();
if (config) {
  makeRequest(config);
}
