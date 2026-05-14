const fs = require('fs');
const path = require('path');

// Mock fs before requiring usai
jest.mock('fs');

describe('loadEnv()', () => {
  let usai;
  let originalEnv;

  beforeEach(() => {
    // Save original env
    originalEnv = { ...process.env };
    
    // Clear API_KEY from env
    delete process.env.API_KEY;
    
    // Clear all mocks
    jest.clearAllMocks();
    
    // Require usai (mocks are already set up at module level)
    usai = require('../../usai.js');
  });

  afterEach(() => {
    // Restore original env
    process.env = originalEnv;
  });

  test('should load valid .env file and set environment variables', () => {
    const envContent = `API_KEY=test123
DEFAULT_MODEL=claude_4_5_sonnet
# Comment line
DEFAULT_SYSTEM_PROMPT=You are helpful`;

    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(envContent);

    usai.loadEnv();

    expect(process.env.API_KEY).toBe('test123');
    expect(process.env.DEFAULT_MODEL).toBe('claude_4_5_sonnet');
    expect(process.env.DEFAULT_SYSTEM_PROMPT).toBe('You are helpful');
  });

  test('should handle quoted values (double quotes)', () => {
    const envContent = `API_KEY="test_with_quotes"
DEFAULT_MODEL="claude_4_5_sonnet"`;

    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(envContent);

    usai.loadEnv();

    expect(process.env.API_KEY).toBe('test_with_quotes');
    expect(process.env.DEFAULT_MODEL).toBe('claude_4_5_sonnet');
  });

  test('should handle quoted values (single quotes)', () => {
    const envContent = `API_KEY='test_single'
DEFAULT_MODEL='gemini-2.5-flash'`;

    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(envContent);

    usai.loadEnv();

    expect(process.env.API_KEY).toBe('test_single');
    expect(process.env.DEFAULT_MODEL).toBe('gemini-2.5-flash');
  });

  test('should handle values with equals signs', () => {
    const envContent = `API_KEY=abc=def=ghi`;

    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(envContent);

    usai.loadEnv();

    expect(process.env.API_KEY).toBe('abc=def=ghi');
  });

  test('should skip empty lines and comments', () => {
    const envContent = `
# This is a comment
API_KEY=test123

# Another comment
DEFAULT_MODEL=claude_4_5_sonnet
`;

    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(envContent);

    usai.loadEnv();

    expect(process.env.API_KEY).toBe('test123');
    expect(process.env.DEFAULT_MODEL).toBe('claude_4_5_sonnet');
  });

  test('should exit with error if .env file not found', () => {
    fs.existsSync.mockReturnValue(false);

    expect(() => usai.loadEnv()).toThrow('process.exit called with code');
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('Error: .env file not found')
    );
  });

  test('should exit with error if API_KEY not found in .env', () => {
    const envContent = `DEFAULT_MODEL=claude_4_5_sonnet`;

    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue(envContent);

    expect(() => usai.loadEnv()).toThrow('process.exit called with code');
    expect(console.error).toHaveBeenCalledWith(
      'Error: API_KEY not found in .env file'
    );
  });
});
