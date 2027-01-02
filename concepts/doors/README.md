# Doors, gatehouses and windows (1.53)

Ideas for the brothers to choose from, at https://sniper2580sam.github.io/tower-builder/concepts/doors/. Nothing here is in the game. The ones they pick go in with 3.13.

| File | What it does |
|---|---|
| `index.html` | The page: every picture, with a line on what each one is |
| `scenes.ts` | Every concept, set up to have its picture taken |
| `pieces.ts` | The parts: curved cuts through a wall block (`cut`), arch stones (`band`), door leaves, grilles, chains and glass |
| `render.ts` | Draws a scene with no browser or graphics card, with the light and colours of `concepts/bases` |
| `pictures.mjs` | Takes the pictures again: `node concepts/doors/pictures.mjs`, with numbers for only some, or `--quick` for rough ones. `label.py` adds the words, and needs Pillow |

For whoever builds the ones they pick:

- Walls, towers and timber come from the kit in `src/world/kit/`. Only the doors, gates, glass and curves are new.
- Checked with `falling` in `src/world/kit/stands.ts`: none of these openings brings down the wall over it. A 5-wide window in plain stone does, so 4 is the widest without iron. The gateways are 5 wide and use the kit's own iron lintel.
- In 16, a cut block keeps its material and gets a curved shape, so saving, breaking and weight work as they do for any other shape. In 17, the window has to look at its neighbours and remember what it last copied.
- They should sit well with the softer buildings in 1.52, which rounds worn edges and arches. That work left small tears round some windows in its first try, so the edges of these cuts need to stay exactly where they are.
