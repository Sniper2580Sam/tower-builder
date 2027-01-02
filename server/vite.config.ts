import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Packs the server and the game's rules into one file that Node can run by itself. */
export default defineConfig({
  root: here('..'),
  publicDir: false,
  build: { ssr: here('main.mjs'), outDir: here('../dist-server'), emptyOutDir: true, target: 'node22', rolldownOptions: { output: { entryFileNames: 'server.mjs' } } },
});
