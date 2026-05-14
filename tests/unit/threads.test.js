const fs = require('fs');
const path = require('path');

jest.mock('fs');

describe('Thread Management', () => {
  let usai;
  const mockThreadsDir = '/test/.usai/threads';

  beforeEach(() => {
    jest.clearAllMocks();
    usai = require('../../usai.js');
  });

  describe('loadThread()', () => {
    test('should load existing thread', () => {
      const threadData = [
        { role: 'user', content: 'Hello', timestamp: '2024-01-01T00:00:00Z' },
        { role: 'assistant', content: 'Hi there', timestamp: '2024-01-01T00:00:01Z' }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue(JSON.stringify(threadData));

      const result = usai.loadThread('test-thread');

      expect(result).toEqual(threadData);
      expect(fs.readFileSync).toHaveBeenCalledWith(
        expect.stringContaining('test-thread.json'),
        'utf8'
      );
    });

    test('should return empty array if thread does not exist', () => {
      fs.existsSync.mockReturnValue(false);

      const result = usai.loadThread('nonexistent');

      expect(result).toEqual([]);
    });

    test('should return empty array and warn on corrupt JSON', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue('{ invalid json }');

      const result = usai.loadThread('corrupt');

      expect(result).toEqual([]);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('Could not load thread')
      );
    });

    test('should return empty array and warn if thread is not an array', () => {
      fs.existsSync.mockReturnValue(true);
      fs.readFileSync.mockReturnValue('{"not": "an array"}');

      const result = usai.loadThread('invalid');

      expect(result).toEqual([]);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('corrupted (not an array)')
      );
    });
  });

  describe('saveThread()', () => {
    test('should save thread to file', () => {
      const messages = [
        { role: 'user', content: 'Test', timestamp: '2024-01-01T00:00:00Z' }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.mkdirSync.mockImplementation(() => {});
      fs.writeFileSync.mockImplementation(() => {});

      usai.saveThread('test-thread', messages);

      expect(fs.writeFileSync).toHaveBeenCalledWith(
        expect.stringContaining('test-thread.json'),
        JSON.stringify(messages, null, 2)
      );
    });

    test('should create directory if it does not exist', () => {
      const messages = [{ role: 'user', content: 'Test' }];

      fs.existsSync.mockReturnValue(false);
      fs.mkdirSync.mockImplementation(() => {});
      fs.writeFileSync.mockImplementation(() => {});

      usai.saveThread('test-thread', messages);

      expect(fs.mkdirSync).toHaveBeenCalledWith(
        expect.any(String),
        { recursive: true }
      );
    });

    test('should handle write errors gracefully', () => {
      const messages = [{ role: 'user', content: 'Test' }];

      fs.existsSync.mockReturnValue(true);
      fs.writeFileSync.mockImplementation(() => {
        throw new Error('Write failed');
      });

      usai.saveThread('test-thread', messages);

      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining('Error saving thread')
      );
    });
  });
});
