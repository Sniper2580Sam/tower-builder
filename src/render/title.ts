/** The title screen, which is also the pause screen. Its look is in index.html. */
export function createTitle(menu: HTMLElement) {
  const [name, start] = [menu.querySelector('h1'), menu.querySelector('.start')];
  if (!name || !start) throw new Error('index.html is missing the name or .start on the menu');
  name.textContent = document.title;
  return {
    /** Says something else where the start button is. */
    say(words: string): void {
      start.textContent = words;
    },
  };
}
export type Title = ReturnType<typeof createTitle>;
