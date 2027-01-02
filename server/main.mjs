import { fileURLToPath } from 'node:url';
import { run } from './start.mjs';

// The built server sits in the built game's own folder, as server/server.mjs, so the two are always the same version.
// BUILD is filled in by vite.config.ts.
await run(process.env, fileURLToPath(new URL('..', import.meta.url)).replace(/[\\/]$/, ''), BUILD);
