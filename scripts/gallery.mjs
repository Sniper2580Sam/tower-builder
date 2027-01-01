// Writes dist/built/index.html: a page of pictures and clips of everything built so far, for a quick look on a phone.
// The pictures come from public/built/<item>/, and the words from TASKS.md.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parse } from './tasks.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = join(root, 'public/built');
const safe = (text) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Turns web addresses into links, leaving out a full stop at the end. */
const linked = (text) => text.replace(/https:\/\/[^\s<]*[^\s<.,;:!?)]/g, (url) => `<a href="${url}">${url}</a>`);
const filesFor = (id) => (existsSync(join(source, id)) ? readdirSync(join(source, id)).sort() : []);

const date = (item) => /\d{4}-\d{2}-\d{2}/.exec(item.status)?.[0] ?? '';

const cards = parse(readFileSync(join(root, 'TASKS.md'), 'utf8'))
  .filter((item) => /^(Ready|Done)/.test(item.status) || filesFor(item.id).length)
  .reverse()
  .sort((a, b) => date(b).localeCompare(date(a)))
  .map((item) => {
    const files = filesFor(item.id);
    const pictures = files.filter((f) => f.endsWith('.jpg')).map(encodeURIComponent);
    // The main clip first, with the first picture as its cover.
    const clips = files.filter((f) => f.endsWith('.mp4')).sort((a, b) => Number(b === 'clip.mp4') - Number(a === 'clip.mp4')).map(encodeURIComponent);
    const clip = clips.map((f, i) => `<video src="${item.id}/${f}"${i === 0 && pictures[0] ? ` poster="${item.id}/${pictures[0]}"` : ''} controls muted loop playsinline preload="metadata"></video>`).join('\n');
    const name = (f) => safe(decodeURIComponent(f).replace(/^\d+-|\.jpg$/g, '').replaceAll('-', ' '));
    return `<section>
<h2>${safe(`${item.id} ${item.title}`)}</h2>
<p class="status">${safe(item.status)}</p>
${clip}
<div class="pictures">${pictures.map((f) => `<a href="${item.id}/${f}"><img src="${item.id}/${f}" alt="${name(f)}" loading="lazy"></a>`).join('')}</div>
${item.tryIt ? `<p><strong>Try it:</strong> ${linked(safe(item.tryIt).replace(/`/g, ''))}</p>` : ''}
</section>`;
  });

mkdirSync(join(root, 'dist/built'), { recursive: true });
writeFileSync(join(root, 'dist/built/index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Built so far - Tower Builder</title>
<style>
:root { color-scheme: light dark; --line: light-dark(#d5dade, #353c42); --quiet: light-dark(#56616a, #a3adb5); }
body { margin: 0 auto; max-width: 760px; padding: 24px 16px 48px; font: 16px/1.5 system-ui, sans-serif; background: light-dark(#fff, #15191c); color: light-dark(#1b2126, #eceff1); }
h1 { margin: 0; font-size: 28px; line-height: 1.2; }
h2 { margin: 0; font-size: 20px; line-height: 1.3; }
p { margin: 8px 0; }
a { color: inherit; }
section { margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--line); }
.status { margin: 2px 0 12px; color: var(--quiet); }
video, img { display: block; width: 100%; height: auto; border-radius: 6px; }
video + video { margin-top: 8px; }
.pictures { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 8px 0 12px; }
</style>
</head>
<body>
<h1>Built so far</h1>
<p>Newest first. <a href="../">Play the game</a> on a PC.</p>
${cards.join('\n') || '<p>Nothing yet.</p>'}
</body>
</html>
`);
