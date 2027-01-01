// Takes the pictures in this folder: node concepts/people/pictures.mjs
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: [root, execSync('npm root -g', { encoding: 'utf8' }).trim()] }));
const server = await createServer({ root, server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const only = process.argv.slice(2);
for (const [name, sheet, width, height] of [['1-three-styles', 'styles', 1500, 560], ['2-head-sizes', 'heads', 1600, 560], ['3-friends', 'friends', 1200, 640], ['4-raiders', 'raiders', 1600, 560], ['5-in-the-distance', 'far', 1280, 420], ['6-all-round', 'turn', 1200, 560], ['7-faces', 'faces', 1800, 560]]) {
  if (only.length && !only.includes(sheet)) continue;
  const page = await browser.newPage({ viewport: { width, height } });
  page.on('pageerror', (error) => console.log('error:', error.message));
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/concepts/people/index.html?sheet=${sheet}`);
  await page.waitForSelector('[data-ready]', { timeout: 40_000 });
  await page.screenshot({ path: fileURLToPath(new URL(`${name}.jpg`, import.meta.url)), type: 'jpeg', quality: 88 });
  console.log(name);
}
await browser.close();
await server.close();
