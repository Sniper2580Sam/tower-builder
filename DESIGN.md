# Fortress Game: Design Document

Its name for now is Keepfall. Choose the real one before sharing the game widely. (Ben and Samuel, 1 and 2 January 2027) Version 2, 1 January 2027. For personal use.

This file is the master copy. Change the design here, by pull request.

**How to read this:** unmarked rules are agreed. Items marked *(proposed)* are Claude's suggestions that nobody has specifically confirmed. Section 12 lists what was decided in version 2. All numbers are starting points to tune through play.

## 1. The game in brief

A first-person, block-based fortress game set in an ongoing, procedurally generated world. Players settle wherever they like, build a base, defend it, and push outward by exploring and raiding AI clans.

It draws on the building, gear and enchanting of original Minecraft, the base-against-base conflict of Minecraft Legends, and the destructible landscapes of Battlefield.

**What sets it apart:** structures obey gravity. Break the supports and whatever sits above comes down. Collapse is a weapon for both sides: you use it on enemy forts, and raiders use it on yours. *(last sentence proposed)*

### Core loop

1. Explore and gather materials.
2. Build and strengthen the base.
3. Raid outposts and fortresses for better loot.
4. Defend against raids, or trigger harder ones for better rewards.
5. Repair, improve, unlock new transport and push further out.

### Fixed principles

- PC only, with keyboard and mouse, played in the browser.
- First-person, online, one to eight players, all on the same team in this version.
- Worlds are private. Players join with an invite code.
- Ongoing world with no rounds and no end goal. The aim is progressive world domination and base building.
- Medieval weapons only. No modern guns or combat vehicles.
- No raids while players are offline.
- A clearly block-based landscape with natural, smoother textures, not pixel art. All original artwork. See "Art direction" below.
- The team shares all unlocks: recipes, transport and base levels. Someone who plays less can join in straight away with gear from shared storage.
- No undead or horror. Enemies are rival clans and bandits. *(proposed)*

### Art direction

From Ben's visual design, 1 January 2027. A first pass: adjust it after playing. His full document and a concept picture of each biome are in [docs/art](docs/art/README.md). The Heartlands picture is the main one to aim for.

