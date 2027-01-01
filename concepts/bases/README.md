# Base designs

Detailed buildings, and whole enemy bases made from them. Look round them at https://sniper2580sam.github.io/tower-builder/concepts/bases/. Nothing here is in the game yet: item 3.6 in TASKS.md brings it in.

| File | What it does |
|---|---|
| `grow.ts` | `grow(seed, tier, region)` makes a whole base. `outline(seed, tier)` gives just the line of its walls, and `mostlyIn` picks the biome for a base on a border |
| `examples.ts` | Four bases and a village, laid out by hand |
| `landmarks.ts` | The ten small landmarks. `landmark(kind, seed, region)` makes one |
| `catalogue.ts` | Every building and prop on its own |
| `stands.ts` | Checks a build against the collapse rule (`falling`), adds iron straps where something reaches too far (`steady`), and finds anything that touches nothing (`floating`) |
| `kit/` | The parts: materials for each biome, block shapes, walls, roofs, towers, buildings, furniture and the land |
| `main.ts` | The page. Its address holds everything on show, so a link to one base can be shared |

Everything is made from single blocks on the game's own grid. Only `kit/draw.ts`, `kit/pictures.ts`, `kit/stage.ts` and `main.ts` touch the graphics, so a server can run the rest.
