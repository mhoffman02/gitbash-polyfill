const fs = require('fs');
const path = require('path');

jest.mock('fs');
jest.mock('path');

describe('System Prompts', () => {
  let loadSystemPrompts, clearSystemPromptsCache, detectSystemPrompt, scorePromptByKeywords, loadSystemPromptContent;
  
  beforeEach(() => {
    jest.clearAllMocks();
    
    path.join.mockImplementation((...args) => args.join('/'));
    path.extname.mockImplementation((file) => {
      const match = file.match(/\.[^.]+$/);
      return match ? match[0] : '';
    });
    
    const usai = require('../../usai.js');
    loadSystemPrompts = usai.loadSystemPrompts;
    clearSystemPromptsCache = usai.clearSystemPromptsCache;
    detectSystemPrompt = usai.detectSystemPrompt;
    scorePromptByKeywords = usai.scorePromptByKeywords;
    loadSystemPromptContent = usai.loadSystemPromptContent;
    
    // Clear cache before each test to ensure fresh state
    clearSystemPromptsCache();
  });

  describe('loadSystemPrompts()', () => {
    // Data-driven test matrix for directory scenarios
    const directoryScenarios = [
      {
        name: 'missing directory',
        dirExists: false,
        expectedSize: 0,
        expectWarning: true
      },
      {
        name: 'empty directory',
        dirExists: true,
        files: [],
        expectedSize: 0,
        expectWarning: false
      },
      {
        name: 'directory with non-md files',
        dirExists: true,
        files: ['readme.txt', 'config.json'],
        expectedSize: 0,
        expectWarning: false
      }
    ];

    test.each(directoryScenarios)(
      'handles $name',
      ({ dirExists, files, expectedSize, expectWarning }) => {
        fs.existsSync.mockReturnValue(dirExists);
        if (dirExists && files) {
          fs.readdirSync.mockReturnValue(files);
        }

        const { loadSystemPrompts } = require('../../usai.js');
        const result = loadSystemPrompts();

        expect(result.size).toBe(expectedSize);
        if (expectWarning) {
          expect(console.warn).toHaveBeenCalled();
        }
      }
    );

    // Data-driven test matrix for prompt file scenarios
    const promptFileScenarios = [
      {
        name: 'valid prompt with full metadata',
        filename: 'nodejs-architect.md',
        content: `<!--
name: NodeJS Architect
keywords: nodejs, node, javascript
extensions: .js, .mjs
priority: 80
-->
# NodeJS Architect Prompt`,
        expectedPromptName: 'nodejs-architect',
        expectedMetadata: {
          name: 'NodeJS Architect',
          keywords: ['nodejs', 'node', 'javascript'],
          extensions: ['.js', '.mjs'],
          priority: 80
        }
      },
      {
        name: 'prompt without metadata',
        filename: 'generic.md',
        content: '# Generic Prompt\nNo frontmatter here',
        expectedPromptName: 'generic',
        expectedMetadata: {
          name: 'generic',
          priority: 50
        }
      },
      {
        name: 'prompt with partial metadata',
        filename: 'gas-architect.md',
        content: `<!--
name: GAS Architect
keywords: gas, apps script
-->
# GAS Prompt`,
        expectedPromptName: 'gas-architect',
        expectedMetadata: {
          name: 'GAS Architect',
          keywords: ['gas', 'apps script']
        }
      }
    ];

    test.each(promptFileScenarios)(
      'loads $name',
      ({ filename, content, expectedPromptName, expectedMetadata }) => {
        fs.existsSync.mockReturnValue(true);
        fs.readdirSync.mockReturnValue([filename]);
        fs.readFileSync.mockReturnValue(content);

        const { loadSystemPrompts } = require('../../usai.js');
        const result = loadSystemPrompts();

        expect(result.size).toBe(1);
        expect(result.has(expectedPromptName)).toBe(true);
        
        const metadata = result.get(expectedPromptName);
        expect(metadata.name).toBe(expectedMetadata.name);
        if (expectedMetadata.keywords) {
          expect(metadata.keywords).toEqual(expectedMetadata.keywords);
        }
        if (expectedMetadata.extensions) {
          expect(metadata.extensions).toEqual(expectedMetadata.extensions);
        }
        expect(metadata.priority).toBe(expectedMetadata.priority || 50);
      }
    );

    test('caches results on subsequent calls', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readdirSync.mockReturnValue(['test.md']);
      fs.readFileSync.mockReturnValue('# Test');

      const { loadSystemPrompts } = require('../../usai.js');
      
      const result1 = loadSystemPrompts();
      const result2 = loadSystemPrompts();

      expect(result1).toBe(result2);
      expect(fs.readdirSync).toHaveBeenCalledTimes(1);
    });

    test('handles file read errors gracefully', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readdirSync.mockReturnValue(['error.md', 'valid.md']);
      fs.readFileSync
        .mockImplementationOnce(() => { throw new Error('Read error'); })
        .mockReturnValueOnce('# Valid');

      const { loadSystemPrompts } = require('../../usai.js');
      const result = loadSystemPrompts();

      expect(result.size).toBe(1);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Could not load system prompt error.md')
      );
    });
  });

  describe('detectSystemPrompt()', () => {
    beforeEach(() => {
      fs.existsSync.mockReturnValue(true);
    });

    // Data-driven test matrix for extension detection
    const extensionDetectionScenarios = [
      {
        name: 'single JS file matches nodejs prompt',
        codeFiles: ['app.js'],
        prompts: [
          { name: 'nodejs-architect', extensions: ['.js', '.mjs'], priority: 80 },
          { name: 'gas-architect', extensions: ['.gs'], priority: 70 }
        ],
        expectedPrompt: 'nodejs-architect'
      },
      {
        name: 'GAS file matches gas prompt',
        codeFiles: ['Code.gs'],
        prompts: [
          { name: 'nodejs-architect', extensions: ['.js', '.mjs'], priority: 80 },
          { name: 'gas-architect', extensions: ['.gs'], priority: 70 }
        ],
        expectedPrompt: 'gas-architect'
      },
      {
        name: 'multiple extensions match highest priority',
        codeFiles: ['app.js', 'utils.mjs'],
        prompts: [
          { name: 'nodejs-architect', extensions: ['.js', '.mjs'], priority: 80 },
          { name: 'javascript-basic', extensions: ['.js'], priority: 50 }
        ],
        expectedPrompt: 'nodejs-architect'
      },
      {
        name: 'no matching extensions returns null',
        codeFiles: ['data.json', 'readme.md'],
        prompts: [
          { name: 'nodejs-architect', extensions: ['.js', '.mjs'], priority: 80 }
        ],
        expectedPrompt: null
      },
      {
        name: 'empty code files returns null',
        codeFiles: [],
        prompts: [
          { name: 'nodejs-architect', extensions: ['.js'], priority: 80 }
        ],
        expectedPrompt: null
      },
      {
        name: 'tie-breaking by priority',
        codeFiles: ['app.js'],
        prompts: [
          { name: 'low-priority', extensions: ['.js'], priority: 30 },
          { name: 'high-priority', extensions: ['.js'], priority: 90 }
        ],
        expectedPrompt: 'high-priority'
      }
    ];

    test.each(extensionDetectionScenarios)(
      '$name',
      ({ codeFiles, prompts, expectedPrompt }) => {
        const promptFiles = prompts.map((p, i) => `prompt${i}.md`);
        fs.readdirSync.mockReturnValue(promptFiles);
        
        prompts.forEach((p, i) => {
          const content = `<!--
name: ${p.name}
extensions: ${p.extensions.join(', ')}
priority: ${p.priority}
-->
# Prompt`;
          fs.readFileSync.mockReturnValueOnce(content);
        });

        const { detectSystemPrompt } = require('../../usai.js');
        const result = detectSystemPrompt(codeFiles);

        expect(result).toBe(expectedPrompt);
      }
    );

    test('returns null when no prompts available', () => {
      fs.readdirSync.mockReturnValue([]);

      const { detectSystemPrompt } = require('../../usai.js');
      const result = detectSystemPrompt(['app.js']);

      expect(result).toBeNull();
    });
  });

  describe('scorePromptByKeywords()', () => {
    beforeEach(() => {
      fs.existsSync.mockReturnValue(true);
    });

    // Data-driven test matrix for keyword matching
    const keywordMatchingScenarios = [
      {
        name: 'exact keyword match',
        userPrompt: 'Create a nodejs application',
        prompts: [
          { name: 'nodejs-architect', keywords: ['nodejs', 'node'], priority: 80 },
          { name: 'gas-architect', keywords: ['gas', 'apps script'], priority: 70 }
        ],
        expectedPrompt: 'nodejs-architect'
      },
      {
        name: 'multiple keyword matches',
        userPrompt: 'Build a gas apps script project',
        prompts: [
          { name: 'nodejs-architect', keywords: ['nodejs', 'node'], priority: 80 },
          { name: 'gas-architect', keywords: ['gas', 'apps', 'script'], priority: 70 }
        ],
        expectedPrompt: 'gas-architect'
      },
      {
        name: 'case-insensitive matching',
        userPrompt: 'Create a NODEJS application',
        prompts: [
          { name: 'nodejs-architect', keywords: ['nodejs'], priority: 80 }
        ],
        expectedPrompt: 'nodejs-architect'
      },
      {
        name: 'no keyword matches returns null',
        userPrompt: 'Create a python script',
        prompts: [
          { name: 'nodejs-architect', keywords: ['nodejs', 'node'], priority: 80 }
        ],
        expectedPrompt: null
      },
      {
        name: 'priority tie-breaking',
        userPrompt: 'Create a javascript app',
        prompts: [
          { name: 'low-priority', keywords: ['javascript'], priority: 30 },
          { name: 'high-priority', keywords: ['javascript'], priority: 90 }
        ],
        expectedPrompt: 'high-priority'
      },
      {
        name: 'empty prompt returns null',
        userPrompt: '',
        prompts: [
          { name: 'nodejs-architect', keywords: ['nodejs'], priority: 80 }
        ],
        expectedPrompt: null
      }
    ];

    test.each(keywordMatchingScenarios)(
      '$name',
      ({ userPrompt, prompts, expectedPrompt }) => {
        const promptFiles = prompts.map((p, i) => `prompt${i}.md`);
        fs.readdirSync.mockReturnValue(promptFiles);
        
        prompts.forEach((p, i) => {
          const content = `<!--
name: ${p.name}
keywords: ${p.keywords.join(', ')}
priority: ${p.priority}
-->
# Prompt`;
          fs.readFileSync.mockReturnValueOnce(content);
        });

        const { scorePromptByKeywords } = require('../../usai.js');
        const result = scorePromptByKeywords(userPrompt);

        expect(result).toBe(expectedPrompt);
      }
    );
  });

  describe('loadSystemPromptContent()', () => {
    // Data-driven test matrix for content loading
    const contentLoadingScenarios = [
      {
        name: 'strips frontmatter from content',
        promptName: 'test-prompt',
        fileContent: `<!--
name: Test Prompt
keywords: test
-->
# Actual Content
This is the prompt body.`,
        expectedContent: '# Actual Content\nThis is the prompt body.'
      },
      {
        name: 'handles content without frontmatter',
        promptName: 'simple-prompt',
        fileContent: '# Simple Prompt\nNo frontmatter here.',
        expectedContent: '# Simple Prompt\nNo frontmatter here.'
      }
    ];

    test.each(contentLoadingScenarios)(
      '$name',
      ({ promptName, fileContent, expectedContent }) => {
        fs.existsSync.mockReturnValue(true);
        fs.readdirSync.mockReturnValue([`${promptName}.md`]);
        fs.readFileSync.mockReturnValue(fileContent); // Return same content for all reads

        const { loadSystemPromptContent, clearSystemPromptsCache } = require('../../usai.js');
        clearSystemPromptsCache(); // Clear cache to ensure fresh state for this test
        const result = loadSystemPromptContent(promptName);

        expect(result).toBe(expectedContent);
      }
    );

    test('exits with error for non-existent prompt', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readdirSync.mockReturnValue(['other.md']);
      fs.readFileSync.mockReturnValue('# Other');

      const { loadSystemPromptContent } = require('../../usai.js');
      
      expect(() => {
        loadSystemPromptContent('non-existent');
      }).toThrow('process.exit called with code 1');
      
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining("System prompt role 'non-existent' not found")
      );
    });

    test('exits with error on file read failure', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readdirSync.mockReturnValue(['test.md']);
      fs.readFileSync
        .mockReturnValueOnce('# Test') // For loadSystemPrompts
        .mockImplementationOnce(() => { throw new Error('Read error'); });

      const { loadSystemPromptContent } = require('../../usai.js');
      
      expect(() => {
        loadSystemPromptContent('test');
      }).toThrow('process.exit called with code 1');
      
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining('Error reading system prompt file')
      );
    });
  });
});
