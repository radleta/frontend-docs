import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    testTimeout: 30000, // 30 second timeout for individual tests
    hookTimeout: 30000, // 30 second timeout for hooks
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: false,
        maxThreads: 4,
        minThreads: 1,
      },
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'dist/', 'tests/fixtures/'],
      thresholds: {
        global: {
          branches: 80,
          functions: 80,
          lines: 80,
          statements: 80,
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, './src'),
      '@cli': resolve(__dirname, './src/cli'),
      '@commands': resolve(__dirname, './src/commands'),
      '@discovery': resolve(__dirname, './src/discovery'),
      '@metadata': resolve(__dirname, './src/metadata'),
      '@generation': resolve(__dirname, './src/generation'),
      '@validation': resolve(__dirname, './src/validation'),
      '@utils': resolve(__dirname, './src/utils'),
      '@templates': resolve(__dirname, './src/templates'),
      '@tests': resolve(__dirname, './tests'),
    },
  },
});