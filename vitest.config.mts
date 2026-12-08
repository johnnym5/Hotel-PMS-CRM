import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    include: ['tests/unit/**/*.test.ts', 'tests/rules/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
