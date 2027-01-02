import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { claimsOf, isGameFile } from '../scripts/claim-guard.mjs';
import { parse, problems, questionsFor, setStatus, waitingOn } from '../scripts/tasks.mjs';

const file = readFileSync(new URL('../TASKS.md', import.meta.url), 'utf8');
const sample = (a, b) =>
  `# T\n\n### 1.1 First\n\n- Status: ${a}\n- Area: Core\n- Needs: nothing\n\n### 1.2 Second\n\n- Status: ${b}\n- Area: World\n- Needs: 1.1\n`;

describe('TASKS.md', () => {
  it('has no problems', () => {
    expect(problems(parse(file))).toEqual([]);
    expect(parse(file).length).toBeGreaterThan(0);
  });
  it('has pictures for everything that is ready to play', () => {
    for (const item of parse(file).filter((i) => i.status.startsWith('Ready') && !i.tryIt.startsWith('Nothing to see yet'))) {
      const folder = new URL(`../public/built/${item.id}/`, import.meta.url);
      const files = existsSync(folder) ? readdirSync(folder) : [];
      expect(files.some((f) => f.endsWith('.jpg')), `${item.id} has no pictures in public/built/${item.id}`).toBe(true);
      const size = files.reduce((total, f) => total + statSync(new URL(f, folder)).size, 0);
      expect(size, `public/built/${item.id} is over 5 MB`).toBeLessThan(5_000_000);
    }
  });
});

describe('task rules', () => {
  it('reads items and what they wait for', () => {
    const items = parse(sample('To do', 'To do'));
    expect(items.map((i) => i.id)).toEqual(['1.1', '1.2']);
    expect(waitingOn(items[1], items)).toEqual(['1.1']);
  });
  it('rejects work started before its needs are done', () => {
    expect(problems(parse(sample('To do', 'In progress, Ben, 2027-01-01')))).toHaveLength(1);
    expect(problems(parse(sample('Done, 2027-01-01', 'In progress, Ben, 2027-01-01')))).toEqual([]);
  });
  it('lets work build on items that are ready to play, which must say what to try', () => {
    const ready = sample('Ready to play, 2027-01-01', 'In progress, Ben, 2027-01-01');
    expect(problems(parse(ready))).toHaveLength(1);
    expect(problems(parse(ready.replace('- Needs: nothing', '- Needs: nothing\n- Try: Jump on the box')))).toEqual([]);
  });
  it('knows who holds a claim, and which files need one', () => {
    const text = sample('In progress, Ben, 2027-01-01', 'To do');
    expect(claimsOf(text, 'Ben').map((i) => i.id)).toEqual(['1.1']);
    expect(claimsOf(text, 'Samuel')).toEqual([]);
    expect(['src/main.ts', 'index.html', 'TASKS.md', 'scripts/tasks.mjs'].map(isGameFile)).toEqual([true, true, false, false]);
  });
  it('rejects a status it does not know', () => {
    expect(problems(parse(sample('Nearly', 'To do')))).toHaveLength(1);
  });
  it('finds the questions for each brother', () => {
    const text = `# T\n\n## Questions for the brothers\n\nAsk.\n\n- **Samuel:** One?\n- **Ben:** Two?\n- **Samuel:** Three?\n\n## Step\n\n- **Samuel:** Not this\n`;
    expect(questionsFor(text, 'Samuel')).toEqual(['Samuel: One?', 'Samuel: Three?']);
    expect(questionsFor(text)).toHaveLength(3);
    expect(questionsFor('# T\n')).toEqual([]);
  });
  it('changes only the chosen status', () => {
    expect(setStatus(sample('To do', 'To do'), '1.1', 'Done, 2027-01-01')).toBe(sample('Done, 2027-01-01', 'To do'));
  });
});
