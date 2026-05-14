const { parseArgs } = require('../../usai.js');

describe('Argument Parsing', () => {
  let originalArgv;
  let originalEnv;

  beforeEach(() => {
    jest.clearAllMocks();
    originalArgv = process.argv;
    originalEnv = { ...process.env };
    
    // Reset to minimal env
    delete process.env.DEFAULT_MODEL;
    delete process.env.DEFAULT_SYSTEM_PROMPT;
    delete process.env.DEFAULT_TEMPERATURE;
    delete process.env.DEFAULT_MAX_TOKENS;
    delete process.env.DEFAULT_TOP_P;
  });

  afterEach(() => {
    process.argv = originalArgv;
    process.env = originalEnv;
  });

  describe('parseArgs()', () => {
    // Data-driven test matrix for no arguments
    test('shows help when no arguments provided', () => {
      process.argv = ['node', 'usai.js'];

      expect(() => parseArgs()).toThrow('process.exit called with code');
      expect(console.log).toHaveBeenCalled();
    });

    // Data-driven test matrix for list commands
    const listCommandScenarios = [
      {
        name: 'list models with -l',
        args: ['-l'],
        expectedExit: null
      },
      {
        name: 'list models with --list-models',
        args: ['--list-models'],
        expectedExit: null
      },
      {
        name: 'list prompts with --list-prompts',
        args: ['--list-prompts'],
        expectedExit: null
      },
      {
        name: 'list threads with --list-threads',
        args: ['--list-threads'],
        expectedExit: null
      },
      {
        name: 'show context with --show-context',
        args: ['--show-context'],
        expectedExit: null
      }
    ];

    test.each(listCommandScenarios)(
      '$name returns null',
      ({ args }) => {
        process.argv = ['node', 'usai.js', ...args];

        // parseArgs calls functions that call process.exit, which throws in tests
        try {
          const result = parseArgs();
          expect(result).toBeNull();
        } catch (e) {
          // Expected for commands that call process.exit
          if (!e.message.includes('process.exit')) {
            throw e;
          }
        }
      }
    );

    // Data-driven test matrix for help commands
    const helpCommandScenarios = [
      { args: ['-h'] },
      { args: ['--help'] }
    ];

    test.each(helpCommandScenarios)(
      'shows help with $args',
      ({ args }) => {
        process.argv = ['node', 'usai.js', ...args];

        expect(() => parseArgs()).toThrow('process.exit called with code');
        expect(console.log).toHaveBeenCalled();
      }
    );

    // Data-driven test matrix for single flag parsing
    const singleFlagScenarios = [
      {
        name: 'model with -m',
        args: ['-m', 'gemini-2.5-flash', '-p', 'test'],
        expectedConfig: { model: 'gemini-2.5-flash' }
      },
      {
        name: 'model with --model',
        args: ['--model', 'gemini-2.5-pro', '-p', 'test'],
        expectedConfig: { model: 'gemini-2.5-pro' }
      },
      {
        name: 'system prompt with -s',
        args: ['-s', 'Custom system prompt', '-p', 'test'],
        expectedConfig: { systemPrompt: 'Custom system prompt' }
      },
      {
        name: 'system prompt with --system',
        args: ['--system', 'Another prompt', '-p', 'test'],
        expectedConfig: { systemPrompt: 'Another prompt' }
      },
      {
        name: 'role file with -r',
        args: ['-r', 'architect', '-p', 'test'],
        expectedConfig: { roleFile: 'architect' }
      },
      {
        name: 'role file with --role',
        args: ['--role', 'developer', '-p', 'test'],
        expectedConfig: { roleFile: 'developer' }
      },
      {
        name: 'prompt file with -f',
        args: ['-f', 'prompt.md', '-p', 'test'],
        expectedConfig: { promptFile: 'prompt.md' }
      },
      {
        name: 'prompt file with --file',
        args: ['--file', 'input.txt', '-p', 'test'],
        expectedConfig: { promptFile: 'input.txt' }
      },
      {
        name: 'inline prompt with -p',
        args: ['-p', 'Create a function'],
        expectedConfig: { userPrompt: 'Create a function' }
      },
      {
        name: 'inline prompt with --prompt',
        args: ['--prompt', 'Write tests'],
        expectedConfig: { userPrompt: 'Write tests' }
      },
      {
        name: 'thread with -t',
        args: ['-t', 'my-thread', '-p', 'test'],
        expectedConfig: { threadName: 'my-thread' }
      },
      {
        name: 'thread with --thread',
        args: ['--thread', 'session-1', '-p', 'test'],
        expectedConfig: { threadName: 'session-1' }
      },
      {
        name: 'output file with -o',
        args: ['-o', 'output.txt', '-p', 'test'],
        expectedConfig: { outputFile: 'output.txt' }
      },
      {
        name: 'output file with --output',
        args: ['--output', 'result.md', '-p', 'test'],
        expectedConfig: { outputFile: 'result.md' }
      },
      {
        name: 'max tokens with -M',
        args: ['-M', '2000', '-p', 'test'],
        expectedConfig: { maxTokens: '2000' }
      },
      {
        name: 'max tokens with --max-tokens',
        args: ['--max-tokens', '4000', '-p', 'test'],
        expectedConfig: { maxTokens: '4000' }
      },
      {
        name: 'top-p with -T',
        args: ['-T', '0.9', '-p', 'test'],
        expectedConfig: { topP: '0.9' }
      },
      {
        name: 'top-p with --top-p',
        args: ['--top-p', '0.95', '-p', 'test'],
        expectedConfig: { topP: '0.95' }
      },
      {
        name: 'temperature with --temperature',
        args: ['--temperature', '0.7', '-p', 'test'],
        expectedConfig: { temperature: '0.7' }
      },
      {
        name: 'plan file with --plan',
        args: ['--plan', 'plan.md', '-p', 'test'],
        expectedConfig: { planFile: 'plan.md' }
      }
    ];

    test.each(singleFlagScenarios)(
      'parses $name',
      ({ args, expectedConfig }) => {
        process.argv = ['node', 'usai.js', ...args];

        const result = parseArgs();

        expect(result).not.toBeNull();
        Object.entries(expectedConfig).forEach(([key, value]) => {
          expect(result[key]).toBe(value);
        });
      }
    );

    // Data-driven test matrix for boolean flags
    const booleanFlagScenarios = [
      {
        name: 'JSON output with -j',
        args: ['-j', '-p', 'test'],
        expectedConfig: { showJson: true }
      },
      {
        name: 'JSON output with --json',
        args: ['--json', '-p', 'test'],
        expectedConfig: { showJson: true }
      },
      {
        name: 'new thread with --new-thread',
        args: ['--new-thread', '-p', 'test'],
        expectedConfig: { newThread: true }
      },
      {
        name: 'update plan with --update-plan',
        args: ['--update-plan', '-p', 'test'],
        expectedConfig: { updatePlan: true }
      },
      {
        name: 'disable context with --disable-context',
        args: ['--disable-context', '-p', 'test'],
        expectedConfig: { disableContext: true }
      }
    ];

    test.each(booleanFlagScenarios)(
      'parses $name',
      ({ args, expectedConfig }) => {
        process.argv = ['node', 'usai.js', ...args];

        const result = parseArgs();

        expect(result).not.toBeNull();
        Object.entries(expectedConfig).forEach(([key, value]) => {
          expect(result[key]).toBe(value);
        });
      }
    );

    // Data-driven test matrix for code files
    const codeFileScenarios = [
      {
        name: 'single code file with -c',
        args: ['-c', 'app.js', '-p', 'test'],
        expectedFiles: ['app.js']
      },
      {
        name: 'single code file with --code',
        args: ['--code', 'main.js', '-p', 'test'],
        expectedFiles: ['main.js']
      },
      {
        name: 'multiple code files with -c',
        args: ['-c', 'app.js', 'utils.js', 'config.js', '-p', 'test'],
        expectedFiles: ['app.js', 'utils.js', 'config.js']
      },
      {
        name: 'code files until next flag',
        args: ['-c', 'app.js', 'utils.js', '-m', 'gemini-2.5-flash', '-p', 'test'],
        expectedFiles: ['app.js', 'utils.js']
      }
    ];

    test.each(codeFileScenarios)(
      'parses $name',
      ({ args, expectedFiles }) => {
        process.argv = ['node', 'usai.js', ...args];

        const result = parseArgs();

        expect(result).not.toBeNull();
        expect(result.codeFiles).toEqual(expectedFiles);
      }
    );

    // Data-driven test matrix for environment variable defaults
    const envDefaultScenarios = [
      {
        name: 'uses DEFAULT_MODEL from env',
        envVars: { DEFAULT_MODEL: 'gemini-2.5-pro' },
        args: ['-p', 'test'],
        expectedConfig: { model: 'gemini-2.5-pro' }
      },
      {
        name: 'uses DEFAULT_SYSTEM_PROMPT from env',
        envVars: { DEFAULT_SYSTEM_PROMPT: 'Custom default prompt' },
        args: ['-p', 'test'],
        expectedConfig: { systemPrompt: 'Custom default prompt' }
      },
      {
        name: 'uses DEFAULT_TEMPERATURE from env',
        envVars: { DEFAULT_TEMPERATURE: '0.8' },
        args: ['-p', 'test'],
        expectedConfig: { temperature: '0.8' }
      },
      {
        name: 'uses DEFAULT_MAX_TOKENS from env',
        envVars: { DEFAULT_MAX_TOKENS: '3000' },
        args: ['-p', 'test'],
        expectedConfig: { maxTokens: '3000' }
      },
      {
        name: 'uses DEFAULT_TOP_P from env',
        envVars: { DEFAULT_TOP_P: '0.92' },
        args: ['-p', 'test'],
        expectedConfig: { topP: '0.92' }
      }
    ];

    test.each(envDefaultScenarios)(
      '$name',
      ({ envVars, args, expectedConfig }) => {
        Object.entries(envVars).forEach(([key, value]) => {
          process.env[key] = value;
        });
        process.argv = ['node', 'usai.js', ...args];

        const result = parseArgs();

        expect(result).not.toBeNull();
        Object.entries(expectedConfig).forEach(([key, value]) => {
          expect(result[key]).toBe(value);
        });
      }
    );

    // Data-driven test matrix for flag precedence
    const precedenceScenarios = [
      {
        name: 'inline flag overrides env default',
        envVars: { DEFAULT_MODEL: 'claude_4_5_sonnet' },
        args: ['-m', 'gemini-2.5-flash', '-p', 'test'],
        expectedModel: 'gemini-2.5-flash'
      },
      {
        name: 'inline system prompt overrides env default',
        envVars: { DEFAULT_SYSTEM_PROMPT: 'Default prompt' },
        args: ['-s', 'Override prompt', '-p', 'test'],
        expectedSystemPrompt: 'Override prompt'
      }
    ];

    test.each(precedenceScenarios)(
      '$name',
      ({ envVars, args, expectedModel, expectedSystemPrompt }) => {
        Object.entries(envVars).forEach(([key, value]) => {
          process.env[key] = value;
        });
        process.argv = ['node', 'usai.js', ...args];

        const result = parseArgs();

        expect(result).not.toBeNull();
        if (expectedModel) {
          expect(result.model).toBe(expectedModel);
        }
        if (expectedSystemPrompt) {
          expect(result.systemPrompt).toBe(expectedSystemPrompt);
        }
      }
    );

    // Data-driven test matrix for complex combinations
    const complexScenarios = [
      {
        name: 'all flags combined',
        args: [
          '-m', 'gemini-2.5-flash',
          '-s', 'System prompt',
          '-r', 'architect',
          '-c', 'app.js', 'utils.js',
          '-f', 'prompt.md',
          '-p', 'Inline prompt',
          '-t', 'thread-1',
          '--new-thread',
          '--plan', 'plan.md',
          '--update-plan',
          '--temperature', '0.7',
          '-M', '2000',
          '-T', '0.9',
          '-o', 'output.txt',
          '-j',
          '--disable-context'
        ],
        expectedConfig: {
          model: 'gemini-2.5-flash',
          systemPrompt: 'System prompt',
          roleFile: 'architect',
          codeFiles: ['app.js', 'utils.js'],
          promptFile: 'prompt.md',
          userPrompt: 'Inline prompt',
          threadName: 'thread-1',
          newThread: true,
          planFile: 'plan.md',
          updatePlan: true,
          temperature: '0.7',
          maxTokens: '2000',
          topP: '0.9',
          outputFile: 'output.txt',
          showJson: true,
          disableContext: true
        }
      }
    ];

    test.each(complexScenarios)(
      'parses $name',
      ({ args, expectedConfig }) => {
        process.argv = ['node', 'usai.js', ...args];

        const result = parseArgs();

        expect(result).not.toBeNull();
        Object.entries(expectedConfig).forEach(([key, value]) => {
          expect(result[key]).toEqual(value);
        });
      }
    );

    // Data-driven test matrix for invalid arguments
    const invalidArgScenarios = [
      {
        name: 'unknown short flag',
        args: ['-x', 'value']
      },
      {
        name: 'unknown long flag',
        args: ['--unknown', 'value']
      },
      {
        name: 'invalid flag format',
        args: ['---triple-dash']
      }
    ];

    test.each(invalidArgScenarios)(
      'exits with error for $name',
      ({ args }) => {
        process.argv = ['node', 'usai.js', ...args];

        expect(() => parseArgs()).toThrow('process.exit called with code');
        expect(console.error).toHaveBeenCalledWith(
          expect.stringContaining('Unknown option')
        );
      }
    );

    test('returns config with default values', () => {
      process.argv = ['node', 'usai.js', '-p', 'test'];

      const result = parseArgs();

      expect(result).toMatchObject({
        model: 'claude_4_5_sonnet',
        systemPrompt: 'You are a helpful assistant.',
        userPrompt: 'test',
        promptFile: '',
        temperature: '',
        maxTokens: '',
        topP: '',
        outputFile: '',
        showJson: false,
        codeFiles: [],
        roleFile: '',
        threadName: '',
        newThread: false,
        planFile: '',
        updatePlan: false,
        disableContext: false
      });
    });
  });
});
