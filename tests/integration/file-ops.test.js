const fs = require('fs');
const path = require('path');
const {
  formatCodeFile,
  validateCodeFiles,
  savePlan,
  extractPlanFromResponse
} = require('../../usai.js');

jest.mock('fs');
jest.mock('path');

describe('File Operations Integration', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    
    path.basename.mockImplementation((p) => p.split('/').pop());
    path.resolve.mockImplementation((p) => `/resolved/${p}`);
    path.dirname.mockImplementation((p) => p.split('/').slice(0, -1).join('/') || '/');
    path.isAbsolute.mockImplementation((p) => p.startsWith('/'));
    path.join.mockImplementation((...args) => args.join('/'));
    path.extname.mockImplementation((p) => {
      const match = p.match(/\.[^.\/]+$/);
      return match ? match[0] : '';
    });
  });

  describe('formatCodeFile()', () => {
    // Data-driven test matrix for file formatting
    const formatScenarios = [
      {
        name: 'JavaScript file',
        filePath: '/path/to/app.js',
        fileContent: 'console.log("Hello");',
        expectedLanguage: 'javascript',
        expectedFileName: 'app.js'
      },
      {
        name: 'Python file',
        filePath: '/path/to/script.py',
        fileContent: 'print("Hello")',
        expectedLanguage: 'python',
        expectedFileName: 'script.py'
      },
      {
        name: 'TypeScript file',
        filePath: '/path/to/main.ts',
        fileContent: 'const x: number = 5;',
        expectedLanguage: 'typescript',
        expectedFileName: 'main.ts'
      }
    ];

    test.each(formatScenarios)(
      'formats $name correctly',
      ({ filePath, fileContent, expectedLanguage, expectedFileName }) => {
        fs.readFileSync.mockReturnValue(fileContent);

        const result = formatCodeFile(filePath);

        expect(result).toContain(`### File: ${expectedFileName}`);
        expect(result).toContain(`(${expectedLanguage})`);
        expect(result).toContain('```' + expectedLanguage);
        expect(result).toContain(fileContent);
        expect(result).toContain('```');
      }
    );
  });

  describe('validateCodeFiles()', () => {
    // Data-driven test matrix for validation scenarios
    const validationScenarios = [
      {
        name: 'valid single file',
        files: ['app.js'],
        setupMocks: () => {
          fs.existsSync.mockReturnValue(true);
          fs.statSync.mockReturnValue({ size: 1000 });
          fs.readFileSync.mockReturnValue('console.log("test");');
        },
        expectedValid: ['/resolved/app.js'],
        expectExit: false
      },
      {
        name: 'multiple valid files',
        files: ['app.js', 'utils.js', 'config.js'],
        setupMocks: () => {
          fs.existsSync.mockReturnValue(true);
          fs.statSync.mockReturnValue({ size: 500 });
          fs.readFileSync.mockReturnValue('// code');
        },
        expectedValid: ['/resolved/app.js', '/resolved/utils.js', '/resolved/config.js'],
        expectExit: false
      },
      {
        name: 'missing file',
        files: ['missing.js'],
        setupMocks: () => {
          fs.existsSync.mockReturnValue(false);
        },
        expectExit: true,
        expectedError: 'not found'
      },
      {
        name: 'empty file (skipped)',
        files: ['empty.js', 'valid.js'],
        setupMocks: () => {
          fs.existsSync.mockReturnValue(true);
          fs.statSync
            .mockReturnValueOnce({ size: 0 })
            .mockReturnValueOnce({ size: 100 })
            .mockReturnValueOnce({ size: 100 });
          fs.readFileSync.mockReturnValue('// code');
        },
        expectedValid: ['/resolved/valid.js'],
        expectWarning: 'empty',
        expectExit: false
      },
      {
        name: 'file exceeds 1MB limit',
        files: ['huge.js'],
        setupMocks: () => {
          fs.existsSync.mockReturnValue(true);
          fs.statSync.mockReturnValue({ size: 2 * 1024 * 1024 });
        },
        expectExit: true,
        expectedError: 'exceeds 1MB limit'
      },
      {
        name: 'binary file',
        files: ['image.png'],
        setupMocks: () => {
          fs.existsSync.mockReturnValue(true);
          fs.statSync.mockReturnValue({ size: 1000 });
          fs.readFileSync.mockReturnValue(Buffer.from([0x00, 0x01, 0x02]));
        },
        expectExit: true,
        expectedError: 'appears to be binary'
      }
    ];

    test.each(validationScenarios)(
      'validates $name',
      ({ files, setupMocks, expectedValid, expectExit, expectedError, expectWarning }) => {
        setupMocks();

        if (expectExit) {
          expect(() => {
            validateCodeFiles(files);
          }).toThrow('process.exit called with code 1');
          
          if (expectedError) {
            expect(console.error).toHaveBeenCalledWith(
              expect.stringContaining(expectedError)
            );
          }
        } else {
          const result = validateCodeFiles(files);
          expect(result).toEqual(expectedValid);
          if (expectWarning) {
            expect(console.warn).toHaveBeenCalledWith(
              expect.stringContaining(expectWarning)
            );
          }
        }
      }
    );

    // Data-driven test matrix for token estimation
    const tokenEstimationScenarios = [
      {
        name: 'small files (no warning)',
        files: ['small1.js', 'small2.js'],
        fileSizes: [1000, 1000],
        expectWarning: false
      },
      {
        name: 'large files (warning)',
        files: ['large1.js', 'large2.js'],
        fileSizes: [20000, 20000],
        expectWarning: true,
        expectedTokens: 10000
      },
      {
        name: 'exactly at threshold',
        files: ['file.js'],
        fileSizes: [32000],
        expectWarning: true,
        expectedTokens: 8000
      }
    ];

    test.each(tokenEstimationScenarios)(
      'estimates tokens for $name',
      ({ files, fileSizes, expectWarning, expectedTokens }) => {
        fs.existsSync.mockReturnValue(true);
        fileSizes.forEach((size, i) => {
          fs.statSync.mockReturnValueOnce({ size });
          if (i < fileSizes.length) {
            fs.statSync.mockReturnValueOnce({ size });
          }
        });
        fs.readFileSync.mockReturnValue('// code');

        validateCodeFiles(files);

        if (expectWarning) {
          expect(console.warn).toHaveBeenCalledWith(
            expect.stringMatching(/token limits.*\d+ tokens/)
          );
        } else {
          expect(console.warn).not.toHaveBeenCalled();
        }
      }
    );
  });

  describe('extractPlanFromResponse()', () => {
    // Data-driven test matrix for plan extraction
    const extractionScenarios = [
      {
        name: 'markdown code block',
        response: '```markdown\n# Plan\n## Step 1\nDo something\n```',
        expectedPlan: '# Plan\n## Step 1\nDo something'
      },
      {
        name: 'generic code block with heading',
        response: '```\n# Architecture Plan\nDetails here\n```',
        expectedPlan: '# Architecture Plan\nDetails here'
      },
      {
        name: 'raw markdown starting with heading',
        response: '# Project Plan\n\n## Overview\nThis is the plan.',
        expectedPlan: '# Project Plan\n\n## Overview\nThis is the plan.'
      },
      {
        name: 'mixed content with markdown block',
        response: 'Here is the plan:\n\n```markdown\n# Implementation\nSteps\n```\n\nEnd.',
        expectedPlan: '# Implementation\nSteps'
      },
      {
        name: 'no markdown structure',
        response: 'This is just plain text without any markdown.',
        expectedPlan: 'This is just plain text without any markdown.'
      },
      {
        name: 'multiple code blocks (first wins)',
        response: '```markdown\n# First\n```\n\n```markdown\n# Second\n```',
        expectedPlan: '# First'
      }
    ];

    test.each(extractionScenarios)(
      'extracts $name',
      ({ response, expectedPlan }) => {
        const result = extractPlanFromResponse(response);
        expect(result).toBe(expectedPlan);
      }
    );
  });

  describe('savePlan()', () => {
    // Data-driven test matrix for plan saving
    const savePlanScenarios = [
      {
        name: 'absolute path',
        planFile: '/absolute/path/plan.md',
        content: '# Plan Content',
        isAbsolute: true
      },
      {
        name: 'relative path',
        planFile: 'plans/plan.md',
        content: '# Relative Plan',
        isAbsolute: false
      },
      {
        name: 'nested directory creation',
        planFile: 'deep/nested/path/plan.md',
        content: '# Nested Plan',
        isAbsolute: false,
        dirExists: false
      }
    ];

    test.each(savePlanScenarios)(
      'saves plan with $name',
      ({ planFile, content, isAbsolute, dirExists = true }) => {
        path.isAbsolute.mockReturnValue(isAbsolute);
        fs.existsSync.mockReturnValue(dirExists);
        fs.mkdirSync.mockReturnValue(undefined);
        fs.writeFileSync.mockReturnValue(undefined);
        fs.renameSync.mockReturnValue(undefined);
        
        process.cwd = jest.fn().mockReturnValue('/current/dir');

        savePlan(planFile, content);

        // Should write to temp file
        expect(fs.writeFileSync).toHaveBeenCalledWith(
          expect.stringContaining('.tmp'),
          content,
          'utf8'
        );

        // Should rename temp to final
        expect(fs.renameSync).toHaveBeenCalled();

        // Should create directory if needed
        if (!dirExists) {
          expect(fs.mkdirSync).toHaveBeenCalledWith(
            expect.any(String),
            { recursive: true }
          );
        }
      }
    );

    // Data-driven test matrix for error handling
    const errorScenarios = [
      {
        name: 'write error',
        setupError: () => {
          fs.writeFileSync.mockImplementation(() => {
            throw new Error('Write failed');
          });
        }
      },
      {
        name: 'rename error',
        setupError: () => {
          fs.writeFileSync.mockReturnValue(undefined);
          fs.renameSync.mockImplementation(() => {
            throw new Error('Rename failed');
          });
        }
      },
      {
        name: 'directory creation error',
        setupError: () => {
          fs.existsSync.mockReturnValue(false);
          fs.mkdirSync.mockImplementation(() => {
            throw new Error('Cannot create directory');
          });
        }
      }
    ];

    test.each(errorScenarios)(
      'handles $name gracefully',
      ({ setupError }) => {
        path.isAbsolute.mockReturnValue(false);
        process.cwd = jest.fn().mockReturnValue('/current/dir');
        setupError();

        savePlan('plan.md', '# Content');

        expect(console.error).toHaveBeenCalledWith(
          expect.stringContaining('Error saving plan file')
        );
      }
    );

    test('uses atomic write pattern', () => {
      path.isAbsolute.mockReturnValue(false);
      fs.existsSync.mockReturnValue(true);
      fs.writeFileSync.mockReturnValue(undefined);
      fs.renameSync.mockReturnValue(undefined);
      process.cwd = jest.fn().mockReturnValue('/cwd');

      savePlan('plan.md', '# Content');

      const writeCall = fs.writeFileSync.mock.calls[0];
      const renameCall = fs.renameSync.mock.calls[0];

      // Temp file should have .tmp extension
      expect(writeCall[0]).toContain('.tmp');
      
      // Rename should move temp to final
      expect(renameCall[0]).toContain('.tmp');
      expect(renameCall[1]).not.toContain('.tmp');
    });
  });

  describe('Integration: Full file workflow', () => {
    test('validates, formats, and processes multiple files', () => {
      const files = ['app.js', 'utils.js'];
      
      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue({ size: 500 });
      fs.readFileSync
        .mockReturnValueOnce('console.log("app");')
        .mockReturnValueOnce('console.log("app");')
        .mockReturnValueOnce('function util() {}')
        .mockReturnValueOnce('function util() {}');

      // Validate files
      const validFiles = validateCodeFiles(files);
      expect(validFiles).toHaveLength(2);

      // Format each file
      const formatted = validFiles.map(f => formatCodeFile(f));
      expect(formatted).toHaveLength(2);
      expect(formatted[0]).toContain('app.js');
      expect(formatted[1]).toContain('utils.js');
    });

    test('extracts plan from response and saves it', () => {
      const response = '```markdown\n# Implementation Plan\n## Phase 1\n```';
      
      path.isAbsolute.mockReturnValue(false);
      fs.existsSync.mockReturnValue(true);
      fs.writeFileSync.mockReturnValue(undefined);
      fs.renameSync.mockReturnValue(undefined);
      process.cwd = jest.fn().mockReturnValue('/cwd');

      const plan = extractPlanFromResponse(response);
      expect(plan).toBe('# Implementation Plan\n## Phase 1');

      savePlan('output/plan.md', plan);
      
      expect(fs.writeFileSync).toHaveBeenCalledWith(
        expect.any(String),
        plan,
        'utf8'
      );
      expect(fs.renameSync).toHaveBeenCalled();
    });
  });
});
