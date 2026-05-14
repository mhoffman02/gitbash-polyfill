const nock = require('nock');
const fs = require('fs');

jest.mock('fs');

describe('API Mocking with nock', () => {
  let usai;
  const API_HOST = 'https://api.prod.gsai.mcaas.fcs.gsa.gov';

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.API_KEY = 'test_api_key';
    usai = require('../../usai.js');
    
    // Mock file system for context capture
    fs.existsSync.mockReturnValue(false);
    fs.readdirSync.mockReturnValue([]);
    fs.mkdirSync.mockImplementation(() => {});
    fs.writeFileSync.mockImplementation(() => {});
  });

  afterEach(() => {
    nock.cleanAll();
  });

  describe('listModels()', () => {
    test('should fetch and display available models', (done) => {
      const mockResponse = {
        models: ['claude_4_5_sonnet', 'gemini-2.5-flash', 'gemini-2.5-pro']
      };

      nock(API_HOST)
        .get('/api/v1/models')
        .reply(200, mockResponse);

      // Mock process.exit to capture the call
      const originalExit = process.exit;
      process.exit = jest.fn(() => {
        process.exit = originalExit;
        done();
      });

      usai.listModels();

      // Verify console output
      setTimeout(() => {
        expect(console.log).toHaveBeenCalled();
      }, 100);
    });

    test('should handle API errors gracefully', (done) => {
      nock(API_HOST)
        .get('/api/v1/models')
        .replyWithError('Network error');

      const originalExit = process.exit;
      process.exit = jest.fn(() => {
        expect(console.error).toHaveBeenCalledWith(
          expect.stringContaining('Error')
        );
        process.exit = originalExit;
        done();
      });

      usai.listModels();
    });
  });

  describe('makeRequest()', () => {
    test('should make successful API request', (done) => {
      const mockResponse = {
        choices: [{
          message: {
            content: 'Test response from AI'
          }
        }],
        usage: {
          total_tokens: 150
        }
      };

      nock(API_HOST)
        .post('/api/v1/chat/completions')
        .reply(200, mockResponse);

      const config = {
        model: 'claude_4_5_sonnet',
        systemPrompt: 'You are helpful',
        userPrompt: 'Test question',
        codeFiles: [],
        disableContext: true
      };

      // Mock buildUserPrompt
      jest.spyOn(usai, 'buildUserPrompt').mockReturnValue('Test question');

      usai.makeRequest(config);

      setTimeout(() => {
        expect(console.log).toHaveBeenCalledWith(
          expect.stringContaining('Test response from AI')
        );
        done();
      }, 200);
    });

    test('should handle 401 unauthorized error', (done) => {
      nock(API_HOST)
        .post('/api/v1/chat/completions')
        .reply(401, { error: 'Unauthorized' });

      const config = {
        model: 'claude_4_5_sonnet',
        systemPrompt: 'You are helpful',
        userPrompt: 'Test',
        codeFiles: [],
        disableContext: true
      };

      jest.spyOn(usai, 'buildUserPrompt').mockReturnValue('Test');

      // Temporarily replace process.exit to not throw
      const originalExit = process.exit;
      process.exit = jest.fn();

      usai.makeRequest(config);

      setTimeout(() => {
        expect(process.exit).toHaveBeenCalledWith(1);
        expect(console.error).toHaveBeenCalledWith(
          expect.stringContaining('HTTP Status 401')
        );
        // Restore throwing behavior
        process.exit = originalExit;
        done();
      }, 500);
    });

    test('should save response to file if outputFile specified', (done) => {
      const mockResponse = {
        choices: [{
          message: {
            content: 'Saved response'
          }
        }],
        usage: {
          total_tokens: 100
        }
      };

      nock(API_HOST)
        .post('/api/v1/chat/completions')
        .reply(200, mockResponse);

      const config = {
        model: 'claude_4_5_sonnet',
        systemPrompt: 'You are helpful',
        userPrompt: 'Test',
        outputFile: 'output.txt',
        codeFiles: [],
        disableContext: true
      };

      jest.spyOn(usai, 'buildUserPrompt').mockReturnValue('Test');

      usai.makeRequest(config);

      setTimeout(() => {
        expect(fs.writeFileSync).toHaveBeenCalledWith(
          'output.txt',
          'Saved response'
        );
        done();
      }, 500);
    }, 10000);

    test('should exit with error for invalid model', () => {
      const config = {
        model: 'invalid_model',
        systemPrompt: 'Test',
        userPrompt: 'Test',
        codeFiles: [],
        disableContext: true
      };

      expect(() => usai.makeRequest(config)).toThrow('process.exit called with code');
      expect(console.error).toHaveBeenCalledWith(
        expect.stringContaining('Invalid model')
      );
    });
  });
});
