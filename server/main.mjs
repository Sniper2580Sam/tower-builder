import { fileURLToPath } from 'node:url';
import { run } from './start.mjs';

// The built server sits in dist-server, next to the built game in dist.
await run(process.env, fileURLToPath(new URL('../dist', import.meta.url)));
