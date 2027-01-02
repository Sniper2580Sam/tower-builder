import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync('index.html', 'utf8');
const [style, body] = [page.slice(page.indexOf('<style>'), page.indexOf('</style>')), page.slice(page.indexOf('<body>'))];

// Two branches that both change the styles can lose some when they're joined, and nothing else would notice.
describe('the page', () => {
  it('has a style for everything shown while playing', () => {
    const shown = [...body.slice(0, body.indexOf('id="menu"')).matchAll(/ id="([\w-]+)"/g)].map(([, id]) => id!);
    expect(shown).toEqual(expect.arrayContaining(['health', 'compass', 'stone', 'blocks']));
    for (const id of shown.filter((one) => one !== 'game')) expect(style, id).toContain(`#${id} {`);
  });
});
