import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** Which version of the code this is, or nothing if there's no telling. */
const build = (() => { try { return process.env.GITHUB_SHA ?? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return ''; } })();
/** Says so in a file of its own, for servers that are already running to look at. */
const version: Plugin = { name: 'version', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.txt', source: build }); } };

/** Packs the server and the game's rules into one file that Node can run by itself, and puts it with the built game. */
export default defineConfig({
  root: here('..'),
  publicDir: false,
  plugins: [version],
  define: { BUILD: JSON.stringify(build) },
  build: { ssr: here('main.mjs'), outDir: here('../dist/server'), emptyOutDir: true, target: 'node22', rolldownOptions: { output: { entryFileNames: 'server.mjs' } } },
});
