// Global test setup for Jest

// Mock console methods to avoid clutter during tests
global.console = {
  ...console,
  error: jest.fn(),
  warn: jest.fn(),
  log: jest.fn()
};

// Mock process.exit to prevent tests from exiting
// Throw error to simulate exit and stop execution flow
process.exit = jest.fn((code) => {
  throw new Error(`process.exit called with code ${code}`);
});

// Reset mocks before each test
beforeEach(() => {
  jest.clearAllMocks();
});
