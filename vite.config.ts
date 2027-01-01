import { defineConfig } from 'vite';

// Relative paths, so the same build works at / and at /pr/12/.
// Three.js alone is over the default size warning.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 1000 } });
