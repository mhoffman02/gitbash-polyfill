const fs = require('fs');
const path = require('path');

jest.mock('fs');
jest.mock('path');

describe('Context Snapshots', () => {
  let captureContext, loadContext, listContext;
  
  beforeEach(() => {
    jest.clearAllMocks();
    delete process.env.ENABLE_CONTEXT_SNAPSHOTS;
    
    path.join.mockImplementation((...args) => args.join('/'));
    process.cwd = jest.fn().mockReturnValue('/mock/cwd');
    process.argv = ['node', 'usai.js', 'test', 'command'];
    
    const usai = require('../../usai.js');
    captureContext = usai.captureContext;
    loadContext = usai.loadContext;
    listContext = usai.listContext;
  });

  describe('captureContext()', () => {
    // Data-driven test matrix for feature enablement
    const featureEnablementScenarios = [
      {
        name: 'disabled by default',
        envValue: undefined,
        expectedResult: null
      },
      {
        name: 'disabled when set to false',
        envValue: 'false',
        expectedResult: null
      },
      {
        name: 'enabled when set to true',
        envValue: 'true',
        shouldCapture: true
      }
    ];

    test.each(featureEnablementScenarios)(
      'feature $name',
      ({ envValue, expectedResult, shouldCapture }) => {
        if (envValue !== undefined) {
          process.env.ENABLE_CONTEXT_SNAPSHOTS = envValue;
        }
        
        if (shouldCapture) {
          fs.existsSync.mockReturnValue(false);
          fs.readdirSync.mockReturnValue(['file1.js', 'file2.md']);
          fs.mkdirSync.mockReturnValue(undefined);
          fs.writeFileSync.mockReturnValue(undefined);
        }

        const result = captureContext();

        if (expectedResult === null) {
          expect(result).toBeNull();
          expect(fs.writeFileSync).not.toHaveBeenCalled();
        } else {
          expect(result).not.toBeNull();
        }
      }
    );

    // Data-driven test matrix for file filtering
    const fileFilteringScenarios = [
      {
        name: 'filters hidden files',
        allFiles: ['.git', '.env', 'app.js', '.gitignore', 'readme.md'],
        expectedFiles: ['app.js', 'readme.md']
      },
      {
        name: 'limits to 20 files',
        allFiles: Array.from({ length: 30 }, (_, i) => `file${i}.js`),
        expectedCount: 20
      },
      {
        name: 'handles empty directory',
        allFiles: [],
        expectedFiles: []
      },
      {
        name: 'handles all hidden files',
        allFiles: ['.git', '.env', '.gitignore'],
        expectedFiles: []
      },
      {
        name: 'preserves file order',
        allFiles: ['zebra.js', 'apple.js', 'middle.js'],
        expectedFiles: ['zebra.js', 'apple.js', 'middle.js']
      }
    ];

    test.each(fileFilteringScenarios)(
      '$name',
      ({ allFiles, expectedFiles, expectedCount }) => {
        process.env.ENABLE_CONTEXT_SNAPSHOTS = 'true';
        fs.existsSync.mockReturnValue(false);
        fs.readdirSync.mockReturnValue(allFiles);
        fs.mkdirSync.mockReturnValue(undefined);
        fs.writeFileSync.mockReturnValue(undefined);

        const result = captureContext();

        expect(result).not.toBeNull();
        if (expectedFiles) {
          expect(result.files).toEqual(expectedFiles);
        }
        if (expectedCount) {
          expect(result.files.length).toBe(expectedCount);
        }
      }
    );

    test('captures complete context structure', () => {
      process.env.ENABLE_CONTEXT_SNAPSHOTS = 'true';
      fs.existsSync.mockReturnValue(false);
      fs.readdirSync.mockReturnValue(['app.js', 'readme.md']);
      fs.mkdirSync.mockReturnValue(undefined);
      fs.writeFileSync.mockReturnValue(undefined);

      const result = captureContext();

      expect(result).toMatchObject({
        timestamp: expect.any(String),
        cwd: '/mock/cwd',
        files: ['app.js', 'readme.md'],
        lastCommand: 'test command'
      });
      expect(new Date(result.timestamp)).toBeInstanceOf(Date);
    });

    test('creates context directory if missing', () => {
      process.env.ENABLE_CONTEXT_SNAPSHOTS = 'true';
      fs.existsSync.mockReturnValue(false);
      fs.readdirSync.mockReturnValue(['app.js']);
      fs.mkdirSync.mockReturnValue(undefined);
      fs.writeFileSync.mockReturnValue(undefined);

      captureContext();

      expect(fs.mkdirSync).toHaveBeenCalledWith(
        expect.stringContaining('.usai'),
        { recursive: true }
      );
    });

    test('writes context to file', () => {
      process.env.ENABLE_CONTEXT_SNAPSHOTS = 'true';
      fs.existsSync.mockReturnValue(true);
      fs.readdirSync.mockReturnValue(['app.js']);
      fs.writeFileSync.mockReturnValue(undefined);

      captureContext();

      expect(fs.writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining('context.json'),
        expect.stringContaining('"cwd"')
      );
    });

    // Data-driven test matrix for error handling
    const errorHandlingScenarios = [
      {
        name: 'directory read error',
        setupMock: () => {
          fs.existsSync.mockReturnValue(true);
          fs.readdirSync.mockImplementation(() => {
            throw new Error('Permission denied');
          });
        },
        expectNull: false, // Continues with empty files array
        expectWarning: true
      },
      {
        name: 'directory creation error',
        setupMock: () => {
          fs.existsSync.mockReturnValue(false);
          fs.readdirSync.mockReturnValue(['app.js']);
          fs.mkdirSync.mockImplementation(() => {
            throw new Error('Cannot create directory');
          });
        },
        expectNull: true,
        expectWarning: true
      },
      {
        name: 'file write error',
        setupMock: () => {
          fs.existsSync.mockReturnValue(true);
          fs.readdirSync.mockReturnValue(['app.js']);
          fs.writeFileSync.mockImplementation(() => {
            throw new Error('Write failed');
          });
        },
        expectNull: true,
        expectWarning: true
      }
    ];

    test.each(errorHandlingScenarios)(
      'handles $name gracefully',
      ({ setupMock, expectNull, expectWarning }) => {
        process.env.ENABLE_CONTEXT_SNAPSHOTS = 'true';
        setupMock();

        const result = captureContext();

        if (expectNull) {
          expect(result).toBeNull();
        } else {
          expect(result).not.toBeNull();
        }
        if (expectWarning) {
          expect(console.warn).toHaveBeenCalled();
        }
      }
    );
  });

  describe('loadContext()', () => {
    // Data-driven test matrix for loading scenarios
    const loadingScenarios = [
      {
        name: 'missing context file',
        fileExists: false,
        expectedResult: null
      },
      {
        name: 'valid context file',
        fileExists: true,
        fileContent: JSON.stringify({
          timestamp: '2026-05-13T12:00:00.000Z',
          cwd: '/test/dir',
          files: ['app.js'],
          lastCommand: 'test'
        }),
        expectedResult: {
          timestamp: '2026-05-13T12:00:00.000Z',
          cwd: '/test/dir',
          files: ['app.js'],
          lastCommand: 'test'
        }
      },
      {
        name: 'corrupt JSON file',
        fileExists: true,
        fileContent: '{ invalid json',
        expectedResult: null
      },
      {
        name: 'empty file',
        fileExists: true,
        fileContent: '',
        expectedResult: null
      }
    ];

    test.each(loadingScenarios)(
      'handles $name',
      ({ fileExists, fileContent, expectedResult }) => {
        fs.existsSync.mockReturnValue(fileExists);
        if (fileExists && fileContent !== undefined) {
          fs.readFileSync.mockReturnValue(fileContent);
        }

        const result = loadContext();

        expect(result).toEqual(expectedResult);
      }
    );

    test('handles file read errors', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockImplementation(() => {
        throw new Error('Read error');
      });

      const result = loadContext();

      expect(result).toBeNull();
    });
  });

  describe('listContext()', () => {
    // Data-driven test matrix for display scenarios
    const displayScenarios = [
      {
        name: 'no context available',
        contextData: null,
        expectedOutput: ['No context snapshot found']
      },
      {
        name: 'context with files',
        contextData: {
          timestamp: '2026-05-13T12:00:00.000Z',
          cwd: '/test/dir',
          files: ['app.js', 'readme.md'],
          lastCommand: 'test command'
        },
        expectedOutput: [
          'Timestamp: 2026-05-13T12:00:00.000Z',
          'Working Directory: /test/dir',
          'Files: 2 visible files',
          'Last Command: test command',
          'app.js',
          'readme.md'
        ]
      },
      {
        name: 'context without files',
        contextData: {
          timestamp: '2026-05-13T12:00:00.000Z',
          cwd: '/test/dir',
          files: [],
          lastCommand: ''
        },
        expectedOutput: [
          'Timestamp: 2026-05-13T12:00:00.000Z',
          'Working Directory: /test/dir',
          'Files: 0 visible files',
          'Last Command: (none)'
        ]
      }
    ];

    test.each(displayScenarios)(
      'displays $name',
      ({ contextData, expectedOutput }) => {
        fs.existsSync.mockReturnValue(contextData !== null);
        if (contextData) {
          fs.readFileSync.mockReturnValue(JSON.stringify(contextData));
        }

        expect(() => listContext()).toThrow('process.exit called with code 0');

        expectedOutput.forEach(output => {
          expect(console.log).toHaveBeenCalledWith(
            expect.stringContaining(output)
          );
        });
      }
    );

    test('displays header separator', () => {
      fs.existsSync.mockReturnValue(false);

      expect(() => listContext()).toThrow('process.exit called with code 0');

      expect(console.log).toHaveBeenCalledWith('Context Snapshot:');
      expect(console.log).toHaveBeenCalledWith(
        expect.stringMatching(/^─+$/)
      );
    });
  });
});
