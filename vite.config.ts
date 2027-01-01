import { defineConfig } from 'vite';

// Relative paths, so the same build works at / and at /pr/12/.
export default defineConfig({ base: './' });
