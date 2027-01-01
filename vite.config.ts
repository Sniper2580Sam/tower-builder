import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the same build works at / and at /pr/12/.
  base: './',
  // Three.js alone is over the default size warning.
  build: { chunkSizeWarningLimit: 1000 },
  // The careful random tests take a few seconds each, and longer on a busy machine. The usual limit is 5 seconds.
  // Tests that check the game is fast enough measure that themselves.
  test: { testTimeout: 60_000 },
});
