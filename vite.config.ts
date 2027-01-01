import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
// Every folder in concepts/ with a page of its own is published next to the game, such as /concepts/bases/.
const concepts = existsSync(here('concepts')) ? readdirSync(here('concepts')).filter((name) => existsSync(here(`concepts/${name}/index.html`))) : [];

export default defineConfig({
  // Relative paths, so the same build works at / and at /pr/12/.
  base: './',
  build: {
    // Three.js alone is over the default size warning.
    chunkSizeWarningLimit: 1000,
    rolldownOptions: { input: [here('index.html'), ...concepts.map((name) => here(`concepts/${name}/index.html`))] },
  },
  // The careful random tests take a few seconds each, and longer on a busy machine. The usual limit is 5 seconds.
  // Tests that check the game is fast enough measure that themselves.
  test: { testTimeout: 60_000 },
});
