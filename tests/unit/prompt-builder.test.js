const fs = require('fs');
const path = require('path');

jest.mock('fs');

describe('buildUserPrompt()', () => {
  let usai;

  beforeEach(() => {
    jest.clearAllMocks();
    usai = require('../../usai.js');
  });

  test('should build prompt from inline prompt only', () => {
    const config = {
      userPrompt: 'Test prompt'
    };

    const result = usai.buildUserPrompt(config);

    expect(result).toBe('Test prompt');
  });

  test('should include plan file if provided and exists', () => {
    const config = {
      planFile: 'plan.md',
      userPrompt: 'Test prompt'
    };

    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue('# Project Plan\n\nDetails here');

    const result = usai.buildUserPrompt(config);

    expect(result).toContain('# Current Project Plan');
    expect(result).toContain('# Project Plan');
    expect(result).toContain('Test prompt');
  });

  test('should skip plan file if it does not exist', () => {
    const config = {
      planFile: 'missing.md',
      userPrompt: 'Test prompt'
    };

    fs.existsSync.mockReturnValue(false);

    const result = usai.buildUserPrompt(config);

    expect(result).not.toContain('Current Project Plan');
    expect(result).toBe('Test prompt');
  });

  test('should include code files if provided', () => {
    const config = {
      codeFiles: ['app.js', 'utils.js'],
      userPrompt: 'Review this'
    };

    fs.existsSync.mockReturnValue(true);
    fs.statSync.mockReturnValue({ size: 1024 });
    fs.readFileSync.mockReturnValue('console.log("test");');

    const result = usai.buildUserPrompt(config);

    expect(result).toContain('# Code Review Request');
    expect(result).toContain('app.js');
    expect(result).toContain('utils.js');
    expect(result).toContain('Review this');
  });

  test('should include prompt file content', () => {
    const config = {
      promptFile: 'prompt.txt',
      userPrompt: 'Additional context'
    };

    fs.existsSync.mockReturnValue(true);
    fs.readFileSync.mockReturnValue('Prompt from file');

    const result = usai.buildUserPrompt(config);

    expect(result).toContain('Prompt from file');
    expect(result).toContain('Additional context');
  });

  test('should exit if prompt file does not exist', () => {
    const config = {
      promptFile: 'missing.txt'
    };

    fs.existsSync.mockReturnValue(false);

    expect(() => {
      usai.buildUserPrompt(config);
    }).toThrow('process.exit called with code 1');
    
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('Prompt file')
    );
  });

  test('should exit if no prompt provided', () => {
    const config = {};

    expect(() => {
      usai.buildUserPrompt(config);
    }).toThrow('process.exit called with code 1');
    
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('No prompt provided')
    );
  });

  test('should add update-plan instruction if requested', () => {
    const config = {
      userPrompt: 'Test',
      updatePlan: true
    };

    const result = usai.buildUserPrompt(config);

    expect(result).toContain('updated version of the plan file');
  });

  test('should combine all sources in correct order', () => {
    const config = {
      planFile: 'plan.md',
      codeFiles: ['app.js'],
      promptFile: 'prompt.txt',
      userPrompt: 'Final question',
      updatePlan: true
    };

    fs.existsSync.mockReturnValue(true);
    fs.statSync.mockReturnValue({ size: 1024 });
    fs.readFileSync.mockImplementation((filePath) => {
      if (filePath.toString().includes('plan.md')) return '# Plan';
      if (filePath.toString().includes('prompt.txt')) return 'File prompt';
      if (filePath.toString().includes('app.js')) return 'console.log("app");';
      return '';
    });

    const result = usai.buildUserPrompt(config);

    const planIndex = result.indexOf('# Plan');
    const codeIndex = result.indexOf('app.js');
    const filePromptIndex = result.indexOf('File prompt');
    const inlineIndex = result.indexOf('Final question');
    const updateIndex = result.indexOf('updated version');

    expect(planIndex).toBeLessThan(codeIndex);
    expect(codeIndex).toBeLessThan(filePromptIndex);
    expect(filePromptIndex).toBeLessThan(inlineIndex);
    expect(inlineIndex).toBeLessThan(updateIndex);
  });
});
