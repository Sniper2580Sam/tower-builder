# Enemy clans, with stronger versions (2.30)

Ideas for the brothers to choose from, at https://sniper2580sam.github.io/tower-builder/concepts/clans/. Only 1 (raider) and 7 (sapper) are in the game. Building waits for their picks: see "Questions for the brothers" in TASKS.md.

| File | What it does |
|---|---|
| `index.html` | The page: what each unit does, its warning, how to beat it and how strong it is, then how raids grow |
| `units.ts` | All 27 units |
| `parts.ts` | The clans' colours, arms that can be posed, and the two big beasts |
| `pictures.mjs` | Takes the pictures again, with no browser: `node concepts/clans/pictures.mjs`. Give it numbers to draw only those, roughly |
| `sheets.py` | Puts the pictures together and draws how raids grow. Needs Pillow |
| `canvas.ts` | Paints the patterns on people's clothes without a browser. The drawing itself is `concepts/doors/render.ts` |

For whoever builds the ones they pick:

- People come from `src/render/people/figures.ts`, in new colours and poses. Nothing in `src/` changed. The hill clan keeps today's raiders' colours.
- Each person's arms and legs are still groups with the usual names, so `bake.ts` should be able to move them. Beasts aren't people: they need their own limbs there.
- The archer has feathers and a taller bow, because 1.21 found that the two archers look the same from far off.
- The fire archer (6) needs blocks that burn (2.11), and can use the same rules as the fire troops under "Modifiers" in DESIGN.md.
- The grappler, harpooner and winch hauler (14, 16, 18) need a rope that can be cut. Build it once.
- The winch hauler can choose what to pull with `src/world/sapping.ts`, as sappers do.

## Strengths, for balancing weapons against

A first guess. Today's raider has 20 health and hits for 2, and a player has 20 health. What someone wears works as in "Weapons" in DESIGN.md. Beasts count as leather or padding, as listed.

| No. | Unit | Strength |
|---|---|---|
| 1 | Raider | 20 health, in leather, padding or mail. Hits for 2. |
| 2 | Shield-bearer | 25 health, in mail. Hits for 2. From the front, the shield stops arrows and swords, but not ballista bolts. |
| 3 | Clan chief | 50 health, in mail. Hits for 6. |
| 4 | Archer | 15 health, in padding. Hits for 2. |
| 5 | Crossbow and wall | 20 health, in padding. Hits for 4. The wall stops arrows from the front. |
| 6 | Fire archer | 25 health, in leather. Hits for 2, plus the burning. |
| 7 | Sapper | 20 health, in leather, padding or mail. Carries three lots of TNT. |
| 8 | Ram crew | 25 health each, in leather, and they count as two. One charge does what a raider's axe does in 20 seconds. |
| 9 | Barrel roller | 40 health, in padding. The barrel stops arrows from the front. |
| 10 | Diver | 15 health, in cloth. Hits for 2 with each cut. |
| 11 | Netter | 25 health, in padding. Hits for 3. |
| 12 | Anchor breaker | 55 health, in leather. Hits for 6. |
| 13 | Spear thrower | 18 health, in leather. Hits for 3. |
| 14 | Harpooner | 30 health, in padding. Hits for 3. |
| 15 | Deck bow | 35 health, in mail. Hits for 8. |
| 16 | Grappler | 20 health, in leather. Hits for 2 if it has to fight. |
| 17 | Ladder carrier | 25 health, in padding. Hits for 2. |
| 18 | Winch hauler | 50 health, in mail. Hits for 4. |
| 19 | Beast rider | 25 health for both together, as leather. Hits for 3. |
| 20 | Leaper | 35 health for both together, as leather. Hits for 4. |
| 21 | Antler lord | 45 health for the beast, as leather, then 25 for the rider, in mail. Hits for 5. |
| 22 | Slinger | 12 health, in padding. Hits for 2. |
| 23 | Bird keeper | 25 health, in leather. The bird has 6, and hits for 3. |
| 24 | Hive thrower | 40 health, in cloth. The insects do 1 a second. |
| 25 | Anvilhead | 60 health, as padding. Hits for 6. Its forehead stops arrows. One charge does what a raider's axe does in 20 seconds. |
| 26 | Tower beast | 90 health, as padding. The two it carries count as part of the wave. |
| 27 | The old one | 160 health, as padding. Hits for 8. Never more than one in a raid. |

How raids grow, as regulars + veterans + champions in each wave:

| Level | Wave 1 | Wave 2 | Wave 3 | In all |
|---|---|---|---|---|
| Today | 4 | 5 | 6 | 15 |
| 1 | 4 | 5+1 | 6+1 | 17 |
| 2 | 4+1 | 4+2 | 6+2 | 19 |
| 3 | 4+1 | 4+3 | 5+3+1 | 21 |
| 4 | 4+2 | 4+3+1 | 5+4+1 | 24 |
| 5 | 4+2 | 4+4+1 | 5+5+2 | 27 |
