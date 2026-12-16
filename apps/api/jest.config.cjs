/** Coverage target: 80% on what we wrote (statements, branches, functions, lines). */
module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  // test/ holds the integration suites; src/**/*.spec.ts holds the pure unit tests
  // that need no database (the Arabic folding rules, the VDV engine). One pattern
  // for both branches' specs.
  testRegex: '(test|src)/.*\\.spec\\.ts$',
  // tsx as well as ts: the email templates are JSX compiled by the API's own factory
  // (jsxFactory "h" in tsconfig.json), so a spec that renders a message transforms one.
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.json', diagnostics: true }],
  },
  globalSetup: '<rootDir>/test/global-setup.ts',
  globalTeardown: '<rootDir>/test/global-teardown.ts',
  // A spec file under src is a test, not code under test: the folding spec sits
  // next to the file it covers, so the coverage target leaves it out.
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/**/*.module.ts', '!src/**/*.spec.ts'],
  coverageDirectory: 'coverage',
  coverageReporters: ['text-summary', 'text', 'json-summary', 'lcov'],
  coverageThreshold: { global: { statements: 80, branches: 80, functions: 80, lines: 80 } },
  testTimeout: 30000,
};