- **The look:** blocky, diggable land next to more detailed medieval buildings. Rich, earthy colours and warm light. Not photorealistic, and not pixel art.
- **Land:** blocks stay easy to see, with exposed layers of earth and rock. Grass and small stones never hide the grid. Its edges and corners are rounded and worn, as a change of look only: the land is still steps, and everything stands, digs and falls by the grid. Whatever's built on it meets it squarely, and far-off land stays square. Inside corners fill in less at head height and not at all under ceilings, so nobody sees into the rock from a tunnel. Cracks lie on the rounded land. (Samuel's choice, 2 January 2027, and Ben agreed the same day. Ben wanted it a little softer than the first pictures: the last one in 1.46. Built in 1.51, in `src/render/soften.ts`.)
- **Buildings:** softer too, to match the land: sloped roofs, rounded towers and arches, and worn edges on stone and timber. It's the softest version in 1.50, and only a change of look: the grid, the blocks and the collapse rules stay the same. Whole blocks, slabs, stairs and half blocks are rounded. Stairs and slabs to walk on only lose their sharp edges, so they still look like steps, but wooden stairs side by side slope like a roof. Ceilings low enough to reach with a jump don't fill in at the corners, so nobody sees through them. Windows, fences, doors and furniture stay crisp, and so does whatever touches them, the ground or a tree. Snow follows the slope of the roof under it. Falling blocks are still square. Buildings are rounded however far off they are, because their shape shows against the sky. (Ben's choice, and Samuel agreed to try it on 2 January 2027. Built in 1.52, in `src/render/worn.ts`.)
- **Textures:** natural colours with moderate detail. Nothing busy or noisy, and each material is recognisable at a glance.
- **Trees:** simple, chunky, irregular crowns on branching trunks, different in each biome.
- **Mood:** warm storybook, closest to the Heartlands picture: golden sunlight, soft shadows and rich, earthy colours. (Ben's decision, 1 January 2027)
- **Light:** clear daylight with soft distant haze. Shadows never hide where a block will go.
- **Clouds:** chunky, white and blocky, to match the land, as in the Heartlands picture. This replaces "non-cubic" clouds in Ben's document. (Ben's decision, 1 January 2027)
- **Wind:** slow gusts roll across the land. Grass and flowers lean with them, and leaves shift a little. It's only for show: blocks are broken and placed where they really are. There's no wind in a closed room, and "Reduce effects" stops it. Its strength is `wind` in `src/data/tuning.json`, and storms turn it up. *(proposed)*
- **People:** simple, solid, chunky shapes with detailed medieval clothes, helmets and shields. Not box people, and not realistic proportions: stout bodies with slightly oversized, rounded heads, for a laugh, and each kind of person a different height and build. See `concepts/people/`. (Ben's decision, 1 January 2027. Samuel hasn't seen the designs yet.)
- **Buildings:** stonework, timber frames, pitched roofs, arches and battlements. They arrive with the prefabs, after the collapse playtest (1.7) passes.
- **One grid:** prefabs are made of the same blocks players use. Players can add to them, take them apart block by block and repair them, and they obey the same gravity. A player's own wall looks as good as a prefab's.
- **Damage:** cracks, loose blocks, dust and rubble show what broke and why. Rubble never looks like it's holding up something it isn't.

### Light

Samuel's request, 1 January 2027. The details are *(proposed)* unless marked.

- The world has day and night. Nights are short, with moonlight bright enough to build by. (Samuel's decision)
- A day lasts 15 minutes and a night 5. The game begins in the morning, and time stops while it's paused. Sunrise and sunset turn the sky and the light warm, and the light always changes slowly, never at once. (Ben, 2 January 2027: keep these lengths for now. Samuel hasn't seen it yet.)
- The moon stays high all night, so there's always a light side and a dark side to everything. Closed rooms are as dark at night as in the day, and lamps show up further. *(proposed)*
- Daylight spreads indoors through windows, doors and holes, and rooms without them are dark. Breaking a wall lets the light in.
- Lamps, torches, forges and fires light what's around them with a warm glow.
- Daylight falls straight down at full strength, and fades by one of fifteen steps for each block it goes sideways or into shade. Lamps start almost as bright and fade the same way. Leaves and water dim it. *(numbers proposed)*
- Nowhere is ever completely black. *(proposed)*
- Players can place glass and lamps. Glass holds up like stone but breaks easily, and shatters as soon as it falls. *(proposed)*
- After a block is broken, it takes about a third of a second before another can go in the same space, or before a lamp can go anywhere. That stops a room being flicked between light and dark fast enough to break the rule under "No strobing". A click during that time isn't lost. *(proposed)*
- Sunbeams through windows and dust, a soft glow around bright things, shadows that reach further, and water that reflects the sky.
- Low, medium and high settings. No ray tracing: it's too heavy for a browser.
- It never hides where a block will go, and follows "No strobing" in section 5: flames waver slowly and gently.

### Storms

Ben's request, 1 January 2027, in two stages. Samuel agreed on 2 January 2027 that the first can be built. The details are *(proposed)*.

**Stage 1: how storms look and sound.** They change nothing about the rules.

- Short and occasional: about three minutes, and a place gets one about every 20 minutes of play. The sky darkens for 40 seconds first, as a warning, and clears again slowly. How often and how long are `stormEvery`, `stormMinutes` and `stormChance` in `src/data/tuning.json`.
- Storms are places on the map, about 800 blocks across, so it can be raining here and fine further on.
- Rain, snow and dust don't come indoors, under trees or into water. Grass and leaves blow harder, the sea gets rougher, and there's less to see through the haze.
- Each biome has its own: rain and mist in the Heartlands and Ancient Forest, sea storms and rough water on the Southern Coast, blizzards in the Frostlands and Highlands, dust storms in the Badlands.
- When and where they come is worked out from the world's seed and its clock, so everyone in a world sees the same storm.
- Lightning is a distant bolt with a soft glow that swells and fades once, never a flash of the whole screen, with thunder a moment later. It's left out when effects are reduced, which also thins the rain, snow and dust. Rain, snow and dust follow "No strobing" in section 5.

**Stage 2: how storms change a fight.** This comes with full raids.

- Everyone sees less far, so attackers on both sides can get closer before they're spotted.
- Rain puts out fires, so wood is safer in the wet.
- Strong wind makes arrows less accurate.
- Thunder hides noise, such as digging or an axe on a gate.

**Storms never damage buildings or make anything fall.** Losing a tower to bad luck would feel unfair: things fall because someone broke them.

### How it should feel

Samuel's request, 1 January 2027, after reading a list of classic game design tricks. He chose the ideas. The details are *(proposed)*.

- **Show, don't tell.** Players learn from what the world does, not from pop-up text. They start beside a half-ruined tower with one post holding up its floor. Knocking out the post brings the floor down, so they see the rule before they need it. Being under it hurts a lot, but doesn't kill anyone at full health. *(last sentence proposed)* (Ben and Samuel, 1 January 2027)
- **A nudge when someone's stuck.** Some players will still miss it. If they stay near something important without touching it, the world gives a quiet hint: at the ruined tower, the post creaks and drops a little dust. It starts after 15 seconds nearby, comes back every 14, and stops after six. *(numbers proposed)* Never text, arrows or flashing. Hints are for teaching only: weak spots in enemy bases stay for players to find. They can be turned off in Settings. (Ben and Samuel, 2 January 2027)
- **A map that fills in.** Players have a map from the start, but it only shows where they've been, so finding places still matters. (Ben and Samuel, 2 January 2027)
- **Forgiving jumps.** A jump still counts for a tenth of a second after stepping off a ledge, or if it's pressed just before landing. A sprinting player can just clear a gap five blocks wide this way, so a moat meant to stop players needs to be six. A jump is 1.35 blocks high, so that it clears a full block without clipping it. (Ben, 2 January 2027)
- **Your own keys.** Players can change the key for every action in the settings, and the game remembers them on that computer. (Ben's request, 1 January 2027)
- **See how hurt they are.** A small bar over the head of anyone who's been hit shows how much health they have left, and fades after a few seconds. Walls hide it, so it never gives away who's behind one. A switch in the settings turns it off. (Ben's request, 2 January 2027)
- **A compass.** A strip along the top of the screen slides as the player turns, with north, east, south and west. The sun rises in the east. A small heart on it shows the way back to the Heartstone and how many blocks away it is *(proposed)*. A switch in the settings turns it off. (Ben's request, 2 January 2027)
- **Your own view.** Sliders in the settings change how fast the mouse turns, from a tenth of the usual speed to three times, how wide the view is, from 60 to 95 degrees top to bottom, and how far the land is drawn, from 96 blocks to 320. It starts at 192. Haze always hides where the land runs out, and rolls back as more of it gets ready. The game remembers them on that computer. (Ben's request, 2 January 2027)
- **Tougher blocks take more hits.** Bare hands are slow, so the tools are worth making: one hit for soft ground and leaves, about 2 seconds for wood and logs, 4 for stone and 8 for fortified stone *(the numbers are proposed)*. Iron can't be broken by hand at all. Thin shapes take less. Each hit makes a sound, throws off chips and grows the cracks, and holding the button keeps hitting. Clicking faster doesn't help. A block left alone for a few seconds heals. Tools will speed this up later. (Ben's request, 2 January 2027, and Samuel agreed the same day.)
- **Sprint and crouch.** Hold Shift to sprint and C to crouch. Crouching is slow and low, and stops you walking off an edge. Ctrl is never used in play, because Ctrl and W together close the browser tab. (Ben's request, 1 January 2027)
- **Heavy hits.** When a hit lands, your own swing pauses for a moment, with a thud and a small kick of the view. The rest of the game never pauses, because others are playing in it too. The setting that reduces effects turns this down.
- **Every material has its own sound**, when it's hit, placed or broken: glass chimes, iron rings on, stone clacks, wood knocks, and earth thuds. Sand, snow, leaves and cloth only rustle or crunch. Placing is lower and shorter than hitting, and thin shapes are lighter. (Ben's request, 2 January 2027)
- **The sword** swishes through the air and lands with a low thump. Mail and plate clink on top. (Ben's request, 2 January 2027)
- **Fair warnings.** Everything dangerous gives a sign first: raiders pull back and grunt for about half a second before they swing. Use movement and sound, never a flash: see "No strobing" in section 5.
- **Clues in the world.** Roads, lamps, banners and tall towers lead the eye to what matters. The Heartstone cracks and dims as it's damaged. The hotbar and a small health display stay on screen.
- **Fairer luck.** See "Loot" in section 6.

## 2. World

- Procedurally generated, with terrain that can be dug, reshaped and destroyed.
- 5120 by 5120 blocks, decided 1 January 2027 (it was 2560 by 2560). Sprinting from the middle to an edge takes about six minutes on flat ground. Land is created around players as they move, and only the changes they make are saved. *(second sentence proposed)*
- The map is 10 by 10 biome regions, each about 500 blocks across, and the same biome is kept from clumping too much. The world grew mostly by adding regions instead of stretching them. Beaches, sea cliffs and islands stay the same size. *(proposed)*
- Made up of biomes, like a Minecraft world. Each has its own landscape, style and kind of tree.
- Natural terrain nobody has touched never caves in, however far it hangs out. Where someone has dug or blown something up, rock that's left reaching more than 12 blocks from what holds it up falls, so wide tunnels and mines need props. (Ben's decision, 2 January 2027. Samuel left it to him.) This isn't in the game yet: until 2.31, a piece only falls once nothing joins it to the ground.
- The ground around enemy forts can't be dug, so nobody can tunnel in.
- Blasts don't crater that ground either, and raiders never dig. Players can still shape the ground at their own base. *(proposed)*
- Loot and materials improve with distance from the start, and so does the danger.
- The world pauses when nobody is online. *(proposed)*

### Biomes

Six biomes, from Ben's art direction. Names, colours and details are a first pass to adjust after playing. *(proposed)*

Each biome's tree gives a different colour of wood, so players can style their base by where they gather. Wood colour is only for looks: every kind is equally strong. *(last sentence proposed)*

| Biome | Landscape | Trees and plants | Wood colour | Main colours |
|---|---|---|---|---|
| Heartlands, where players start | Rolling meadows, stepped hills, rocky outcrops, rivers and lakes | Oak woods, tall grass, wildflowers, reeds | Honey brown | Meadow #64843E, forest #334F35, limestone #B8B1A0, water #79AFBC |
| Highlands | Steep mountains, granite faces, ravines, passes, snowy peaks above green slopes | Pine forest, moss, sparse grass up high | Dark brown | Alpine grass #83934E, pine #3E6045, granite #747D87, slate #424951, water #4B9FAE |
| Southern Coast | Pale limestone cliffs, beaches, headlands, coves, dry terraced hills | Olive and cypress, scrub, dry grass | Pale gold | Limestone #D5C39A, olive #788252, cypress #344C3B, sea #269BA8 |
| Frostlands | Snow-covered terraces, dark basalt, frozen lakes, windswept ridges | Snow-laden spruce, sparse winter grass | Cool grey brown | Snow #E7EDF2, ice #84B6D3, basalt #424B55, spruce #365447 |
| Badlands | Layered red and ochre canyons, flat-topped mesas, a few rivers and green oases | Sparse scrub, dry grass, a few hardy desert trees | Rust red | Rust #AF5938, sandstone #C78350, ochre #D2A15C, scrub #77744A, oasis #4A9999 |
| Ancient Forest | Mossy slopes, deep soil, streams, rocky ledges, clearings big enough to build in | Huge branching hardwoods, ferns, roots, mushrooms | Deep chocolate | Emerald #2E633D, jade #4B814C, moss #71854F, bark #634530, old stone #858A72 |

- Biomes change gradually from one to the next: oak woods thin into pine, grass into scrub or snow.
- A biome isn't a difficulty level. Danger and loot still depend on distance from the start.
- Every biome has enough ordinary wood and stone for a starter base.
- Hills and cliffs come in big, readable shapes, not random single blocks. Raiders need a walkable way through, even in the mountains.
- Water is still at first: it doesn't flow. *(proposed)*
- Players can swim. Water breaks a fall, holding jump swims up, and pushing against a low bank climbs out. Swimming is slower than walking. *(proposed)*
- The world is surrounded by sea, with islands off the south. *(proposed)*
- Cutting right through a trunk brings down everything above the cut, unless it still touches the ground beside it. Its leaves come down with it, even where they touch the next tree's. *(proposed)*

### Wild land and enemy bases

From Ben, 1 January 2027. The numbers are starting points. *(numbers proposed)*

- Most of the map is open, wild country to explore, gather in and build on. Enemy bases are landmarks in it, not a continuous city. The castles in the concept pictures show what one base looks like, not how crowded the map is.
- Bases and the walls, roads and cleared ground around them take up no more than about 5% of the land.
- Base locations are random but come from the world's seed, as in Minecraft. Every new world has them in different places. Within one world they stay put, so players can remember, map and return to them.
- To place them, split the map into squares of 512 blocks. About half the squares get one base, at a random spot inside. That makes roughly 50 bases. The next one is typically a little over a minute's sprint away, with some bigger empty stretches.
- No two bases are closer than 200 blocks, and none is within 300 blocks of where players start.
- A base needs suitable ground: not in water, not on a cliff, and with a walkable way in. If a square has nowhere suitable, it stays wild.
- Outposts are common and can be anywhere. Fortresses are rare and far from the start.
- A base is worked out from the seed when players get near, like the land, so nothing has to be made in advance.

### What enemy bases look like

Samuel's requests, 1 January 2027. The designs are in `concepts/bases`, and can be looked round at https://sniper2580sam.github.io/tower-builder/concepts/bases/.

- **Every base is different.** The world's seed decides its setting, the shape of its walls, its main building, what else is inside and where everything stands. The same seed always gives the same base. (Samuel's decision)
- **The blocks match the biome:** its stone, wood, plaster and roofs. A base that crosses a border uses the biome that covers most of the ground inside its walls. (Samuel's decision) A tie goes to the biome at its middle. *(proposed)*
- Each clan has its own banner colour and favourite roof, and some parts of a base are older and rougher than the rest. *(proposed)*
- The setting changes too: on a knoll, hill, ridge or crag, in a clearing, behind a ditch, above a river with a bridge, or inside a moat. *(proposed)*
- Every building stands up under the collapse rule. Long beams and wide floors are strapped with iron. *(proposed)*
- Every front door can be walked to from the road, so troops and raiders can get around. *(proposed)*
- Rooms are furnished for what they're used for. See "Furniture" in section 4.

| Tier *(proposed)* | Made of | Defences | Buildings |
|---|---|---|---|
| Frontier | Logs, hide, thatch | A ring of sharpened logs, spikes, a log gate, watchtowers | A chief's tent or hall, tents, sometimes a hut or stable |
| Stronghold | Rough stone, timber frames | Stone walls, often with timber galleries, square or round towers, a gatehouse | A tower house, timber hall or tall tower, barracks, forge, stable, houses |
| Citadel | Cut stone | Thicker walls with battlements, towers, often a moat or river, usually two levels | A keep, a great hall, barracks, forge, stable, houses |
| Dominion | The finest stone and carving | The largest walls and towers, a grand gatehouse, two levels | A great keep, a great hall and a small town |

### Clans in enemy bases

Samuel's idea, 2 January 2027: the clans in section 8 could hold enemy bases too, so attacking is as varied as defending. Ben agreed the same day. How it works is *(proposed)*:

- **One clan to a base.** Its banner shows whose it is from a distance, so players know what they're walking into.
- **Who's inside:** that clan's own raiders, with more of the stronger ones in bigger bases.
- **Where it is:** hill clan bases on hills and crags, sea clan bases by rivers and the coast, and forest clan bases in woods. The blocks still match the biome, as above.
- **How it's defended:** the hill clan has walls, archers and TNT stores that players can set off. The sea clan has moats, and nets and deck bows on its walls. The forest clan has ditches, spikes and pens of beasts that can get loose.
- **The other way round:** defenders guard instead of besieging, so rams, ladders and winches stay in their yards, and the tower beast is a lookout.

### Small landmarks

Ben's request, 1 January 2027. The details are *(proposed)*.

- Small places scattered through the wild land, so players can find their way and have a reason to wander: campsites, graveyards, little churches, trading posts, and the others below.
- Like enemy bases, their places are random but come from the world's seed, and they stay put.
- To place them, split the map into squares of 256 blocks. About three in four get one, which makes roughly 300. They keep clear of enemy bases, villages and the start.
- Haze hides anything more than about 190 blocks away at the usual setting, and a player can turn that down to 96, so each kind needs something tall or easy to recognise: a spire, a flag, a big dead tree or a thin line of smoke.
- Some hold a little loot, better further from the start. It's a small reward for exploring, never as good as raiding.
- They're quiet places. Trading itself comes with villages.
- They use the same blocks and the same prefab kit as enemy bases, obey the collapse rule, and can be taken apart.

Ideas to choose from. Ben asked for more than his first four, which are in bold. *(the rest proposed)*

| Where | Landmarks |
|---|---|
| Anywhere | **Campsite**, **graveyard**, **little church**, **trading post**, ruined watchtower, ring of standing stones, wayside shrine, overturned cart, old battlefield with torn banners |
| Heartlands | Windmill, abandoned farm with a scarecrow, broken stone bridge, one giant old oak |
| Highlands | Mountain shelter, closed mine with a cart and rails, signal beacon on a ridge, rope bridge over a ravine |
| Southern Coast | Lighthouse, shipwreck, fishing huts on stilts, ruined columns on a headland |
| Frostlands | Hunting lodge, ice-fishing hut, snowed-in caravan, hot spring with rising steam |
| Badlands | Natural stone arch, bones of a giant beast, dried-up well, cliff houses |
| Ancient Forest | Treehouse, hollow giant tree, overgrown temple, hermit's hut with a mushroom garden |

### Wildlife and farming

Ben's request, 2 January 2027, for later, and Samuel agreed the same day. The details are *(proposed)*.

- **Animals:** made-up creatures of our own, apart from horses, different in each biome, so the game doesn't look copied. Most are calm and run from danger. A few defend themselves.
- **Movement:** grass and leaves sway in the wind (1.38), with birds and insects around them.
- **Farming:** more than wheat: other crops, and animals to keep. Farms are for building materials and for meals, which stay a bonus. Nobody has to farm to survive: see "Food" in section 5.

### Water, saplings and giant trees

Ben's requests, 2 January 2027, and Samuel agreed to all three the same day. The details are in their items in TASKS.md.

- **Water that flows** (1.43), by the same rules as Minecraft.
- **Saplings** that grow into new trees (3.18).
- **Giant trees** and a thicker Ancient Forest (1.44).

### Under the sea

Ben's request, 2 January 2027, and Samuel agreed the same day. The sea is empty now, and swimming has no purpose. The details are *(proposed)*.

- **Life:** seaweed, kelp, coral and shells on the sea bed, and fish to catch for food.
- **The bed so far (1.36):** patches of sand, mud and stone with boulders, in lakes, rivers and the sea. The Southern Coast and the Badlands are warm, with coral reefs in three colours, sea grass and shells. The Heartlands, Highlands and Ancient Forest have kelp forests, sea grass and red weed. The Frostlands are bare and rocky, with a little red weed and short kelp under the ice. Nothing sticks out of the water.
- **Clear water:** light loses one step for each block of water instead of two, so most beds can be seen by day, and only the deep sea is dark.
- **Air:** a full breath lasts 15 seconds. A row of ten bubbles above the health bar pops one by one, then the player loses a tenth of their health every second. Air comes back in about two seconds at the surface. Upgrades and enchantments give more air over time.
- **Danger:** sharks that hunt and jellyfish that sting. They follow "Fair warnings", so players can see or hear them coming.
- **Ruins:** sunken ancient bases to explore and search, with loot hidden throughout.
- **Underwater bases:** enemy bases to raid where TNT doesn't work, so players need another way in. They would be an exception to "not in water" under "Wild land and enemy bases".

To settle before building the last one: if TNT never works under water, building a base under water would protect it from sappers too. How raids get through that needs an answer first.

### Villages

Ben and Samuel, 1 January 2027. Built once raids work: see step 4 in section 9. Neutral places to head for, in between the wild land and the enemy bases.

- Players can **trade** there, take on **jobs**, and **hire people**.
- Trade swaps spare loot for materials and gear from other biomes.
- Jobs point players at enemy bases: clearing a bandit camp nearby, for example.
- Guards and a mason can be hired to work at the players' base.
- Players can attack a village, and everything in it can be broken. The village then shuts its gates, stops trading for a while and repairs itself. It never turns hostile for good, so a stray blast isn't a disaster.
- Each biome's villages use its own materials, and the same prefab kit as enemy bases. *(proposed)*
- There are fewer villages than enemy bases, each at least 300 blocks from a fortress. One is always within about 600 blocks of the start. *(proposed)*

### Worlds and saving

Samuel's answers, 1 January 2027, except where marked.

- A **seed** only decides what the land looks like. It isn't secret, and two groups can use the same one.
- Each saved world has its own long random **ID**, separate from its seed. *(proposed)*
- Players join with an **invite code**, and the owner approves each new person once. There's no shared password. After that, their browser keeps a private key of its own, so one person can be removed without affecting anyone else. *(last sentence proposed)*
- New players can do everything straight away. Automatic **backups**, including one before each raid, let the owner roll back. *(how often is proposed)*
- A save is the seed plus everything that has changed: blocks, and later players, storage and bases. *(proposed)*
- Reloading the page changes nothing: a save also keeps the player's health, air and any wait to get back up, a fall that hasn't landed, how much of the Heartstone is left, and a raid that's going on. *(proposed)*
- Online, the server holds the real world and runs the rules. Browsers send what their player does and show the result. *(proposed)*
  - What you build or break shows straight away on your own screen. If someone else got there first, the server's answer wins and yours is undone. *(proposed)*
  - The server decides what falls and what a blast destroys, and everyone is told the same, so it never depends on whose computer is faster. *(proposed)*
  - The world stands still while nobody is in it, and carries on while you're looking at the menu. *(proposed)*
  - The server runs on a PC of Samuel's that's always on, so there's nothing to pay for (Samuel, 2 January 2027).
- Worlds aren't saved in GitHub: the game would need a key that anyone could take from the page. GitHub holds the server's code and sets it up. *(proposed)*
- Before then, a solo world is saved in the player's own browser, and can be downloaded as a file and opened on another computer. *(proposed)*
- A player can have several worlds and switch between them. Each gets a made-up name from its seed, such as Falconstead. A new world can be given a seed, which can be words, or left to chance. *(proposed)*
- Nothing is ever lost by accident: a new world never replaces an old one, and an opened file is always added as its own world. Only one tab at a time can save a world. *(proposed)*
- Previews of a pull request keep their own worlds, so a new kind of block that's still being tested never ends up in a real one. Addresses with `?seed=`, `?start=` or `?time=` open a world just to look round, and save nothing. *(proposed)*
- When an update changes the land, worlds saved before it still open, with a note that parts of a base might be buried or floating. *(proposed)*

### Transport

Faster options unlock as players progress, making distant areas practical to reach. Vehicles are for transport only, never combat.

Suggested order *(proposed)*: horse, cart, boat, rail, glider, then gates linking captured outposts.

## 3. Structures and gravity

- Every built block needs support. If lower blocks break, unsupported blocks above fall and can damage what they land on.
- Each material reaches a set number of blocks sideways from its nearest support. Beyond that, it falls.
- Each step sideways uses up part of that reach: a quarter for wood, half for stone, an eighth for iron. Going straight up is free. So an iron beam can carry a stone floor, and stepping upwards gains no extra reach. *(proposed)*
- Nothing hangs from the block above it. *(proposed)*
- A piece of terrain that has come loose stays up if something built is holding it. *(proposed)*
- The load on a support never matters. Weight only affects falling damage and carrying. *(second sentence proposed)*
- Cracks and creaking warn players before a collapse. Propping it up in time stops it. *(proposed)*
- Falling blocks shatter when they land. What they hit takes damage for their weight times how far they fell, and it adds up. Natural ground isn't damaged. *(proposed)*

### Materials *(proposed)*

| Material | Span | Strength | Trade-off |
|---|---|---|---|
| Wood | 4 blocks | Light, cheap, quick to build | Burns |
| Stone | 2 blocks | Strong walls and foundations | Heavy, short spans |
| Fortified stone | 2 blocks | The strongest walls, apart from iron | Needs iron and a forge |
| Iron | 8 blocks | Braces long spans, limits collapse spread | Scarcer |
| Diamond | Not for building | Top-tier gear and upgrades | Found far from home |

Wood, leaves, hay and thatch burn. Stone, iron, glass and tiles don't, and stop a fire spreading. (Ben's request, 2 January 2027, and Samuel agreed the same day. Coming in 2.11.)

Fortified stone is between stone and iron. It's a stronger wall, not a longer one: it reaches 2 blocks sideways, like stone, but takes twice the punishment *(proposed)*. It will be made at the forge from stone and a little iron, so plain stone and iron both still matter. (Ben's request, 2 January 2027, and Samuel agreed the same day. Until there's a forge, players can place it freely, like everything else.)

Diamond and the best enchanting materials only come from distant forts and ruins. Basic enchanting materials can also come from raids.

### Tools

Ben and Samuel agreed to the table on 2 January 2027. Ben also agreed to the first two points below it, which Samuel hasn't seen yet.

| To gather | Players need |
|---|---|
| Soft ground, wood and leaves | Bare hands |
| Stone | A wooden pickaxe |
| Iron | A stone pickaxe |
| Fortified stone | An iron pickaxe (Ben and Samuel, 2 January 2027) |
| Diamond, in distant forts and ruins | An iron pickaxe |

- Shovels and axes only make soft ground and wood quicker.
- Without the right pickaxe, a block still breaks, but very slowly, and gives nothing. Otherwise someone who falls into a stone pit would be stuck. (Ben and Samuel, 2 January 2027)
- A hoe turns grass and dirt into soil for crops. One kind is enough, and it comes with farming, in 3.14. *(proposed)*

## 4. Base building

### Choosing a location

- Players build where they choose. There are no forced base sites.
- Each new world starts with a Heartstone in the player's pack. Placing it founds the base. *(proposed)*
- It must be placed on open ground with clear sky above, solid all the way down. It can't go underground, on a pillar or anywhere cut off by water. Players can then build a keep around it.
- The ground right around it can't be dug, so it can't be left on a pillar. Moats are fine further out. Raiders can bridge them, so a moat slows a raid without stopping it. (Ben and Samuel, 1 January 2027)
- "Cut off" is checked when it's placed: someone 32 blocks away must be able to walk there over the land, stepping up one block or dropping three at a time, and wading but not swimming. Only the land counts, because raiders break through walls. *(details proposed)*
- The ground it keeps is 7 by 7 blocks, all the way down, marked by small crystals at the edge. TNT can't dig it either. Hills and walls above that ground can still be dug and built on. *(details proposed)*
- H takes it out of the pack, and a see-through copy shows where it would go. If it can't go there, the copy turns grey and says why in a few words. The copy is blue where it can go, because red looks like a mistake. (Ben asked for green or blue, 2 January 2027.) Trying to dig the ground it keeps says why not, too. *(proposed)*
- It needs level ground: the 3 by 3 blocks under and around it. (Ben's request, 2 January 2027, and Samuel agreed the same day.) Most land is gently stepped, so pointing at a step moves the see-through copy to the nearest level place they can see, up to four blocks away. If there's none, it says so. It only ever goes where the copy is. *(everything after the first sentence proposed)*
- Nothing can bring the Heartstone down. If anything ever does, it goes back in the player's pack, so it's never lost. *(proposed)*
- Players who go down come back beside it, at its own height if there's room. *(proposed)*
- It can't be placed right beside an enemy base. *(proposed)*
- It can be packed up and moved for a material cost, but not during a raid. Old buildings stay behind. Until there are materials to pay with, holding H while looking at it packs it up for free. *(proposed)*

### The Heartstone

The key building that must be defended from raids. *(name and details proposed)*

- A tall red crystal, three blocks high, floating over a ring of stones. It glows, so it can be seen from far away and lights the room around it. Players who go down come back beside it. *(proposed)*
- Powers the forge, automation and recall home.
- Covers a build radius that grows with upgrades. Turrets, workshops and blueprint repair only work inside it.
- If destroyed, the team loses some stored loot and those functions until it's repaired. The whole base is never lost.
- After a loss, no random raids come until it's repaired, for up to 60 minutes.

### Building tools *(proposed)*

- Drag out walls, floors and stairs instead of placing every block.
- Save sections as blueprints and reuse them.
- Support view shows how close each block is to its span limit, in green, amber or red.

### Prefab buildings

Prefabs snap into place, can be upgraded and obey gravity. Players can build their own walls and structures around them.

| Type | Buildings |
|---|---|
| Production | Lumber mill, mine, quarry, farm |
| Crafting | Forge, workshop, enchanting hall, storehouse |
| Strategic | Embassy, War Beacon, barracks, stables |

Lumber mills need trees nearby and mines need ore. *(proposed)*

A few basic ready-made buildings come first, free to place until materials arrive: walls, a tower and a small house (2.26). (Ben's request, and Samuel agreed on 2 January 2027 that Ben's Claude builds it.)

- **The first five:** a length of wall with a walkway, a corner with steps, a gate, a tower and a house. Each is built in the biome's own stone and timber.
- **Placing:** B swaps the hotbar to the buildings. A see-through copy shows where one will go, up to 40 blocks away. R turns it, and right click puts it down. The copy turns red, with the reason in words, if it can't go there. *(details proposed)*
- **Uneven ground:** low spots are filled with up to five blocks of foundations, and up to three blocks of ground are dug away. Walls, corners, gates and towers can go further, nine up and five down, so that a ring can close on bumpy land *(proposed)*. Anything steeper is refused. So are trees, water, people, things already built, and the ground round the Heartstone.
- **Walls join up:** point near the end of a wall, and the next piece turns and moves over by itself to carry it on at the same height. Words say when it will. *(turning proposed)*
- **Then it's ordinary blocks.** Nothing remembers that it was a building, so it can be changed, damaged and knocked down like anything else.
- The gate stands open until doors work (3.13). The five gatehouses in `concepts/doors/` (6 to 10) will be ready-made buildings as well. (Samuel and Ben, 2 January 2027. Ben especially likes the early wooden one, 6.)
- **Walls that fit the gap:** when a wall or either side of a corner is longer than the space left for it, it gets shorter to fit. It never gets longer. Ben asked for this after playing, 2 January 2027, because walls and corners were hard to close into a full square, and for buildings that are easier to put in the right place. The rest is *(proposed)*:
  - A wall can be 1 to 12 long, and each side of a corner 4 to 12. A corner needs one side of at least 11 to have room for its steps. Gates and towers stay 12, and say so if a gap is too short.
  - Anything but a house goes at the same height as the nearest wall within 40 blocks, if the ground allows. If it can't, words say how much higher or lower it is, because the two could never meet.
  - From the end of a wall, it looks up to 40 blocks ahead for the next wall round. A wall leaves enough room for the corner, a corner comes out in line with the next wall, and words say which one goes next. They also say if a corner would miss.
  - A wall gets shorter to stop before a tree, water or steep ground as well. Grass and flowers never get in the way of what someone is pointing at.
  - If two walls were put down too close together for a corner, it takes the place of their ends, but never of part of a tower. R makes a wall shorter still, because there's only one way round that fits there.
  - A building only turns with the player once they've clearly turned, and the next one is offered as soon as they look away or walk on.

### Block shapes

Samuel agreed to add blocks for more detail, 1 January 2027. The list is *(proposed)*.

- Stone and wood also come as stairs, slabs, half-depth walls, low walls, fences, posts and beams. Glass comes as thin panes, and iron as bars. Each costs its share of a full block, and weighs and breaks by the same share.
- R goes to the next shape for the chosen block, and holding it while turning the wheel goes either way. A faint copy shows which way round it will be. Stairs and half walls face the player, beams run away from the wall they start on, and slabs go high or low depending on where you point. Two slabs make a full block.
- Players walk up slabs and stairs without jumping.
- Blocks hold each other up only where they really touch. There's a gap above a low slab, so a full block left on top of one falls. Posts stretch up and down to meet what's there, beams stretch along their length, and fences, low walls, panes and bars reach out to what's beside them.
- Slabs, stairs and half walls keep light out. Thinner shapes let it past.
- New materials: iron, plaster, roof coverings (tiles, slate, shingles, thatch and bark) and cloth.
- Thatch and hay blocks come from wheat that players grow, and roof tiles from clay dug out of rivers. (Ben's request, 2 January 2027. Samuel hasn't seen it yet. Coming in 3.14.)
- Fittings: doors, windows, ladders, lamps, torches, banners and flags. They hold on to what they're fixed to and carry nothing. Furniture, rugs and hanging cloth count as fittings too. They hang on to whatever they touch, reach as far as iron, and come down when it goes.
- **Doors:** plank, iron-bound, round-topped, great double doors and barred: 1 to 5 in `concepts/doors/`. (Samuel and Ben, 2 January 2027)
- **Windows:** round-topped, pointed and round (11 to 13), and square, tall and wide (19 to 21), in `concepts/doors/`. No bay window or arrow slit. (Samuel and Ben, 2 January 2027)
- **Putting a window in:** build the wall, point at it and place the window. It cuts its shape out of the blocks already there, and each one stays the block it was, so changing one beside it does nothing to the window. This is 16 in `concepts/doors/`. (Samuel and Ben, 2 January 2027) Curved doors and gates do the same. *(proposed)*
- Players can make and use every block that bases are made of.

### Furniture

Samuel's decision, 1 January 2027: enemy bases and villages are furnished, players can craft the same furniture, and the key pieces do something. The details are *(proposed)*.

- **Bed:** sets where you respawn while exploring. Defending the base still respawns you at the Heartstone, and attacking at the raid camp.
- **Chest:** stores things. Inside the base it's part of the shared storage.
- **Table and hearth:** meals made there give a longer bonus.
- **Weapon rack:** holds real weapons and armour, which anyone on the team can take.
- Everything else is decoration: chairs, benches, shelves, rugs, candles, desks, barrels and a throne.

### Automation

Later in the game, workshops automatically craft lower-tier items such as arrows, planks and basic bolts from stored materials. High-tier gear stays handmade. *(last point proposed)*

### Maintenance and repair *(proposed)*

- No decay over time. Only damage needs repair.
- A repair hammer rebuilds damaged sections from the saved blueprint, using stored materials.
- Damage stays until it's repaired, so a wall that has been through a few blasts is weaker than it was. (Ben's request, 2 January 2027)
- The same hammer mends one cracked block at a time, and quickly takes down any block that players placed. It does nothing to the land or to enemy buildings. (Ben's request, and Samuel agreed on 2 January 2027.) It's free for now, in the last place on the hotbar and on the T key. Left click takes down what players placed in one blow, whatever it's made of. Right click mends a quarter of the damage a blow, so four blows make any block as good as new. Land that players have moved is still land. *(numbers proposed, in `tuning.json`)*
- Damage from blasts stays on built blocks and adds up, and tougher blocks take more of it (2.20). Samuel agreed on 2 January 2027, and that Ben's Claude builds it.

## 5. Gear and combat

- **Combat:** as simple as Minecraft for now: swing, shoot and shield. Keep it separate in the code so blocking, dodging and stamina can be added later.
- **Friendly fire:** explosives, siege weapons and falling blocks hurt everyone and everything. Swords and arrows pass through teammates.
- **Health:** slowly returns out of combat.
- **Falling:** a fall of five blocks or more hurts, and the further, the worse. Landing in water never does. (Ben's decision, 1 January 2027. Samuel agreed on 2 January 2027.)
- **For now** *(proposed)*: 20 health. It starts coming back six seconds after the last hit. A sword takes 7, a fully drawn arrow 10 and TNT right beside you up to about 14. Falling blocks hurt for their weight times how far they fell, the same as when they hit a wall, so a stone block from five blocks up takes about 10. Falling five blocks yourself takes 2, and about 14 takes everything. The numbers are in `src/data/tuning.json`.
- **For now** *(proposed)*: three straw dummies near the start to practise on. Raiders have 20 health and hit for 2, so it takes ten hits to go down. How many it takes to beat one depends on what it wears: see "Weapons". Ben found them too strong at first. (2 January 2027)
- **Food:** a bonus, never a chore. Meals add extra health for a while, and nobody starves.
- **Weapons:** six kinds, each with its own speed, attack and job: see "Weapons" below.
- **Armour:** material tiers (see "Gear tiers" below), and it decides which weapons work best against whoever wears it.
- **Enchanting:** applies to weapons and armour.
- **Wear:** gear wears with use, but its maximum durability never drops.
- **Repair:** done at a forge with the matching material. Enchantments are kept. Worn gear weakens gradually instead of suddenly breaking. *(proposed)*

### Weapons

Samuel's decision, 2 January 2027: these six, added one at a time, and types of damage that suit different enemies. Ben agreed the same day, as long as the war hammer cracks stone much more slowly than a pickaxe, so that pickaxes are still worth making. The details are *(proposed)*.

| Weapon | Speed | Attack | Damage | Best for |
|---|---|---|---|---|
| Sword | Fast | Cuts from side to side, and can catch two at once | Cutting | Groups |
| Battle axe | Slower | Heavy chops | Cutting | Shields and wood |
| Spear | Medium | A long thrust | Piercing | Fighting from walls and through gaps |
| War hammer | Slowest | An overhead smash that knocks back | Blunt | Armour and stone |
| Bow | Hold to draw | An arcing shot | Piercing | Long range |
| Crossbow | Slow to reload | A flat, hard shot | Piercing | One tough target |

| Damage | Strong against | Weak against |
|---|---|---|
| Cutting | Cloth and leather | Mail and plate |
| Piercing | Mail | Plate |
| Blunt | Mail and plate | Padding |

- **You can tell by looking.** What someone wears decides it, and Ben's people already wear cloth, padding, leather and mail. No labels or numbers on screen.
- **A nudge, not a wall:** about half as much again for the right type, and a quarter less for the wrong one. Any weapon still works on anyone.
- **Quick for players, slow for enemies.** A player's attack starts the moment they click. Enemies pull back first, so players can react.
- **Swings flow.** Clicking again carries on from where the last swing ended, instead of starting over. With the sword that's four cuts that always take turns: right to left, a backhand, a steep chop down to the left, and a flatter backhand. The whole arm swings, the blade leaves a faint streak, and the wrist never bends further than a real one can. Ben said the first version looked like stabbing with a dagger. (2 January 2027) Each cut crosses the view once and comes back below it, so that it doesn't flicker. *(proposed)*
- **Two hands on the bow.** The left holds it and the right draws the string. Nothing in the player's hands passes through anything else.
- **The spear** reaches 4.6 blocks, against 3.2 for the sword, and thrusts a bit more than once a second, slower than the sword. If a rail or a bar is in the way, it slides past. It's held in both hands. V takes it out. *(proposed)*
- **The battle axe** chops every 0.8 seconds, with the same reach as the sword. Two chops take turns: one across from high on the right, and one almost straight down. It does nothing extra to shields yet, because nobody can block with one. X takes it out. *(proposed)*
- **The war hammer** is swung up and over with both hands, every 1.2 seconds. It lands a quarter of a second after the click, throws a raider back a couple of blocks, and makes it start its own swing again. Off a high wall, the fall hurts too. It cracks stone walls, and the cracks stay until they're mended: 4 smashes go through stone and 8 through fortified stone. It does nothing to iron, wood or the land. In a shared world it can't crack stone yet. Z takes it out. *(proposed)*
- **The numbers for now** *(proposed)*: the right weapon does half as much again, and the wrong one a quarter less. The sword does 7, the spear 8, the battle axe 11 and the war hammer 14, and a raider has 20 health. So the sword beats one in leather in 2 hits, padding in 3 and mail in 4, the spear takes 3, 3 and 2, the axe 2, 2 and 3, and the war hammer 2, 2 and 1.
- New weapons add their swings in `src/render/swings.ts`, and the kind of damage they do in `src/players/fight.ts`. What suits what is in `src/players/damage.ts`.
- A battle axe isn't the axe under "Tools", which is for cutting wood.

### Gear tiers

Four tiers: **rough, iron, steel and diamond**, for weapons, bows and armour. (Samuel and Ben, 2 January 2027)

On the same day Ben also said yes to the sword and armour numbers below as somewhere to start, to raids with four levels and waves of about 10 for one player and 15 for two, to perks, and to special arrows instead of spells.

The rest of this part is *(proposed)*, from a review on the same day. Samuel asked for it, and for perks and arrow types, but hasn't agreed to the details yet. The numbers come from a simple test with no walls, before any raid had been playtested, so they're starting points.

**One ladder.** A tier of gear, a size of enemy base, a Heartstone level and a level of raid all go up together. War Beacon tiers and the defence cap use the same four steps.

| Gear | Made from | Won from | Biggest wave for one player |
|---|---|---|---|
| Rough | Wood, stone, everyday clothes | Near home | 6 regulars |
| Iron | Iron and wood | 3 Frontier bases | 5 regulars, 2 veterans |
| Steel | Iron and charcoal | 3 Strongholds, 800 blocks out or more | 4 regulars, 3 veterans, 1 champion |
| Diamond | Steel and diamond | 3 Citadels, 1,400 blocks out or more | 4 regulars, 4 veterans, 2 champions |

- **Cost:** a player needs a main weapon, a ranged weapon and a suit of armour for each tier. A beaten base pays for one of those for each player who took part, so everything takes about nine bases, whether one person plays or eight. Dominions pay the best enchanting materials.
- **Steel** is iron worked at the forge, with a recipe from the first Stronghold the team beats. There's no new ore. The first base of each size gives the whole team its recipe.
- **Gear first:** raising the Heartstone is what makes raids harder, so players choose when they're ready.
- **Four levels of raid, not the five in `concepts/clans/`,** so that each step up comes with new gear to win. Biggest waves of about 10 for one player and 15 for two, because only two raiders fight any one player and the rest go for the Heartstone. In the test, one player with today's sword lost to 12 at once. The fifth level there, with 12 in its last wave, suits two players.
- **To keep up,** the Heartstone has 200, 250, 325 and 400 health by level, and an aimed ballista bolt does 20, 27, 35 and 45.
- **The order everything is crafted in:** wooden pickaxe, rough weapons, stone pickaxe, forge, iron weapons and armour, iron pickaxe, fortified stone, steel, then diamond.

| | Rough | Iron | Steel | Diamond |
|---|---|---|---|---|
| Sword | 7 | 10 | 13.5 | 18 |
| Spear | 8 | 11.5 | 15.5 | 20.5 |
| Battle axe, every 0.8 seconds | 11 | 15 | 21 | 28 |
| War hammer, every 1.2 seconds | 14 | 19 | 25 | 32 |
| Bow | 10 | 12 | 14.5 | 17 |
| Seconds to draw it | 0.8 | 0.72 | 0.64 | 0.55 |
| Crossbow | 18 | 24 | 28 | 32 |
| Seconds to reload it | 2 | 1.8 | 1.6 | 1.45 |
| Armour stops | Nothing | 20% | 35% | 50% |

- **A step has to save a hit,** or nobody feels it. A sword a quarter stronger beats a raider in leather in the same two hits. That's why there are a few big steps.
- **Better handling comes too.** The sword catches two at once from iron (only one at a time in the game so far), the bow shoots flatter, the axe splits shields and the hammer knocks people down.
- **The right weapon still matters:** a rough sword on leather does as much as a steel one on mail.

**Perks** are Samuel's idea, 2 January 2027: random ones on looted weapons and armour. Ben agreed the same day: weapons first, once the tiers are in and feel good, and armour only after both brothers have played the weapon ones. The details are *(proposed)*.

- Each item holds one. The first time it's found on a looted item, and then the forge can put it on other gear of the same kind, for materials. The whole team learns it.
- **On weapons,** a perk is a new attack with a cost, such as Spin (hits everyone around you, for half damage), Multishot (three arrows at 40% each, drawn slower) or Snipe (half as much again from 30 blocks, drawn slower). No hand weapon should beat a clan chief in one hit, even with one.
- **On armour,** a perk is a speciality: archer, front line, berserker or engineer. Each extra copy adds less than the last: 10%, 5%, 3% and 2%. Armour and perks together never stop more than 60%.
- **How rare:** 10% at Frontier bases, 25% at Strongholds, 40% at Citadels and always at Dominions, with "Luck evens out" from section 6. Players pick one of two.
- **Enchanting** stays separate: it's made, not found, and gives quiet, lasting things instead of damage.

**Special arrows** instead of magic: fire with iron gear, frost with steel and lightning with diamond. (Samuel and Ben, 2 January 2027) The details are *(proposed)*, and so is carrying ten at most.

- **Fire** with iron, once blocks burn (2.11). It burns a few blocks and goes out, and never burns loot, because Frontier bases are all logs.
- **Frost** with steel: slows one enemy for three seconds, and doesn't add up.
- **Lightning** with diamond: jumps to two more enemies for half damage, as a thin, dim arc that follows "No strobing".
- **Not one that cracks blocks.** Cracks stay, so a few from far off would open any wall, and TNT should keep that job.

In a PvP mode, both teams would need the same tier, with perks off or the same for both.

### Inventory and weight

Weight is the limit, not slots. Players can carry any number of different items in one list that sorts and stacks itself. Item weights match the block weights used for falling damage. *(last point proposed)*

**Carrying limits** *(proposed)*

| Load | Effect |
|---|---|
| Up to 70% | None |
| 70 to 100% | Slower, no sprinting |
| Over 100% | Slow walk only, but pickups are never blocked |

- Equipped gear counts at half weight.
- Arrows, food and enchanting materials weigh almost nothing.
- Better packs and a strength enchantment raise the limit.
- Horses, carts, boats and rail carry progressively more.

**Hotbar**

- Always on screen for quick access to weapons, tools, blocks and consumables.
- Nine positions, using keys 1 to 9 or the scroll wheel. *(proposed)*
- Positions are shortcuts to carried items, so the hotbar adds no storage and doesn't limit what can be carried. *(proposed)*
- Build mode swaps to a second hotbar for blocks and prefabs, so combat items stay where they are. *(proposed)* The ready-made buildings are on it first (2.26), on B.
- Being on the hotbar doesn't make an item equipped. Most unequipped items still drop on death (see section 7), but their positions are remembered and refill when recovered. *(proposed)*

**At the base** *(proposed)*

- Building inside the Heartstone area uses blocks straight from storage, so weight doesn't slow construction.
- All base storage is one searchable pool, which crafting also uses.
- One button deposits everything except equipped gear and favourites.

### Drops and picking up

Samuel's answers, 1 January 2027, except where marked.

- Breaking a block gives you that block, if you have the right tool for it: see "Tools" in section 3.
- Blocks that fall and shatter give back everything they were made of, so a collapse is worth cleaning up.
- Felling a tree gives all its wood. Leaves give nothing. *(leaves are proposed)*
- Walk over something to pick it up. Weight still counts, so clearing a fallen castle takes several trips or a cart.
- A collapse doesn't leave hundreds of loose items. Everything from it gathers into a few rubble piles, each holding a stack of materials. *(proposed)*
- Blocks a blast destroys outright give back only a quarter, so TNT isn't the best way to mine. What falls afterwards still gives everything. *(proposed)*
- When an enemy fort repairs itself, its rubble goes, so nobody can farm it by knocking down the same wall again and again. *(proposed)*

### Explosives and siege

| Item | Role |
|---|---|
| TNT | Strong against structures, weak against people. Can be crafted or dropped by exploding enemies |
| Battering ram | Carried as a kit and built on site. Used against gates and walls |
| Catapult | Carried as a kit and built on site. Used against walls at range |
| Mounted artillery | Mainly for base defence, and uses crafted ammo |

How TNT works *(proposed)*:

- Press F to light it. The fuse is three seconds, and hitting the TNT puts it out.
- It hits everything built within four blocks, harder the closer it is. Wood and anything weaker goes at once. Stone goes if it's right beside the TNT, fortified stone takes two blasts there and iron three. Further away they take more.
- **Blast damage stays and adds up.** Cracks show how much a block has taken, and it never heals by itself: it has to be mended or replaced. (Ben's request, 2 January 2027, and Samuel agreed the same day. The numbers are proposed.) So a pile of TNT against one spot does more than it used to, and one at a time does less.
- It also digs a hole in the ground: about three blocks out through soil, sand and snow, and two through rock. Whatever that leaves without support comes down at once.
- So tougher walls take more of it: one for wood, two for stone three blocks thick, and four for solid iron that thick. Iron posts or rows in a stone wall about halve how much falls, unless the TNT is right against a post. Thin shapes, such as fences and bars, are weaker than full blocks. (Ben's request, 2 January 2027, so that strong bases can't be raided too easily. Samuel agreed on 2 January 2027.)
- Holes are lumpy, with ragged edges, and no two are alike. Walls break less raggedly than the land does, so players can still tell how much TNT they need. TNT always hits what it touches as hard as it can, and always sets off other TNT within four blocks. (Ben's request, 2 January 2027, and Samuel agreed the same day.)
- Once lit, TNT comes loose. It falls, bounces a little, stops against walls, and is thrown by other blasts. Whatever it was holding up loses its support. It goes off when its fuse runs out, wherever it has got to, not when it lands. (Ben's request, 2 January 2027, and agreed. The details are proposed.)
- A blast sets off other TNT within four blocks half a second to a second later, which is long enough to throw it somewhere else first. Something heavy falling on lit TNT sets it off at once. Unlit TNT that falls just breaks.
- It throws nearby players back. How much it hurts comes with health.
- In a chain, only the first blast flashes brightly. The rest stay duller until the blasts stop.

**No strobing:** nothing on screen may flash more than three times a second over a large area, and least of all in red, because it can trigger seizures. Measure explosions, big collapses and anything else that flashes before shipping it. That's why broken stone pours into the windows and open rows of falling walls and the open sides of falling buildings with four floors or more, pale and dark blocks all get dusty as they pick up speed in a big fall, few blocks tumble at once, and a chain of TNT throws up less rubble and darker, turns TNT a duller red, and has the view follow gently without shaking or jolting. While the view catches up, for up to two seconds, aiming still goes by where the player really is. Dust also settles low at the foot of a falling wall, so rubble doesn't flicker against white snow. When TNT goes off right beside you, smoke swallows you for about a second and then clears, so the fireballs don't flicker in front of your eyes. The limit is 75% of the worst part of the screen *(proposed)*. It was 25%. Samuel raised it on 2 January 2027: neither brother gets seizures, and they'll say if flicker is annoying when they play. The live game is public, so look at the limit or a warning again before sharing it more widely. Under it: walls falling on snow about four blocks away (up to 21%), long rows of TNT on sand (21%), being inside a tall building as it falls (70%), and turning right up against thick plants (32%). Still over it: buildings with nine or more open blocks between their floors, at up to 91%. Turning quickly makes any plants flicker more.

**Reduce effects:** a tick box on the start and pause screen, remembered on that computer. It starts ticked for anyone whose computer is set to show less movement. It stops the shaking and flashes, thins the dust, leaves out flying rubble, gives TNT duller colours and a fainter glow, shows fire only for the first blast in a chain, lets the view catch up gently for a few seconds when a blast throws you, and draws falling blocks as plain grey columns with their gaps filled in, so you can't tell what each falling block is. It never changes the rules, and cracks, creaks and lit fuses still show. Anything new that shakes, flashes or flickers must respect it. *(proposed)*

Siege kits take about 20 seconds to build and return some materials when packed up. *(proposed)*

## 6. Raiding enemy bases

- Weaker bases pay less. Harder and more distant bases pay more.
- Each base can have random modifiers, hidden until the attack begins.
- After a failed attack, the fort stays damaged for about 10 minutes, then repairs itself. That leaves time for a quick second attempt.
- An attack starts when the raid camp is placed or the fort is first damaged. It ends when the fort is beaten, respawns run out, or nobody has been near it for two minutes. *(proposed)*
- A beaten base starts regenerating after a five-minute cooldown and returns harder.
- Loot refills more slowly than the base, to prevent farming. *(proposed)*

### Weak spots

Samuel's decision, 1 January 2027. The details are *(proposed)*.

- Parts of an enemy base are older and rougher than the rest. Those parts break more easily, so a sharp-eyed player can pick the best place to attack.
- They always look the part: rough or cracked stone, moss and older roofs. Nothing on screen points them out.
- How far a block reaches doesn't change. Old stone only takes less damage before it breaks.

### Loot

Samuel's decision, 1 January 2027. The details are *(proposed)*.

- Luck evens out. Each beaten base that gives nothing rare raises the odds for the next one, until something turns up. Then it starts again.
- A base never has the same modifiers as the last one the team attacked.

### Modifiers

These vary the enemy troops, not the physics.

- Different mixes of troop types
- Troops that explode on death
- Elemental troops, for example *(proposed)*:
  - **Fire:** burns wood
  - **Frost:** slows players
  - **Stone:** resists arrows

### Outposts and fortresses

"Fortress" is how big and permanent a base is. "Stronghold" is only the name of a building tier, in section 3. (Ben and Samuel, 2 January 2027)

After beating an **outpost**, players choose to:

- **Capture it:** it becomes permanently theirs, as a respawn point and transport link.
- **Leave it:** it regenerates, and returns harder with better loot.

**Fortresses** are larger, can't be captured and always regenerate. *(proposed)*

### Capturing an outpost *(proposed)*

1. Breach the walls and destroy the clan's banner core.
2. Plant a banner, which costs a few materials.
3. Hold it for 90 seconds against one counterattack.

The outpost keeps any damage caused in the fight. Captured outposts also provide storage and a trickle of local resources, and are never raided. Players can also found their own outposts with a banner.

## 7. Death and respawning

- Players keep armour, one melee weapon, one ranged weapon, arrows and bolts, tools, and the Heartstone if they're carrying it.
- Everything else is dropped, including blocks, food, TNT and siege kits.
- There's no other penalty for dying while exploring, and dropped items don't expire.
- Going down is a moment. The view topples over, the colour drains away, sounds go dull under a slow heartbeat, and large words say what got the player. Then it fades to black, and they wake up back at their Heartstone. Everything fades gently, with no red flash, and "Reduce effects" keeps the view still. (Ben's request, 2 January 2027)
- Dropped items are marked so they can be recovered. *(proposed)*

### When attacking

- Players place a portable raid camp outside the enemy base and respawn there.
- Each player gets **three respawns per raid**.
- Respawning takes 4 seconds, with a choice of camp, main base or captured outpost. *(proposed)*
- Defenders can destroy the camp. Players then respawn at the nearest outpost or home. *(proposed)*
- The raid fails when everyone is out of respawns. *(proposed)*

### When defending *(proposed)*

Players respawn at the Heartstone after 4 seconds, with no limit. Ben asked for 3 to 5 after playing it, because a lot can happen in 10. (2 January 2027, and Samuel agreed the same day.) Losing the Heartstone is the penalty.

Raiders can't hurt anyone for two seconds after they get back up, while the screen clears. Their health bar is gold until it ends, and attacking ends it early. (Ben's decision, 2 January 2027.) Blasts, falls and falling blocks still hurt. *(proposed)*

## 8. Defending the base

### Random raids

- Only happen while enough players are online. The team sets the minimum, up to half its members. *(upper limit proposed)*
- Scale to the number online and to the Heartstone's level. Upgrading brings stronger defences and stronger raids together.
- Never start while the team is attacking a fort. The raid waits until the attack ends, for 30 minutes at most. *(30-minute limit proposed)*
- Arrive at semi-random intervals of 20 to 40 minutes, and never less than 15 minutes apart.
- Only the main base is targeted.
- A warning horn gives three minutes' notice, showing the raiders' direction and modifiers.
- Players who are away get a free recall home. It only works while the base is under threat, from the warning horn until the raid ends. Anything above 100% carrying capacity stays behind in a marked bag. *(limits proposed)*

### The raid button *(details proposed)*

A whole raid, started by pressing G, until random raids arrive in stage 2. `src/core/siege.ts` has the rules, and the numbers are in `src/data/tuning.json`.

- **Warning:** a horn, and a minute to get ready. That's shorter than the three minutes of a random raid, because whoever pressed the button is ready. A line along the top counts down and says which side they're coming from, and a red mark on the compass points that way. Pressing G again brings them at once.
- **Three waves:** 4 raiders, then 5, then 6, with one sapper in each. Each wave picks its own side. The next one gets its horn and 15 seconds once only one raider is left, or after a minute and a half if they're still fighting.
- **During the attack:** the line says which wave it is and how many are left, and the red mark points at the nearest one, so nobody has to hunt for the last.
- **Winning:** beat all three waves. **Losing:** the Heartstone breaks. It goes back in the pack, and the raiders leave.
- **Afterwards:** a few words in the middle of the screen say how it went: how long it took, how many raiders were beaten, how many blocks were lost and which side the damage started on. Blocks the players break with their own TNT count too.
- **The Heartstone can't be packed up** from the first horn until it's over. Anyone who goes down is back beside it after 4 seconds, as in "When defending".
- **If a player goes to wait where they're gathering,** they turn up somewhere else, so nobody sees them appear.
- **Reloading** carries on with the same wave, countdown and side.
- **Not in it yet:** rewards and losses, because there's no loot or storage, and growing with the Heartstone's level or the number of players, modifiers, storms and the free recall home.

### Embassy: pausing raids

For casual building and exploring. Details *(proposed)*:

- Pay tribute for a team-wide truce of 30, 60 or 120 minutes.
- Anyone can start one. The others have 30 seconds to cancel it.
- Attacking a clan ends the truce immediately.
- New worlds begin with a free truce.

### War Beacon: triggering raids

- Anyone can start one. The others have 30 seconds to cancel it.
- Players choose a difficulty tier, each with different benefits. Resources are brought to the base as the reward.
- These raids are harder than exploring or raiding enemy bases.
- They pay in bulk: lots of building materials and ore. Diamond and the best enchanting materials still have to be found far from home, so there's always a reason to travel.
- Modifiers appear once the raid is committed, with three minutes to prepare. *(proposed)*
- Winning unlocks the next tier. Losing costs the beacon fee, some stored loot and repairs. *(proposed)*

### Defence cap

- Defences are capped by base level so raids don't become too easy.
- Heartstone level sets a pool of defence points. Turrets, guards and traps use them. *(proposed)*
- The barracks set the most guards a base can have, and each guard still uses defence points. Stables wait until there are horses or carts. (Ben and Samuel, 2 January 2027)
- Walls aren't capped, as materials, gravity and sappers already limit them. *(proposed)*

### Defence options *(proposed)*

- **Outer:** ditches and spikes to slow attackers
- **Middle:** walls, gates and arrow slits to hold them
- **Inner:** a keep around the Heartstone
- **Turrets:** ballistas for single targets, catapults for groups, fire or frost throwers for gates. They fire slowly alone and much better when a player aims
- **Ballista, for now** *(proposed)*: it's placed from the hotbar like any block, on something solid with a clear space above it, so it's saved, can be chopped down and falls like one. It sees over a wall one block high, and up to 32 blocks away.
  - **By itself** it turns slowly to the nearest raider it can see and shoots every 6 seconds for 10. It aims ahead of someone who's running, and holds its fire while a player is in the way.
  - **With a player on it** (right click), they look along it and shoot where they point, every 1.8 seconds for 20, which beats any raider with one bolt. Right click again or walk off to let go. Only the ballista is protected by being high up: whoever is using it can still be hurt where they stand.
  - Bolts pierce, so they do half as much again to mail. They hurt players too, as other siege weapons do, but never whoever shot them.
  - In the open with no walls, one ballista by itself loses the Heartstone to five raiders, and two only just save it.
  - There's no limit on how many, and they don't cost anything, until the defence cap and crafting arrive.
- **Guards:** archers, plus a mason who patches walls mid-raid

### How raiders behave *(proposed)*

These are the plain raiders from 2.3, and the sappers from 2.4. The other roles below come later.

- **Getting in:** they take the quickest way to the Heartstone, counting walking, swimming, climbing and breaking. So they go round a short wall, through a door, and break through a long wall at its weakest place. If the way changes, they think again.
- **Breaking:** axes do the same damage to every block, so tougher blocks take longer: for one raider, about nine seconds a block for wood, 26 for stone, 53 for fortified stone and 88 for iron. A way through is two blocks high. Several can hit the same block, so five get through one thickness of wood in about 8 seconds, stone in 20, fortified stone in 45 and iron in 70. Ben found them far too quick at first. (2 January 2027) Cracks show how it's going, and the damage stays. Whatever was standing on a broken block comes down, on them as well.
- **The land:** they never dig it or cut down trees. They drop into ditches and climb out slowly, and they can't swing while they climb. Being hit knocks them off. A moat buys time and a chance to hit them, but never stops them.
- **Built walls:** they can't climb them, apart from hauling themselves up a block or so from something low beside them, such as a slab. Ladders are for climbers.
- **Fighting:** they go for anyone within eight blocks that they can see and walk to, but only two at a time for any one person. The rest carry on to the Heartstone. They follow people up and down steps, slabs and small drops. They always pull back and grunt for half a second first, so stepping back, or putting a block in between, makes them miss.
- **The Heartstone:** it cracks and goes dull as it's hit, and it mends by itself: six seconds after the last hit, it gets back a fiftieth of its health every second, even if the raiders are still about. A bar at the top of the screen shows how much is left and whether it's under attack or mending. It stays up for the whole raid, and afterwards until the Heartstone is whole. (Ben's request, 2 January 2027) Until repairs are built, a broken Heartstone goes back in the player's pack and the raiders leave. It can't be packed up while there are raiders about.
- **Never stuck for long:** anyone getting nowhere for a few seconds breaks whatever is beside them, or tries another way. With no way in at all, such as from a very deep pit, they give up and leave after half a minute.
- **Turning up:** in the open, 28 blocks or more from the Heartstone, and not close to a player if there's anywhere else.
- **Looks:** Ben's people from `concepts/people/`, in a mix of three: bare-headed in leather, padded with a red scarf, and in mail with a spiked helmet and a shield. What they wear decides which weapon is best: see "Weapons". *(the mix is proposed)*
- **How many:** see "The raid button".

**Sappers** *(details proposed)*:

- **Who:** the second of every five raiders to turn up, so one in each wave for now. They're shorter, with a red scarf and a red TNT crate on their back, and carry three lots of TNT. The crate goes when they've used it all.
- **What they do:** they take the same way in as everyone else. When something built is in the way, they stop, look over the spots they can walk to beside it, and work out what TNT at each would bring down, by the same rule that buildings collapse by. So they go for posts, corners and anything holding up a lot. Once there's a hole, they use another to widen it if that brings down the wall above. Against tougher walls, they use the next lot on what the first one cracked.
- **When there's an open way in,** they don't waste any. With none left, or nowhere to put it, they fight and break things like everyone else, with their torch.
- **Fair warning:** they grunt and kneel for a bit over a second to leave TNT, and then it has the usual three second fuse. Hit a sapper while it's kneeling and it has to start again. Hitting the lit TNT puts it out, as always. Once they're at a wall with TNT to use, they ignore people, so they're the ones to go for first.
- **Keeping clear:** all the raiders run from TNT a sapper has left, and wait about seven blocks away until it goes off. They don't run from the players' TNT, so that still catches them.
- **Water:** they keep their TNT dry. At a wall that stands in water, they use somewhere dry within reach or break in by hand. So a full moat a few blocks wide, right up against a wall, protects it. A dry ditch doesn't: they leave their TNT in the bottom of it. This doesn't settle whether TNT works under water.
- The numbers are in `src/data/tuning.json`, and `src/world/sapping.ts` does the choosing.

### Attacker roles *(proposed)*

| Attacker | Behaviour |
|---|---|
| Ram crew | Heads for gates |
| Sapper | Carries TNT to supports |
| Climber | Uses ladders on walls |
| Archer | Picks off guards and players |

No single base design should beat every type. Sappers also prevent players from sealing the Heartstone inside a solid cube.

### Clans, and stronger raiders

Samuel's request, 2 January 2027. Ben's answer the same day: he's happy with how the clans look, and would build three from the hill clan first, the archer (4), the shield-bearer (2) and the ram crew (8).

- There's more than one clan, and each has its own kinds of raider. Every clan keeps one that attacks, one that shoots and one that breaks walls.
- Each of those has stronger versions. A stronger one attacks in a different way, and isn't only tougher.
- Raids get harder by mixing the stronger ones in. Numbers go up slowly too, and the weaker ones stay.

The rest is *(proposed)*: 27 raiders in three clans (hill, sea and forest), how strong each is, and how raids grow are in [concepts/clans](concepts/clans/README.md), for the brothers to choose from. Samuel hasn't picked any yet. The roles in the table above are among them: the archer and the ram crew are in the hill clan, and the climber is the sea clan's ladder carrier. Modifiers such as fire and frost can still go on top of any clan. Don't build any of it until Samuel has picked too.

- **Moats:** the sea clan swims fast and climbs out quickly, so a moat barely slows it. The wall behind still does, and their hooks reach across. A moat works as it does now against the other two. *(proposed)*
- **Beasts** never go down into a ditch, and none of them digs the land. *(proposed)*

After each raid, a short report shows where attackers broke through and what collapsed. *(proposed)*

## 9. Build plan *(proposed)*

### Stage 1: is it fun?

A solo browser prototype for keyboard and mouse, structured so online play can be added later. It's built in three steps. Play each one, and only move on if it passes. Samuel decided on 1 January 2027 to build light (1.16), the Heartstone (2.1), raiders (2.3) and the new block shapes before the first playtest. Ben added health, the sword and the bow (2.2) the same day. The playtest still decides whether collapsing stays as it is.

**Step 1: collapse**

- A generated world with biomes, and terrain that can be dug
- Wood and stone blocks, with the span rule
- TNT

*Passes if:* collapsing a wall is satisfying and predictable, and a large collapse runs smoothly.

**Step 2: raiders**

- Heartstone placement
- Sword and bow
- One raid on the player's base, started by a button, with sappers and a ballista

*Passes if:* attackers can reach and break into a base built anywhere reasonable.

**Step 3: the loop**

- Weight-based inventory and hotbar
- Forge and lumber mill prefabs
- Buildable battering ram
- One enemy fort to raid, with a raid camp and three respawns

*Passes if:* you want to play it a second time.

**Step 4: villages**

- One village in the world, with people in it
- Trading, jobs, and hiring guards and a mason

*Passes if:* you go back to the village without being told to.

### Stage 2: full raids

Random raids, modifiers, attacker roles, more turrets, guards, defence cap, outpost capture and regeneration, and storms that change a fight *(the last one proposed)*.

### Stage 3: online

Invite-only worlds for up to eight players, co-op, saved progress and raids that scale to player count.

### Stage 4: depth

Embassy, War Beacon tiers, automation, enchanting, more prefabs, transport and a larger world.

### A PvP mode, later

Samuel's idea, 2 January 2027. Ben hasn't weighed in yet, and the details still need to be worked out.

Players get a build time, then the match goes through attack and defend stages. It needs online play first (stage 3). It's noted now so it can be kept in mind while the rest is built. The open questions are in [TASKS.md](TASKS.md), under "Later".

Until it's designed, avoid hard-coding that every player is on one side. *(proposed)*

## 10. Main risks

| Risk | Response |
|---|---|
| Large collapses cause lag | Test in stage 1. Limit collapse size and turn distant debris into rubble |
| Enemies can't handle unusual bases | Start with enemies that break through obstacles. Add ladders and boats later |
| Collapses must match for eight players | Keep the game rules separate from the graphics from the start, so a server can run them |
| Online play is complex and has running costs | Prove the game solo first, then choose hosting |
| Too many features before the basics work | Add nothing to stage 1 until it has been played |
| Other games already cover much of this | Play 7 Days to Die and Hostile Breach (a Hytale mod) before investing beyond stage 1 |

## 11. Still to decide

Open questions are in [TASKS.md](TASKS.md), under "To decide".

## 12. Decided in version 2

Chosen on 1 January 2027.

| Topic | Decision |
|---|---|
| Platform | PC only |
| Collapse | A set span per material, with no stress calculation |
| Terrain | Falls only when completely detached |
| Raid timing | Never during an attack on a fort |
| Players needed for a raid | A minimum the team sets |
| After losing the Heartstone | Truce until repaired, up to 60 minutes |
| War Beacon rewards | Bulk materials at home, rare ones far away |
| Failed attacks | The fort repairs after about 10 minutes |
| Tunnelling | No digging near forts |
| Heartstone position | Open ground only |
| Kept on death | Arrows and bolts, tools and the Heartstone, plus equipped gear |
| Friendly fire | Explosives, siege weapons and collapses only |
| Food | A bonus, no starving |
| Combat | Minecraft-simple now, room to expand later |
| Raid difficulty | Grows with Heartstone level |
| Catching up | All unlocks shared by the team |
| Art | Changed the same day by Ben: smoother natural textures on visible blocks, instead of pixel textures. Samuel agreed |
| Players in a world | Invite only, up to eight |
| World | 5120 by 5120 blocks, with biomes that each have their own landscape, trees and wood colour |
| Dying while exploring | Dropped items only |
| Starting a truce or War Beacon raid | Anyone, with 30 seconds for others to cancel |
| 3D graphics | Three.js |
| Enemy bases | Each one different, made from the seed, in the blocks of the biome it's mostly in |
| Furniture | Can be crafted. Key pieces do something, and the rest is decoration |
| First build | Three small steps, each played before the next |
