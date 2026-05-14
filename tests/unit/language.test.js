const { detectLanguage, isTextFile, LANG_MAP } = require('../../usai.js');
const fs = require('fs');

jest.mock('fs');

describe('detectLanguage()', () => {
  test('should detect JavaScript files', () => {
    expect(detectLanguage('app.js')).toBe('javascript');
    expect(detectLanguage('module.mjs')).toBe('javascript');
    expect(detectLanguage('config.cjs')).toBe('javascript');
    expect(detectLanguage('Code.gs')).toBe('javascript');
  });

  test('should detect TypeScript files', () => {
    expect(detectLanguage('app.ts')).toBe('typescript');
  });

  test('should detect Python files', () => {
    expect(detectLanguage('script.py')).toBe('python');
  });

  test('should detect HTML/CSS files', () => {
    expect(detectLanguage('index.html')).toBe('html');
    expect(detectLanguage('page.htm')).toBe('html');
    expect(detectLanguage('styles.css')).toBe('css');
  });

  test('should detect shell scripts', () => {
    expect(detectLanguage('deploy.sh')).toBe('bash');
    expect(detectLanguage('script.bash')).toBe('bash');
  });

  test('should detect config files', () => {
    expect(detectLanguage('package.json')).toBe('json');
    expect(detectLanguage('config.xml')).toBe('xml');
    expect(detectLanguage('config.yaml')).toBe('yaml');
    expect(detectLanguage('config.yml')).toBe('yaml');
  });

  test('should detect markdown and text files', () => {
    expect(detectLanguage('README.md')).toBe('markdown');
    expect(detectLanguage('notes.txt')).toBe('text');
  });

  test('should return "text" for unknown extensions', () => {
    expect(detectLanguage('file.unknown')).toBe('text');
    expect(detectLanguage('file.xyz')).toBe('text');
  });

  test('should handle case-insensitive extensions', () => {
    expect(detectLanguage('App.JS')).toBe('javascript');
    expect(detectLanguage('README.MD')).toBe('markdown');
  });

  test('should handle files without extensions', () => {
    expect(detectLanguage('Makefile')).toBe('text');
  });
});

describe('isTextFile()', () => {
  test('should return true for text files', () => {
    const textBuffer = Buffer.from('Hello, world!\nThis is text.');
    fs.readFileSync.mockReturnValue(textBuffer);

    expect(isTextFile('test.txt')).toBe(true);
  });

  test('should return false for binary files (null bytes)', () => {
    const binaryBuffer = Buffer.from([0x48, 0x65, 0x00, 0x6C, 0x6C, 0x6F]);
    fs.readFileSync.mockReturnValue(binaryBuffer);

    expect(isTextFile('test.bin')).toBe(false);
  });

  test('should check only first 1024 bytes', () => {
    const largeBuffer = Buffer.alloc(2000, 0x41); // All 'A' characters
    fs.readFileSync.mockReturnValue(largeBuffer);

    expect(isTextFile('large.txt')).toBe(true);
  });

  test('should return false on read error', () => {
    fs.readFileSync.mockImplementation(() => {
      throw new Error('File not found');
    });

    expect(isTextFile('missing.txt')).toBe(false);
  });

  test('should handle empty files', () => {
    const emptyBuffer = Buffer.alloc(0);
    fs.readFileSync.mockReturnValue(emptyBuffer);

    expect(isTextFile('empty.txt')).toBe(true);
  });

  test('should detect binary at byte 1023', () => {
    const buffer = Buffer.alloc(1024, 0x41);
    buffer[1023] = 0x00; // Null byte at position 1023
    fs.readFileSync.mockReturnValue(buffer);

    expect(isTextFile('test.txt')).toBe(false);
  });
});
