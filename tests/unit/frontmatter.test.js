const { parsePromptFrontmatter } = require('../../usai.js');

describe('parsePromptFrontmatter()', () => {
  test('should parse valid HTML comment frontmatter', () => {
    const content = `<!--
name: Test Architect
description: A test system prompt
keywords: test, testing, jest
extensions: .test.js, .spec.js
priority: 75
-->

# System Prompt Content`;

    const result = parsePromptFrontmatter(content);

    expect(result).toEqual({
      name: 'Test Architect',
      description: 'A test system prompt',
      keywords: ['test', 'testing', 'jest'],
      extensions: ['.test.js', '.spec.js'],
      priority: 75
    });
  });

  test('should return null if no frontmatter found', () => {
    const content = `# System Prompt

This has no frontmatter.`;

    const result = parsePromptFrontmatter(content);

    expect(result).toBeNull();
  });

  test('should handle missing priority (default to 50)', () => {
    const content = `<!--
name: Test Prompt
priority: invalid
-->`;

    const result = parsePromptFrontmatter(content);

    expect(result.priority).toBe(50);
  });

  test('should handle empty keywords/extensions arrays', () => {
    const content = `<!--
name: Test Prompt
keywords:
extensions:
-->`;

    const result = parsePromptFrontmatter(content);

    expect(result.keywords).toEqual(['']);
    expect(result.extensions).toEqual(['']);
  });

  test('should skip empty lines in frontmatter', () => {
    const content = `<!--
name: Test Prompt

description: Has empty lines

priority: 60
-->`;

    const result = parsePromptFrontmatter(content);

    expect(result.name).toBe('Test Prompt');
    expect(result.description).toBe('Has empty lines');
    expect(result.priority).toBe(60);
  });

  test('should handle lines without colons', () => {
    const content = `<!--
name: Test Prompt
This line has no colon
priority: 50
-->`;

    const result = parsePromptFrontmatter(content);

    expect(result.name).toBe('Test Prompt');
    expect(result.priority).toBe(50);
    expect(result['This line has no colon']).toBeUndefined();
  });

  test('should handle values with colons', () => {
    const content = `<!--
name: Test: Advanced
url: https://example.com:8080
-->`;

    const result = parsePromptFrontmatter(content);

    expect(result.name).toBe('Test: Advanced');
    expect(result.url).toBe('https://example.com:8080');
  });

  test('should trim whitespace from keys and values', () => {
    const content = `<!--
  name  :   Test Prompt   
  priority  :  80  
-->`;

    const result = parsePromptFrontmatter(content);

    expect(result.name).toBe('Test Prompt');
    expect(result.priority).toBe(80);
  });
});
