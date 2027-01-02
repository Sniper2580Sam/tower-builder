# Tasks

Everything still to build, and who is building what. This is the only list: don't track work in GitHub issues.

**Before starting an item, claim it:** `npm run task claim 1.1`. Don't build until it says the item is yours. Work out of order only if the item's needs are done.

- `npm run task list` shows what's free, taken and done
- `npm run task release 1.1` gives an item back
- `npm run task done 1.1` marks it done, once a brother has played it and is happy

**How an item moves along:**

1. `To do`
2. `In progress, <name>, <date>`: claimed and being built
3. `Ready to play, <date>`: built, then reviewed, playtested and recorded by a second agent. A `- Try:` line under Needs says what to do in the game. Other items can build on it from here.
4. `Done, <date>`: a brother has played it and is happy

If an item has been in progress for more than three days, ask the brothers before taking it over. Add new items at the end of their step.

## Questions for the brothers

One brother has answered these, and the other still needs to. Claude: ask your own brother his before you build your next item, straight after claiming it. Ask them all at once, in plain words, and let him skip any. Put each answer in DESIGN.md, then remove the question here. To ask the other brother something, add it here with his name.

- **Samuel:** Next time you're at a PC, please play 1.7. Is knocking buildings down fun? Ben says it passes. Small landmarks (1.22) and the ruined tower (1.25) are no longer waiting for it.
- **Ben:** Which doors, gatehouses and windows do you want in the game? Please look at https://sniper2580sam.github.io/tower-builder/concepts/doors/ and pick by number. Samuel wants every door (1 to 5), every gatehouse (6 to 10), as ready-made buildings too, the windows 11 to 13 and 19 to 21, and 16 for how a window goes into a wall. He dropped the bay window and the arrow slit. Looks are your area, so 3.13, 3.19 and 3.20 wait for your answer. Is there anything you'd leave out or change?
- **Ben:** Samuel would like your review of all 27 enemy designs before anything goes ahead, because this is mostly your area (2 January 2027). Please look through https://sniper2580sam.github.io/tower-builder/concepts/clans/ and say what you think: 1. Do the three clans (hill, sea and forest) suit the game, or would you change, swap or drop one? 2. Which of the 27 do you like, which don't you, and what would you change about how they look or fight? Answer by number. 3. Do raids grow at the right pace? 4. Should clans hold the enemy bases too, so attacking them varies as well? That's Samuel's idea: see "Clans in enemy bases" in DESIGN.md. 5. What would you build first? Samuel's Claude suggests 4 (archer), 2 (shield-bearer) and 8 (ram crew), but Samuel hasn't picked any. Nothing gets built until you've answered.
- **Samuel:** The enemy clans (2.30): which do you want? He's waiting for Ben's review first (2 January 2027), so ask him once Ben has answered.
- **Ben:** Should undermined rock fall? Samuel is happy with whatever you want (2 January 2027), so this only needs your answer. Ben dug out one leg of a stone arch in the Badlands, and the rest stood on the other leg until he took that out too. That's what DESIGN.md says: natural ground only falls once nothing joins it to the ground. Ben's Claude suggests giving natural rock a long reach, about 12 blocks, and only checking it where someone has dug or blown something up. Half an arch would then come down, and overhangs nobody has touched would stay as they are. Tunnels and mines wider than that would need props. It's in Samuel's area, so once you've answered, add it as an item for him. Yes, no, or a different distance?
- **Ben:** Should gear come in four tiers: rough, iron, steel and diamond? Samuel chose four on 2 January 2027. His Claude suggests it too, because each of the four sizes of enemy base then gives one clear upgrade. Three would leave out steel, and two sizes of base would pay for the same gear. With five, about half the upgrades near the top wouldn't save a single hit. See "Gear tiers" in DESIGN.md for this and the next five.
- **Ben:** Are these good numbers to start from? A sword would do 7, 10, 13.5 and 18 from rough to diamond, and armour would stop nothing, 20%, 35% and 50%. Samuel's Claude suggests them because a diamond sword then beats the strongest clan fighters in as many hits as today's sword beats a raider. They'd still hit hard: seven blows to go down, against ten now.
- **Ben:** How big should raids get? Samuel's Claude suggests four levels, with about 10 raiders in the biggest wave for one player and 15 for two, then stronger ones instead of more. Only two fight any one player and the rest go for the Heartstone, so in a simple test one player lost to 12 at once. The other way is the five levels in `concepts/clans/`, up to 12 in a wave.
- **Ben:** Should looted weapons have random perks, such as a spin, a fan of three arrows or a long-range shot? It's Samuel's idea. His Claude suggests yes, one on each weapon, and each with a cost, so that it's a new way to fight and not only more damage. The forge could put a perk you've found on your other weapons. Which ones would you want first?
- **Ben:** Should armour have perks too, so that you can specialise as an archer, a front line fighter, a berserker or an engineer? It's also Samuel's idea. His Claude suggests yes, but after weapon perks have been played, and with each extra copy adding less, so that mixing is still good enough.
- **Ben:** Should there be special arrows: fire with iron gear, frost with steel and lightning with diamond? Samuel chose them over magic on 2 January 2027. His Claude suggested it, because they use a bow you already have, and full spells would be a second set of weapons that competes with TNT. Would you change any of the three?
- **Ben:** Samuel would like to start on playing together now, before the playtests and the gathering (2 January 2027). The plan you both agreed proved the solo game first, so are you happy with the change? Only the first step is being built, 5.1, and it stays out of the normal game: nothing changes for you unless you open a special address. Samuel's Claude suggests it because every rule added later is harder to share if it wasn't built that way. If you'd rather wait, say so, and 5.1 stops at that.
- **Ben:** In a shared world, how should other players look? For now they take turns as your player, archer, guard and mason from 1.21, and they swing when they hit or build. Would you want names over their heads, something in their hands that matches what they're holding, or a different figure for each of you? It's in your area, so add an item for whatever you'd like (2 January 2027).

## Stage 1, step 1: collapse

### 1.1 3D view and first-person movement

- Status: Ready to play, 2027-01-01
- Area: Core
- Needs: nothing
- Try: Click to start, then walk and sprint around the grass, and jump up the side of a hill. Press Esc, then click to carry on. Does the mouse speed, walking speed and jump feel right?

Replace the flat 2D starter with a 3D scene: mouse look, WASD, jump and sprint. Uses Three.js.

### 1.2 Block world and small generated terrain

- Status: Ready to play, 2027-01-01
- Area: World
- Needs: nothing
- Try: Hold Space to climb a hill and look around, then sprint in one direction for a minute. New land should fade in ahead with no gaps. Does it run smoothly, does land ever pop up suddenly, and is jumping up every step fun or annoying?

Store the world as blocks in plain data, separate from the graphics. Generate the land from a seed: same seed, same world. The world is 2560 by 2560 blocks, which is too big to make or draw at once, so create and draw the pieces around the player as they move. One plain landscape is enough here: biomes and trees are item 1.8. Movement only needs the `isSolid` function described in `src/world/solid.ts`. Replace `src/world/testArea.ts`, and draw the new world in `src/render/view.ts`.

### 1.3 Collapse rule

- Status: Ready to play, 2027-01-01
- Area: World
- Needs: 1.2
- Try: Nothing to see yet. Blocks will start falling once 1.4 and 1.5 are in.

A plain function: given the blocks, return the ones that should fall. Follow section 3 of DESIGN.md. Spans go in `src/data/materials.json`. Test pillars, overhangs, bridges, arches, a wall losing its base, and the speed of a large collapse.

### 1.4 Place and break blocks

- Status: Ready to play, 2027-01-01
- Area: Players
- Needs: 1.1, 1.2
- Try: Right click to build a small wall, pressing 1 for wood and 2 for stone, or scrolling to swap. Left click to break a doorway through it, then hold left click to dig a pit. Jump and place a block under yourself to climb out. Do the reach and the speed of digging and building feel right?

Dig terrain, and place and break wood and stone. Blocks are unlimited until the inventory arrives in step 3.

Change blocks with `set` in `src/world/world.ts`, using whole numbers, and make it refuse block numbers that don't exist. `src/render/blocks.ts` draws each chunk once, so it needs to redraw a chunk after a change, and the one next door if the block is on the border. Nobody should be able to dig out the bottom layer, because there's nothing under it.

### 1.5 Make collapses look and feel good

- Status: Done, 2027-01-01
- Area: Art and sound
- Needs: 1.1, 1.3
- Try: With sound on, build a wall a few blocks high on one or two posts, then knock a post out. Listen for the creak and watch the cracks. Do it again, and prop the wall up before it falls. Then drop a heavy stone piece onto a wooden floor. Is the warning long enough, is the crash satisfying, and is the sound about right?

Call `collapse` from `src/world/collapse.ts` after every break or placement, with every block that changed, including where falling blocks land or break something. Miss one and blocks can be left floating. It takes the unsupported blocks out of the world and returns them, lowest first. Show falling pieces, dust, sound, and cracks and creaking before the fall. Falling blocks damage what they land on.

### 1.6 TNT

- Status: Done, 2027-01-01
- Area: Players
- Needs: 1.3, 1.4
- Try: Put TNT at the foot of a tower, press F to light it, and run. Then try a row of it along a castle wall. Is three seconds long enough to get away, is the blast the right size, and does it throw you about the right amount? Big collapses look calmer now, so they don't strobe: do they still look good?

Place it, light it, run. It breaks blocks in a radius, then calls `changed` from `src/world/falling.ts` once for the whole blast, with every block it broke. Its second number is the seconds of warning: use 0, or close to it, for a blast. Strong against structures, weak against people.

### 1.7 Playtest: is collapsing fun?

- Status: To do
- Area: Playtest
- Needs: 1.5, 1.6

Both brothers play. Passes if collapsing a wall is satisfying and predictable, and a large collapse runs smoothly. If it doesn't, change the rule or the feel before building step 2.

Ben has played it, 2 January 2027: collapsing is fun and the warning is long enough, but it "seems like it'll be a bit too easy". He also finds TNT too strong: see 1.33. For him, it passes once TNT is toned down. Samuel's turn to play.

### 1.8 Biomes and varied trees

- Status: Ready to play, 2027-01-01
- Area: World
- Needs: 1.2
- Try: Explore the Heartlands, then visit the other five biomes by adding `?start=highlands`, `coast`, `frostlands`, `badlands` or `forest` to the end of the address. Does each one look different, and feel wild and open? Cut a tree through with a few blocks of trunk left standing: everything above should crash down. Then swim across a lake, and build with all five new colours of wood.

Follow "Biomes" and "Art direction" in DESIGN.md: six biomes, each with its own landscape, colours and trees, and a different colour of wood from each tree. Players start in the Heartlands. Get that one looking right first, then the other five. Biomes blend into each other gradually.

Trees are natural, so cutting one through brings down whatever is no longer attached. Water is still, and doesn't flow. The land should feel wild and open: see "Wild land and enemy bases" in DESIGN.md. Leave out buildings, ruins, animals, farming and new resources such as clay or coal: they aren't part of this item.

### 1.9 Fix: distant hills pop into view

- Status: Done, 2027-01-01
- Area: Art and sound
- Needs: 1.2
- Try: Sprint in one direction for a minute and watch the left and right edges, then stop and turn on the spot. Hills should fade in softly from the haze, never pop, and look equally hazy whichever way you face. Can you see far enough?

While sprinting, hills appear suddenly at the left and right of the screen, and they fade in and out as the player turns. Three.js measures fog straight ahead instead of by distance. In `src/render/view.ts`, a playtester tried replacing `- mvPosition.z` with `length( mvPosition.xyz )` in `ShaderChunk.fog_vertex`, and visible pops went from 25 in 42 to none.

### 1.10 Fix: small building annoyances

- Status: Ready to play, 2027-01-01
- Area: Players
- Needs: 1.4
- Try: Build with your nose against a wall: is a block ever refused when there's clearly room? Look at the outline on dark rock. Then scroll through the blocks with your own mouse, and a trackpad if you have one. Does it stop where you expect, and does it still work while you hold Shift to sprint?

Found by the playtester in 1.4. Pressed right up against a spot, placing there is very occasionally refused by a rounding error: give `touchesPlayer` in `src/players/build.ts` the same tiny gap as `hitsBlock` in `player.ts`. The outline is hard to see on dark rock. A trackpad or smooth wheel may flick between blocks, because every scroll event moves one slot.

### 1.11 Smoother natural textures

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.2, 1.8
- Try: Walk through the Heartlands and up to a tree, then build a little stone and wood wall and stand close to it. Visit another biome with `?start=coast` or `?start=frostlands` on the end of the address. Can you tell every material apart at a glance, and does anything look busy, blurry or too repeated?

Waits for 1.8 because both change the same drawing files. Replace the pixel textures on grass, dirt, rock, wood and stone with smoother, natural ones, following "Art direction" in DESIGN.md and the Heartlands colours. Drawn by our own code, so all the artwork stays original. Blocks must still be easy to tell apart and count.

### 1.12 Bigger world: 5120 by 5120

- Status: Ready to play, 2027-01-01
- Area: World
- Needs: 1.8
- Try: Pick a direction and sprint for five minutes. Does the land keep changing, and does it still run smoothly at the end? Then start with `?start=highlands` and look up at the mountains, and with `?start=forest` and find a giant tree on a slope.

Double `HALF` in `src/world/generate.ts`, so the world is 5120 blocks across. Much of 1.8 is sized as a share of the map, so check what stretches with it. Beaches, sea cliffs and islands should keep the size they have now. Biomes can grow, but consider more of them instead of only bigger ones, so the landscape keeps changing as players travel. Every biome should still appear in every world. Check that starting the game, and memory after a long walk, are no worse than before. Small things from the 1.8 review to tidy up here: a giant tree's wide base can overhang lower ground and leave a gap underneath, and a few lone grass or snow blocks still sit in Highlands rock.

### 1.13 A setting to reduce effects

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.5, 1.6
- Try: Tick "Reduce effects" on the start screen, then blow up a tower with TNT from about ten blocks away. Press Esc, untick it and do the same again. Is it calmer with the tick, can you still follow what's happening, and does the view feel all right when a blast throws you? If you're sensitive to flashing, keep it ticked and stay well back from rows of TNT.

A tick box on the start and pause screen, remembered for next time. It tones down shaking, flashes, fire and dust, for anyone who is sensitive to flashing or doesn't like the screen moving. It changes only how things look, never the rules, so nobody gains or loses anything by using it. The goal is that a very tall wall falling right beside you no longer flickers: see "No strobing" in DESIGN.md. Measure it in the same scenes as 1.6.

### 1.14 Concepts: enemy bases and the prefab kit

- Status: Ready to play, 2027-01-01
- Area: World
- Needs: 1.8
- Try: On your phone or a PC, open https://sniper2580sam.github.io/tower-builder/concepts/bases/. Tap "Build another" a few times, change the tier and the biome, and tap "See inside". Drag to turn and pinch to zoom. Then look at the village and the single buildings. Which do you like, and what should change?

Samuel's request, 1 January 2027. Design detailed prefab buildings, then bring them together into full enemy bases that flow and have defences, from a small camp to a great stronghold. They vary in size and tier, partly by mixing materials. Take inspiration from the best Minecraft builds, but every design is our own. New blocks can be added for detail, such as stairs, slabs and fences. Use the four stages in [docs/art](docs/art/README.md): Frontier, Stronghold, Citadel and Dominion. Every building must stand up under the collapse rule.

This item only makes concepts for the brothers to look at and choose from, in `concepts/bases/`. It doesn't change the game. Building the chosen ones into the game comes later, as part of 3.6.

### 1.15 Save the world on your own computer

- Status: Ready to play, 2027-01-02
- Area: Core
- Needs: 1.4, 1.12
- Try: Build something, then reload the page. It should all still be there, with you standing where you left off. Press Esc and try the world buttons: make a new world from a word you choose, switch back to your first one, and download it as a file. Is anything ever missing?

Follow "Worlds and saving" in DESIGN.md. The world saves itself in the browser while playing: the seed, every changed block, and where the player is. Reloading the page carries on from there. The start screen gets "New world", "Download world" and "Open world", so a world can be backed up or sent to the other brother. Put a version number in the save, so old ones can still be opened later. Write the save format as plain functions that a server can use in stage 3, and test that a world comes back exactly the same. If the browser won't store it, say so on screen and keep playing.

### 1.16 Light that spreads through the world

- Status: Done, 2027-01-01
- Area: World
- Needs: 1.5
- Try: Build a small room with a roof and no windows, and go inside. Break a hole in a wall, then put glass in it (key 9). Watch the light come in and fade across the floor. Then place a lamp (key 0) in a dark corner. Is indoors bright enough to build in, and dark enough to want lamps?

Follow "Light" in DESIGN.md. Work out how bright every block is from the sky and from lamps, the way Minecraft does: it starts full and fades with each block it passes. Daylight comes in through windows, doors and holes, and changes at once when blocks are broken, placed or fall. Keep it as plain functions in `src/world`, work out each chunk as it's made, and only redo what a change touches. Add a lamp and a glass block to test with. A big collapse must still run smoothly.

Samuel's decision, 1 January 2027: build this before the 1.7 playtest. If the playtest changes how collapsing works, check this again afterwards.

### 1.17 Day and night

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.11, 1.16
- Try: Play from morning into the night. Does sunset look good, is night bright enough to build in, and do the day and the night last about long enough? Add `?time=night` or `?time=sunset` to the address to jump straight there in a world that isn't saved.

Follow "Light" in DESIGN.md. Sunrise, day, sunset and a bright moonlit night, working with the light from 1.16 and the setting in 1.13 that reduces effects. The rest of this item is now 1.32.

### 1.18 Sky, clouds and warmer light

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.9
- Try: Look up, then turn slowly all the way round. Stand still for a minute and watch the clouds move, then sprint towards distant hills. Do the clouds suit the blocky land, is the light warm enough, and does any land pop into view?

Ben's request, 1 January 2027. The sky is plain blue now and fills about half the screen. Follow "Mood" and "Clouds" under "Art direction" in DESIGN.md: blocky white clouds that drift slowly, a sky that softens towards the horizon and blends into the haze, and warmer sunlight. Daytime only: day and night come in 1.17, so make the sky and sun colours easy for it to change. Distant hills must still fade into the sky without popping in (1.9), and clouds must never flicker.

### 1.19 Block pictures on the hotbar

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.4
- Try: Scroll through the blocks and use keys 1 to 8. Can you tell every block apart at a glance?

Ben's request, 1 January 2027. Each place on the hotbar shows a small picture of its block, drawn from the same textures as the world, as well as its number. The chosen block's name still shows, and it must be clear which one is chosen. Carrying and build mode come later, in 3.2.

### 1.20 Title screen

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.4
- Try: Open the game, start it, pause and carry on. Is everything easy to read, and does it set the right mood? The name is only a working name.

Ben's request, 1 January 2027. A proper title screen with the working name "Keepfall", in the warm storybook style, with the live world behind it. Keep the controls easy to read, and keep the setting from 1.13. Leave room for the world buttons in 1.15. Keep the name in one place, so it's easy to change.

### 1.21 Concepts: people

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.8
- Try: Look at the people at https://sniper2580sam.github.io/tower-builder/concepts/people/. Do you both like the look, and which raider worries you most?

Ben's request, 1 January 2027. Design players, raiders and guards, following "People" under "Art direction" in DESIGN.md. Show a few styles side by side, and make sure friends and enemies can be told apart at a glance from a distance. Every design is our own.

This item only makes concepts for the brothers to look at and choose from, in `concepts/`. It doesn't change the game. The chosen ones go in with 2.2 and 2.3.

### 1.22 Small landmarks

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.12, 1.26
- Try: Start a new world, pick a direction and walk. There's a landmark every few minutes. Go up to one, walk in through the door, and knock a wall out. Would you change direction to go and look at one? Do any look out of place where they stand? Ladders, beds, chests and banners don't do anything yet.

Ben's request, 1 January 2027. Follow "Small landmarks" in DESIGN.md. Start with ten kinds, scattered from the seed: a campsite, a graveyard, a little church, a trading post, and one special to each biome from the list there. The brothers choose which. Each must stand up under the collapse rule, sit on suitable ground, and be easy to recognise from as far as the haze allows. No loot yet: that's 3.10.

Samuel's picks, 1 January 2027: campsite, graveyard, little church, trading post, windmill (Heartlands), signal beacon (Highlands), lighthouse (Southern Coast), hunting lodge (Frostlands), natural stone arch (Badlands) and treehouse (Ancient Forest). Ben can swap any of them. 1.26 has designs for them: `landmark` in `src/world/kit/landmarks.ts`. Smoke, turning sails and big lights come in 1.47.

Samuel's decision, 2 January 2027: build this before he plays 1.7. If that changes how collapsing works, check that these still stand up.

How it works: `src/world/places.ts` chooses where each one goes from the seed and makes it, `src/world/kit/` has the designs, and `convert.ts` in there turns a design into game blocks, with something similar standing in for what isn't built yet. They're made in the background before anyone can see them. Enemy bases (1.48) and villages (1.49) use the same parts.

### 1.23 Storms: how they look and sound

- Status: Ready to play, 2027-01-02
- Area: Art and sound
- Needs: 1.13, 1.17, 1.18
- Try: Play for 20 minutes or so and wait for one. Is it dark and wild enough, and does it come too often or not often enough?

Ben's request, 1 January 2027. Follow stage 1 of "Storms" in DESIGN.md: dark clouds, rain, blizzards, dust storms and distant thunder, different in each biome, with a warning as the sky darkens. Looks and sound only: nothing about the rules changes, and nothing is ever damaged. Work out when storms come in plain functions, from the seed and the world's clock. Measure it against "No strobing", and keep it running smoothly.

From 1.38: turn up `wind` in `src/data/tuning.json`, or pass a higher number to `setWind`, for the gusts. Cap how far leaves move, or someone beside a tree sees inside them: at 3, they move about as far as the player's eye is from the block.

### 1.24 Forgiving jumps

- Status: Done, 2027-01-01
- Area: Players
- Needs: 1.1
- Try: Run off ledges and press Space a little late, then tap Space just before you land. Does jumping feel fairer, and do you ever get a jump you didn't ask for?

Samuel's request, 1 January 2027. Follow "How it should feel" in DESIGN.md. `movePlayer` in `src/players/player.ts` only allows a jump on the exact step the player is on the ground. Allow it for about 0.1 seconds after stepping off a ledge, and remember a tap for about 0.12 seconds before landing. Put both numbers in `src/data/tuning.json`. Never allow two jumps in the air, and keep holding Space working as it does now.

### 1.25 A ruined tower at the start

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.14
- Try: Start a new world. Walk to the ruined tower, hit the post that holds up its floor until it breaks, and step back. Is it clear why the floor came down? Then start another world and just stand beside the tower for a while: after 15 seconds the post creaks and drops a little dust. If you can, watch someone who hasn't played before, and don't tell them anything.

Samuel's request, 1 January 2027. Ben agreed the same day. Follow "Show, don't tell" in DESIGN.md. A small, half-ruined tower close to where players start, in every world, with one post clearly holding up its floor. Make it from the kit in 1.14. No text and no arrows. The post creaks and drops a little dust when a player stays nearby without touching it. Check it with someone who hasn't played before, if you can.

Samuel's decision, 2 January 2027: build this before he plays 1.7. If that changes how collapsing works, check that these still stand up.

How it works: `src/world/kit/ruin.ts` is the design, and `places.ts` puts it 21 to 33 blocks from the start, on the most level ground that can be seen from there. If there's water all round, it stands on a bank of its own. New players start with it in view. The hint is `src/players/nudge.ts`, with its times in `tuning.json`, and a tick box in the settings turns it off. Practice dummies keep 8 blocks away from it. In worlds from before this, the tower appears over whatever was built there, and the blocks players placed stay. Standing under the floor costs up to 17 of 20 health, so nobody at full health dies of their first lesson.

### 1.26 Concepts: small landmarks

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.14
- Try: On your phone, open https://sniper2580sam.github.io/tower-builder/concepts/bases/?view=landmark and press "Build another" a few times on each. Which ones would make you change direction to go and look? Say what to change, or swap any of them for another idea from "Small landmarks" in DESIGN.md.

Design the ten landmarks listed in 1.22, made from the kit in `concepts/bases/` and added to its page. Each needs something tall or easy to recognise from about 110 blocks away, comes out a little different from each seed, uses its biome's materials, and stands up under the collapse rule. Every design is our own. It doesn't change the game.

### 1.27 Fix: too much flashing up close

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.18
- Try: Knock down a tall wall full of windows from close by, then set off a long row of TNT. Does it still feel exciting, and is anything uncomfortable to look at? Anyone sensitive to flashing should tick "Reduce effects" first.

Found by the playtester in 1.18, and there before it. With "Reduce effects" off, some things up close go over the limit in "No strobing" in DESIGN.md, which is under 25% of the screen. A tall wall full of windows falling 4 to 6 blocks away reaches about 57 to 67%, and a row of TNT 4 blocks away on snow about 42 to 50%. A plain stone wall 4 blocks away is right at the limit. Bring them under it without making collapses dull. "Reduce effects" already handles these, so look at what it does first. Then update the notes in DESIGN.md.

### 1.28 Crouch, and a clearer sprint

- Status: Done, 2027-01-01
- Area: Players
- Needs: 1.1
- Try: Hold C and walk to the edge of something high, then build outwards from it. Then sprint across open ground. Does crouching feel safe, and does sprinting feel fast?

Ben's request, 1 January 2027. Hold C to crouch: slower, lower, and you can't walk off an edge, so building along the top of a wall is safe. Not Ctrl, because Ctrl and W together close the browser tab. Players can't stand up where there isn't room. Sprint (Shift) already works: make it clearer that you're sprinting, in a way that respects "Reduce effects".

### 1.29 Choose your own keys

- Status: Done, 2027-01-01
- Area: Players
- Needs: 1.13
- Try: Open Settings and change a few keys, then play with them. Is it clear what to do, and do your keys still work after closing and opening the game again?

Ben's request, 1 January 2027. A settings page, opened from the start and pause screen, where players change the key for each action and go back to the usual ones. Remembered on that computer, like "Reduce effects". Two actions can't share a key. Esc, the browser's own shortcuts and Ctrl can't be chosen, because they pause the game or close the tab. The key list and the hotbar show the keys really in use. The mouse stays as it is for now. Keep the key rules in plain functions.

### 1.30 Fix: the game stops for a moment when something huge falls

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.5
- Try: Build something big and top-heavy, with floors, then blow out a whole storey halfway up with TNT. Does it all come down without the game stopping for a moment?

Found by the playtester in 1.15, and there before it. When a very large castle fell, one step of the collapse rules took 2.4 seconds on a slow machine with no graphics card. Measure it, then share the work out over several steps or make it cheaper, without changing what falls.

Measured on a slow machine, 2 January 2027, with a keep of 30,000 blocks cut at half its height: the worst step went from 92 to 21 milliseconds, and from 141 to 35 with iron walls. The same blocks fall. Three things did it: reading the world a chunk at a time, looking only near new gaps instead of at everything already falling, and working out at most about 200 columns of smashed blocks in a step.

### 1.31 Fix: a few things may still flash too much

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.27
- Try: Set off a row of TNT on snow with `?start=frostlands` on the end of the address, and knock down a wall with long gaps across it. Does it still feel exciting, with the view held steady, and is anything uncomfortable to look at? Anyone sensitive to flashing should tick "Reduce effects" first, and stay well back from tall wooden buildings with open floors until 1.39 is done.

Found by the playtesters in 1.16 and 3.11, and on `main` before them. A row of TNT going off about 4 blocks away on snow measured 27% and 33% of the worst part of the screen. The limit is 25%: see "No strobing" in DESIGN.md. 1.27 measured long rows on sand and grass, which are fine. Measure it a few times first, because the two figures might be chance. A falling stone wall with wide-open rows is further over, at 56 to 60% from 4 blocks away, and one with windows in the Frostlands is about 27%.

### 1.32 Sunbeams, glow, reflections and quality settings

- Status: To do
- Area: Art and sound
- Needs: 1.17

Split from 1.17. Follow "Light" in DESIGN.md. Sunbeams through windows and dust, a soft glow around bright things, shadows that reach further and water that reflects the sky. Low, medium and high settings, and work with the setting in 1.13 that reduces effects.

### 1.33 TNT does less to tougher blocks

- Status: Ready to play, 2027-01-01
- Area: Players
- Needs: 1.6, 3.11
- Try: Build the same wall from wood, stone and iron, each one block thick, and set off one TNT against each. Then try stone three thick, which needs two. Is blowing your way in still fun, and does a strong wall now feel worth building?

Found by Ben playing 1.6, 2 January 2027. The timing is perfect, but TNT is too strong: "we'll be able to raid fortified bases too quickly with minimal effort". It destroys everything built within four blocks, whatever it's made of, because `goOff` in `src/players/tnt.ts` never looks at `toughness`. Keep wood as it is now, make stone stand up to it considerably better, and iron better again. Work it out from `toughness` in `src/data/materials.json`, so new materials get it without extra work. Logs and leaves have no `toughness`: keep them as they are now. Nothing breaks from further away than wood does. Starting points: wood within 4 blocks, stone within about 2, and iron only when it's right beside the TNT. Keep the fuse and the hole in the ground as they are. Then measure how much TNT it takes to get through a wood, a stone and an iron-braced wall, and what comes down afterwards, because a small hole low down can still drop a whole wall. Write the numbers in the pull request. Samuel agreed on 2 January 2027.

### 1.34 Mouse speed and field of view sliders

- Status: Ready to play, 2027-01-01
- Area: Players
- Needs: 1.29
- Try: Open Settings and find the mouse speed and view that suit you. Is anything you'd want outside the ends of the sliders?

Ben's request, 2 January 2027. Two sliders in Settings: how fast the mouse turns the view, and how wide the view is. Show the number, change the view straight away, remember both on that computer, and have a way back to the usual values. Today's values stay the usual ones. Sprinting still widens the view from wherever it's set, and "Reduce effects" still stops that. Check the sky, the haze and the held weapons at both ends of the slider.

### 1.35 Tougher blocks take longer to break

- Status: Ready to play, 2027-01-01
- Area: Players
- Needs: 1.4
- Try: Chop down a tree, then dig into a hill, clicking and holding. Do the numbers feel right, or does stone get boring?

Found by Ben playing 1.4, 2 January 2027: "single click digging and chopping of trees is a bit meh, the tougher the block the more hits it should take". Everything breaks in one click now. Soft ground goes quickly, then wood and logs, then stone, then iron. Show cracks growing on the block, with a sound and some chips for each hit. Holding the button keeps hitting. Use a separate number for digging in `src/data/materials.json`, which is in Samuel's area. Don't give ground or logs a `toughness`: `src/world/falling.ts` uses it, so falling blocks would start smashing them. Raiders (2.3) also break blocks bit by bit, with cracks, so share that once it's merged. Samuel agreed on 2 January 2027. Keep big digs bearable: nobody has better tools yet. Leave room for tools to speed it up, but don't add any, because which tool is for what is still under "To decide". The wait before putting a block back must still stop strobing.

### 1.36 Life on the sea bed

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.8
- Try: Swim to the bottom of the nearest lake, then look for a reef with `?start=coast` and under the ice with `?start=frostlands`. Cut some kelp halfway up. Does it feel alive, is anything too crowded or too empty, and does it run smoothly?

Found by Ben while swimming, 2 January 2027: it's "a barren wasteland". Follow "Under the sea" in DESIGN.md. A first step that only changes how it looks: seaweed, kelp, coral, shells, rocks and patches of sand, different in warm and cold seas and deep and shallow water, and worked out from the seed. Nothing that moves yet. Keep it running smoothly, and check that plants under water don't leave pockets of air.

Where it's at: built on branch `1.36-sea-bed`, with its recording. The second agent passed everything except flicker beside thick coral. That's fixed (48% down to 19%), and it only needs to confirm that.

### 1.37 Wilder TNT

- Status: Done, 2027-01-02
- Area: Players
- Needs: 1.33
- Try: Light a row of TNT, then a pile of it on a hill. Do the holes look natural now, and is it fun watching lit TNT get thrown about?

Ben's request after playing 1.6, 2 January 2027, and Samuel agreed the same day. Two parts, and they can be two pull requests:

- **Rougher holes.** A blast leaves a perfectly round hole, which "looks too uniform". Make the edge ragged and a little different each time.
- **Lit TNT moves.** Once lit, it stops being a fixed block and becomes a loose object, so an earlier blast throws it before it goes off, "creating more chaos". It falls, bounces a little and stops against walls. It goes off when its fuse runs out, not when it lands, which replaces "Lit TNT that falls goes off where it lands" in DESIGN.md. That's Claude's reading of Ben's request, so check it with him when he plays it. TNT set off by another blast goes off within 0.26 seconds now, too soon to travel far, so give it a longer, slightly varied fuse. Starting point: 0.5 to 1 second, in `src/data/tuning.json`. Whatever it was holding up loses its support when it's lit.

Ben played it again on 2 January 2027: "TNT explosions are still creating perfect holes there's no randomness to the explosions at all. Also dirt should be less blast tolerant than stone etc." So a blast digs further into dirt, sand and snow than into rock. Both are 2.3 blocks now (`blastDigs`).

Work out the differences from the place and the world's seed, not `Math.random`, so that every player in stage 3 sees the same blast. Keep the size of a blast about the same, so players can still judge a safe distance. Hitting lit TNT still puts it out, and something heavy landing on it still sets it off. `createTnt` needs the world's seed passed in. Loose TNT isn't a block, so make sure a save (1.15) doesn't lose it. A row no longer goes off in a neat wave, so once 1.31 is in, measure it again against "No strobing" in DESIGN.md, and keep it running smoothly with many lit at once.

### 1.38 Grass and trees that move in the wind

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.11
- Try: Stand in a field near some trees for a bit. Does it make the map feel more alive, and should the wind be stronger or calmer?

Ben's request, 2 January 2027: the map "feels like it needs life". Grass, flowers and leaves sway gently, in slow gusts that roll across the land. Looks only: nothing about the rules changes, and blocks are still broken and placed where they really are. "Reduce effects" stops it. Measure it against "No strobing", and keep it running smoothly in a forest. Make the wind's strength something storms (1.23) can turn up later.

### 1.39 Fix: tall open buildings flash as they fall

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.31
- Try: Build something tall with open floors and bring it down with TNT. Does it still look like a proper collapse?

Found by the playtester in 1.31, and on `main` before it. A tall building with open storeys, such as oak floors with three open blocks between them and posts every eight blocks, flickers far too much when it falls about 4 blocks away: 82 to 91% of the worst part of the screen on grass, when it's 20 or more blocks tall and 5 deep. 16 tall measured 10%, posts every five blocks 8%, and effects reduced 0%. It gets through every rule in `fillWindows` in `src/render/columns.ts`: the gap is over `LOW`, the posts are further apart than `WIDEST`, and the building is thicker than `THIN`. Stone walls three or more blocks thick with gaps three high are just over too, at about 26%. Filling real storeys with wood could look wrong, so look at other ways as well, such as calming only the edges of the floors facing the player. The limit is 25%: see "No strobing" in DESIGN.md. Measure it on snow and sand too. It matters more once players raid tall bases.

### 1.40 Fix: reloading the page is a way out of trouble

- Status: Ready to play, 2027-01-02
- Area: Core
- Needs: 1.15
- Try: Place the Heartstone, press G, and let the raiders hurt you and it. Then reload the page. Your health, the Heartstone's and the raiders should all be as you left them. Try it again while you're down: does the wait carry on? Then jump off something high and reload before you land: the fall should still hurt.

Found by the playtester in 1.15, 2 January 2027. Reloading skips the 10 second wait after going down, and gives back full health. It also ends a raid and mends the Heartstone. Save the player's health and any wait that's left, how much of the Heartstone is left, and the raiders and where they are, with a new save version, and keep old saves opening. Remember the chosen shape too: it goes back to a full block after a reload, although the chosen block is kept.

### 1.41 Fix: TNT at your feet on snow flashes too much

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 1.31
- Try: Stand beside some TNT when it goes off. Does the smoke feel right, or does it hide too much?

Found by the playtester in 2.13, and on `main` before it. Three TNT going off beside the player on snow by day measured 27 to 78% of the worst part of the screen, depending on which way they were thrown. At night it was 13 to 14%. The player is thrown about, so white snow, dark dirt and sky swap places quickly. The limit is 25%: see "No strobing" in DESIGN.md. Try one TNT as well, and sand. Letting the view follow gently, as it already does for longer chains, may be enough.

While there: in a small window, the words under the Heartstone wrap onto two lines and change with every waggle of the mouse. Steady them the way `src/render/steady.ts` steadies the see-through copy.

### 1.42 See further, with a slider

- Status: Ready to play, 2027-01-02
- Area: Art and sound
- Needs: 1.34
- Try: Climb a hill and move the 'See how far' slider in the settings. Is the usual distance right? Does the game stay smooth at the furthest?

Ben's request after playing, 2 January 2027: "Can we extend the fog a bit further out when on land so we can see a bit further, can we get this on an adjustable slider". Everything fades into the sky at 128 blocks now (`viewDistance` in `src/data/tuning.json`, in chunks). Add a slider beside the other two in the settings, remembered on that computer, and make the usual distance a bit further if the game stays smooth. Measure how long frames take and how much memory it uses at each end of the slider. Under water stays as it is.

### 1.43 Water that flows

- Status: To do
- Area: World
- Needs: 1.8

Ben's request after playing, 2 January 2027: "Problably need to add some water mechanics here too - can you copy minecraft's water mechanic for simplicity". Dig beside a lake now and the water stands there like a wall. Starting point, the same rules as Minecraft: water falls straight down, spreads up to seven blocks sideways over flat ground, getting shallower, goes towards the nearest drop first, and dries up when it's cut off from its source. The sea, lakes and rivers never run out. Work out what this means for moats, which could now be filled or drained, for raiders who cross them, for TNT beside water, for swimming and for saving. Only a limited number of blocks should change each step, so that a flood never slows the game down. This replaces "Water is still at first" in DESIGN.md. *(details proposed)*

### 1.44 Giant trees, and a thicker Ancient Forest

- Status: To do
- Area: World
- Needs: 1.8, 1.30

Ben's request, 2 January 2027: "can we add a few ginourmous trees or an extra biome that's ultra dense with vegetation. the big trees can act like a land mark. think the big tree in the avatar movies - or close to that scale". Starting point: instead of a seventh biome, make the Ancient Forest the overgrown one, with more trees, ferns, hanging vines and undergrowth, and keep its clearings to build in. A few giant trees grow there, and very rarely one stands alone elsewhere. The world is 128 blocks tall and the ground is at about 60, so a giant can be 50 to 60 blocks high, with a trunk 8 to 10 across, roots to walk under, and a crown about 50 across with branches wide enough to build on. Something must show that it's there from far beyond the fog, or it's no use as a landmark. Nobody should be able to bring one down by accident, and a giant that does fall mustn't stop the game: see 1.30. Trees reach into the next chunk, so look at the limit at the top of `src/world/trees.ts`. *(details proposed)*

### 1.45 A compass

- Status: Ready to play, 2027-01-02
- Area: Art and sound
- Needs: 2.1
- Try: Place the Heartstone, walk well away from it, then use the compass to find your way home. Is it easy to read, and does it get in the way?

Ben's request, 2 January 2027: "Can we add a togglable compass at the top so we can help keep track of where we are?" A slim strip along the top of the screen that slides as the player turns, with N, E, S and W. It also marks the way home to the Heartstone and how far it is. A switch in the settings turns it off, and the game remembers it on that computer. Ben chose markers first and a map later: 3.16 is the map. It must still be readable over snow, at night and in a storm, and mustn't cover the Heartstone's warning. *(the Heartstone marker is proposed)*

### 1.46 Mock-ups: land with softer edges

- Status: Ready to play, 2027-01-02
- Area: Art and sound
- Needs: 1.11
- Try: Look at the pictures. Is the slightly softer hill, the last one, how you want the land to look?

Ben's question, 2 January 2027: "how hard would it be to smooth the terrain so it feels less minecrafty - similar to enshrouded, still grid world but smoothed off terrain edges etc." Make pictures of two versions in the real game, for the brothers to choose from, without changing the game yet:

1. **Soft edges.** The land is still steps, with its corners and lips rounded and worn. Only how it looks changes.
2. **Real slopes.** Steps one block high become ramps that people walk up without jumping, and cliffs stay cliffs. This changes walking, raiders' ways, digging, building on a slope, water and saving.

What players build stays square in these pictures: softer buildings are 1.50. Fully smooth land like Enshrouded would mean rewriting digging, collapses, light and land generation, so it isn't one of the choices. Ben chose a blocky look before, so this is a change of mind to settle first.

### 1.47 Smoke, turning sails and lit beacons

- Status: To do
- Area: Art and sound
- Needs: 1.22

Landmarks stand still for now. Add a thin line of smoke to campfires and chimneys that can be seen from as far as the haze allows, turn the windmill's sails, and light the lighthouse and the signal beacon at night. Follow "No strobing" in DESIGN.md: sails crossing the sun and a turning light can both flash.

### 1.48 Enemy bases in the world, empty for now

- Status: To do
- Area: World
- Needs: 1.22

Raids come first: build 2.4, 2.6 and 2.7 before this. (Samuel's decision, 2 January 2027)

Samuel's request, 2 January 2027: put all the buildings into the world now, with placeholders for what's missing. Camps, outposts, forts and citadels from `grow` in `src/world/kit/grow.ts`, placed by the rules under "Wild land and enemy bases" in DESIGN.md, with nobody in them. Landmarks keep clear of them. Doors stand open, and ladders, beds and banners are scenery. They must stand up under the collapse rule on real ground, and be made in the background, because a big one takes a few seconds. 3.6 adds the banner core and defenders, and the ground that can't be dug.

Samuel's idea, 2 January 2027: clans could hold these bases too, for more variety when attacking. If Ben likes it, each base gets a clan when it's made, which sets its banner, roof, setting and defences here, and who guards it in 3.6. It's in "Clans in enemy bases" in DESIGN.md. Ben is asked in "Questions for the brothers", so check his answer before building this.

### 1.49 Villages in the world, empty for now

- Status: To do
- Area: World
- Needs: 1.22

Raids come first: build 2.4, 2.6 and 2.7 before this. (Samuel's decision, 2 January 2027)

Samuel's request, 2 January 2027, with 1.48. Villages with nobody in them, placed by the rules under "Villages" in DESIGN.md. There's only one village design so far, `BASES.village` in `concepts/bases/examples.ts`, so it needs to come out different from each seed first, as the enemy bases do. People, trade and jobs come later.

### 1.50 Mock-ups: softer buildings

- Status: Ready to play, 2027-01-02
- Area: Art and sound
- Needs: 1.14
- Try: Look at the third picture in each set. Are buildings this soft worth trying in the game?

Ben's request, 2 January 2027: "Can we adjust the prefabs slightly so they're a bit less minecrafty.. as with the rounded landscapes, just smoothing off this blocks so it feels more cohesive and genuinely unique not a minecraft knock off". Make before and after pictures of the designs in 1.14, without changing the game: worn, rounded edges on stone and timber, and roofs drawn as real slopes instead of steps. It would be for every block, because a prefab turns into ordinary blocks once it's placed. The grid, the shapes' names and the collapse rules stay as they are. Goes with 1.46, so the land and the buildings match.

### 1.51 Softer edges on the land

- Status: Ready to play, 2027-01-02
- Area: Art and sound
- Needs: 1.46
- Try: Walk up some hills, dig a few holes and look at the shore. Is this the right amount of soft, and does the game still run smoothly?

Both brothers chose soft edges on 2 January 2027, and Ben wants them "a slightly softer edge without full slope": the last picture in `public/built/1.46/`, which used a roundness of 0.6 in the rough code on `1.46-mockup-code`. Only how the land is drawn changes. Walking, digging, water, raiders and collapses stay on the grid, and so does the outline round the block you point at. The rough code draws far too much to ship: only round what's close and has an edge, leave flat ground as it is, and measure the time and memory at each "See how far" setting. The edge mustn't crawl or pop as you walk up to it, and there must be no gaps between chunks or beside buildings.

### 1.52 Softer buildings

- Status: In progress, Ben, 2027-01-02
- Area: Art and sound
- Needs: 1.50, 1.51

Ben chose the softest version in `public/built/1.50/` on 2 January 2027: "we'll see how that goes". Samuel agreed the same day, and Ben's Claude builds it after the land (1.51). Sloped roofs, rounded towers and arches, and worn edges on stone and timber, for every block that's built. Only how blocks are drawn changes: the grid, the shapes, aiming, placing and the collapse rules stay as they are. Use what 1.51 builds, so the land and the buildings match. The rough code on `1.50-mockup-code` draws about 25 times too much, and leaves small tears round some windows and in snow. Cracks, falling pieces and the see-through copy while placing have to match.

### 1.53 Concepts: doors, windows and gatehouses

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.14
- Try: On your phone, open https://sniper2580sam.github.io/tower-builder/concepts/doors/ and look through the ideas. Ben, which doors, gatehouses and windows do you want, by number, and what would you change?

Samuel's request, 2 January 2027: "Maybe we should do doors and windows. Can we do some more complex ones as well, so we can do things like gate houses, or windows that have curves in them where it fill in the space around it with the blocks next to it or similar." He isn't sure how that could look, so draft what the different things could look like, for both brothers to review before anything is built.

This item only makes concepts for the brothers to look at and choose from, in `concepts/doors/`. It doesn't change the game. The chosen ones go in with 3.13 (doors), 3.19 (windows) and 3.20 (gatehouses), which wait for Ben's picks. Samuel's are in DESIGN.md, under "Block shapes" and "Prefab buildings".

## Stage 1, step 2: raiders

### 2.1 Place the Heartstone

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.6
- Try: Press H to take out the Heartstone, find a spot you'd like to build a base on, and right click to place it. Try some bad spots too: under a tree, on a pillar, on a tiny island. Then try to dig the ground beside it. Does it feel like the heart of a base, and do the rules make sense without being told?

Open ground with clear sky only. Not underground, on a pillar or cut off by water.

Samuel's decision, 1 January 2027: build this before the 1.7 playtest. If the playtest changes how collapsing works, check this again afterwards.

### 2.2 Health, sword and bow

- Status: Ready to play, 2027-01-01
- Area: Players
- Needs: 1.6
- Try: Fight the dummies with the sword (Q) and the bow (E). Do hits feel heavy, and is the bow easy to aim? Then jump off something five or more blocks high, and stand near TNT. Do you lose too much health, or too little?

Ben's decision, 1 January 2027: build this before the 1.7 playtest, so raiders (2.3) have something to fight.

Minecraft-simple combat, kept separate so blocking and dodging can be added later. Falling blocks hurt whoever they land on: `pieces` in `src/world/falling.ts` has them, and until now they pass straight through players. Health slowly returns out of combat. Hits need to feel heavy: see "How it should feel" in DESIGN.md.

### 2.3 Raiders that reach the base

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 2.1
- Try: Press H and place the Heartstone, build something round it, then press G to send five raiders. First watch how they get in, then build again and fight them with the sword (Q) and bow (E). Can you see and hear each swing coming in time to step back? Did they get in where you expected, and did your walls buy you enough time?

Enemies walk to the Heartstone and break through whatever blocks the way. They never dig terrain. Test them against unusual bases. They wind up for about half a second before each swing, shown by movement and sound.

"How raiders behave" in DESIGN.md has the details. `src/world/ways.ts` finds the way, and `src/world/raiders.ts` does the rest. Ben's figures moved from `concepts/people/` to `src/render/people/` so the game and the designs share them.

Samuel's decision, 1 January 2027: build this before the 1.7 playtest. If the playtest changes how collapsing works, check this again afterwards.

### 2.4 Sappers

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 2.3
- Try: Press H and place the Heartstone, wall it in completely with stone, then press G. Watch for the short one with the red crate on its back. First let it get on with it and see what comes down. Then build again and try to stop it: shoot it while it kneels, or run up and hit the TNT to put it out. Is that exciting or too hard, and is three lots of TNT too many?

Carry TNT to supports and bring walls down. "Sappers" under "How raiders behave" in DESIGN.md has the details, and `src/world/sapping.ts` chooses where the TNT goes.

### 2.5 Ballista

- Status: Ready to play, 2027-01-02
- Area: Players
- Needs: 2.3
- Try: Put a ballista on a wall near the Heartstone and press G. Watch it by itself, then right click it and take over. Is it worth manning, or too strong?

Fires slowly alone, and much better when a player aims it.

### 2.6 A full raid from a button

- Status: Ready to play, 2027-01-02
- Area: Core
- Needs: 2.2, 2.4, 2.5
- Try: Press H and place the Heartstone, build walls round it, add a ballista or two, then press G. You have a minute before the first of three waves, or press G again to bring them now. Hold out to the end, then try again with a weaker base and lose. Is a minute the right time to get ready, do three waves feel like a real attack, and can you tell where to look?

Warning, attack, then a win or a loss. Players respawn at the Heartstone after 4 seconds, which Ben and Samuel chose after trying 10. "The raid button" in DESIGN.md has the details.

G used to send five raiders straight away. Older items that say "press G" still work: press it twice.

### 2.7 Playtest: can raiders beat any base?

- Status: To do
- Area: Playtest
- Needs: 2.6

Passes if attackers can reach and break into a base built anywhere reasonable.

Ben plays this one, because Samuel has no PC at the moment (2 January 2027). Put the Heartstone down with H, build round it, then press G. Things to look for:

- **Getting in:** can raiders break into any sensible base, including one with a moat, on a hill, or built solid?
- **Too easy?** Eight ballistas won easily in a test.
- **Sappers:** are three lots of TNT each too many?
- **Warning:** is a minute enough, and can you tell where to look?

### 2.8 Better hands, sword and bow

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 2.2
- Try: Hold the left button with the sword against a dummy, then shoot the far one with the bow. Do the swings feel like one fight instead of the same cut over and over, and do the hands look right?

Found by Ben playing 2.2, 2 January 2027. The sword and bow look like toys: make them bigger on screen and more realistic in shape. The hand looks awful: it's a row of round lumps, so give it a proper fist with fingers and a thumb that grips. The bowstring goes through the hand and arm: nothing may pass through anything else, at rest or drawn. The sword swing needs more movement, so it looks like a real cut. Keep what 2.2 worked out: the blade sticks for a moment when it lands, and the sword doesn't cross the view both ways, because that flickers. Measure it against "No strobing", don't let it hide what the player is aiming at, and check it at both ends of the field of view if 1.34 is in. Everything is in `src/render/fight.ts`.

Samuel said much the same on 2 January 2027: the attacks look clunky, and he'd like them as natural as in other games. He's happy for Ben's Claude to do this. What his Claude found:

- **Why it looks stiff now:** every swing is the same cut from the same place, the arm is one straight piece, and nothing else on screen moves.
- **Chain the swings,** as Valheim and Vermintide 2 do. For example right to left, then back left to right from where the first one ended, then an overhead chop. Start again after a pause.
- **Use the whole body,** as Chivalry 2 does: bend the elbow, move the shoulder, and lean the view a degree or two into the cut. "Reduce effects" keeps the view still.
- **No wind-up for players.** Diablo 3 left it out so that attacks answer at once. Put the weight into the follow-through instead.
- **Let the weapon lag** a little behind when the player turns quickly, and settle, as in Vermintide 2.

Keep the swing separate from the sword's shape, because more weapons are coming: see 2.14 to 2.17.

### 2.9 A blue Heartstone while placing it

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 2.1
- Try: Press H and look around. Can you tell at a glance where the Heartstone can go, on grass, sand and snow?

Found by Ben playing 2.1, 2 January 2027. The see-through copy is red, so a good spot looks like a bad one. Ben asked for green or blue. Blue is Claude's pick from the two, because green gets lost on grass. It still turns grey and says why where it can't go. Once placed, the Heartstone keeps its warm red. Everything is in `src/render/heartstone.ts`.

### 2.10 The Heartstone needs flat ground

- Status: Done, 2027-01-02
- Area: World
- Needs: 2.1
- Try: Press H on hilly land and point at the edge of a step. The see-through copy should move to level ground close by. Does it go where you'd want it, and does the base look better for it?

Ben's request after playing 2.1, 2 January 2027, and Samuel agreed the same day. It can go on the edge of a step now, which looks wrong. Starting point: the 3 by 3 blocks under and around it must be level, and the message says so when they aren't. Check how often that refuses a fair spot in each biome, especially the Highlands, because players can build where they choose. They can dig bumps away, but can't fill dips with natural ground.

Measured in three worlds, 2 January 2027: refusing every uneven place would have turned away over half the Highlands and about two fifths of the Coast, Frostlands and Badlands. Moving to the nearest level place brings that down to 26% of the Highlands, and 4 to 12% elsewhere, if the player is standing where they can see it.

### 2.11 Blocks that burn and blocks that don't

- Status: To do
- Area: World
- Needs: 1.7, 1.33

Ben's request, 2 January 2027, and Samuel agreed the same day. Wood already "burns" in section 3 of DESIGN.md, but nothing does in the game. Wood, leaves, hay and thatch catch fire. Stone, iron, glass and tiles don't, and stop it spreading. Thatch and tiles arrive in 3.13, and hay in 3.14. "Storms" in DESIGN.md already says rain puts fires out. When a burnt block goes, whatever it held up falls. Ask the brothers before building: what starts a fire, how fast it spreads, and what puts it out. It must always burn out or be easy to stop, so one spark can't take a whole base. Fire flickers, so measure it against "No strobing", and keep it running smoothly in a forest.

### 2.12 Holding your breath

- Status: Ready to play, 2027-01-01
- Area: Players
- Needs: 2.2
- Try: Swim down to the sea bed and stay there. Is 15 seconds long enough to look around, and do you notice the bubbles before it's too late?

Ben's request, 2 January 2027. Follow "Under the sea" in DESIGN.md. A row of bubbles shows above the health bar while the player's head is under water. They pop one by one, then health drains until the player comes up. Air comes back quickly at the surface. Starting point: 15 seconds of air. Put the numbers in `src/data/tuning.json`, and make the most air a player can have something that gear can raise later.

### 2.13 A death that feels like something

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 2.2
- Try: Jump off something tall, then stand by some TNT, then let a raider win. Does going down feel like something, and is ten seconds too long now?

Found by Ben playing 2.2, 2 January 2027: the death notice is "a bit anticlimactic". Now the view drops to the ground at once, the hands vanish and the edges darken, with a small box that says "You're down. Back up in 7". Make going down a moment: for example, the view tips over and sinks, the colour drains away, the sound goes dull, and larger words say what got you, such as a fall, TNT or falling stone. Coming back should feel like something too. Keep the 10 seconds and the countdown. The game doesn't record what hurt the player yet: `createDangers` in `src/players/health.ts` adds blasts and falling blocks into one number, so that needs a small change to the rules, with a test. Fade gently, with no red flash: see "No strobing" in DESIGN.md. "Reduce effects" keeps the view still.

### 2.14 Damage types, and the spear

- Status: Ready to play, 2027-01-02
- Area: Players
- Needs: 2.3, 2.8
- Try: Press G for raiders, then fight one in mail with the sword and another with the spear (V). Does it feel worth changing weapons?

Samuel's request, 2 January 2027, and Ben agreed the same day. Follow "Weapons" in DESIGN.md. Cutting, piercing and blunt damage, and what each raider wears deciding how much it hurts, in plain functions with tests. Then the first new weapon: a spear with a long thrust that goes through fences, bars and arrow slits, as arrows already do. Ask both brothers about the numbers after they've played it.

### 2.15 Battle axe

- Status: In progress, Ben, 2027-01-02
- Area: Players
- Needs: 2.14

Samuel's request, 2 January 2027, and Ben agreed the same day. Slower than the sword, with heavy chops. Good against shields, once anyone can block with one.

### 2.16 War hammer

- Status: To do
- Area: Players
- Needs: 2.14

Samuel's request, 2 January 2027, and Ben agreed the same day. The slowest: an overhead smash that knocks people back, including off walls. The only weapon that can crack stone *(proposed)*, but much more slowly than a pickaxe (Ben's decision, 2 January 2027). See 1.35 and 3.15.

### 2.17 Crossbow

- Status: To do
- Area: Players
- Needs: 2.14

Samuel's request, 2 January 2027, and Ben agreed the same day. A flat, hard shot, then a slow reload that players can see and hear.

### 2.18 Fix: the see-through Heartstone can flash

- Status: Ready to play, 2027-01-01
- Area: Art and sound
- Needs: 2.9
- Try: Take out the Heartstone and move it around. Does it still keep up with you?

Found by the playtester in 2.9, and in 2.1 before it. Waggling the mouse across the edge of a block at your feet, about five times a second, while holding the Heartstone makes the copy jump back and forth: 59 to 72% of the worst part of the screen flashes, and the limit in "No strobing" is 25%. Ordinary movement is fine. One idea is to ease the copy's colour and place over about a fifth of a second. Check that it still feels quick to aim. Everything is in `src/render/heartstone.ts`.

Since 2 January 2027 the limit is 75% (see DESIGN.md), and the figures here are under it. Ask Samuel whether it still needs fixing.

### 2.19 Fix: raiders get in too fast and hit too hard

- Status: Done, 2027-01-02
- Area: Players
- Needs: 2.3
- Try: Place the Heartstone, build a closed wall round it and press G. Do the raiders take long enough to get in, do three sword hits feel right, and is 4 seconds right for getting back up?

Found by Ben playing 2.3, 2 January 2027: "they destroy a small step then get immediately in, swords barely hurt them yet they insta break wood, 4-5 hit iron", and "I also got killed after only 3 hits". One blow does 6 damage, which is all that wood can take. Make their axes much weaker against walls, the sword and bow stronger against them, and their hits on players lighter. Check how long five of them take to get through one thickness of each material, and that they still get in everywhere in the end. Also make getting back up quicker: Ben asked for 3 to 5 seconds instead of 10. The numbers are in `src/data/tuning.json`.

### 2.20 Damage that stays, and tougher blocks

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.6, 2.19, 3.17
- Try: On a stone floor, build a wall of stone, one of fortified stone and one of iron, then blow up TNT against each, one at a time. Do they feel tough enough?

Ben's request after playing, 2 January 2027: "the durability of the more developed/harder blocks needs to be tougher too, its still a bit light. even if the blast radius is the same but blocks slowly deteriorate with each blast and instead of resetting they stay at that durability unless repaired". A blast now either destroys a block or leaves it untouched. Instead, every built block within the blast radius takes damage, more the closer it is, and the damage adds up and stays. Starting point: one TNT right beside it still breaks stone, fortified stone takes two and iron three. The cracks show how much is left. The damage is kept in `src/world/falling.ts` already, for landings and raiders' axes, and is saved. Check 1.7's collapses still feel the same, because toughness also decides what a landing smashes.

Samuel agreed on 2 January 2027 that Ben's Claude builds this.

### 2.21 A builder's hammer

- Status: Ready to play, 2027-01-02
- Area: Players
- Needs: 2.20
- Try: Blow up TNT beside an iron wall, then mend it with the hammer. Then take a wall of yours down with it. Is it quick enough, and is T a good key?

Ben's request, 2 January 2027: a way to take out a misplaced block without TNT once hard blocks can't be broken by hand, and a way to repair damage. One hammer does both: one button mends a cracked block, and the other takes down a block that players placed, quickly, whatever it's made of. It does nothing to the land, or to anything players didn't place, so it's no use for breaking into a fort. Free for now, until materials (3.1). This is the repair hammer under "Maintenance and repair" in DESIGN.md. Rebuilding from a blueprint comes later. *(details proposed)*

### 2.22 Bare hands are slow

- Status: Ready to play, 2027-01-02
- Area: Players
- Needs: 1.35, 2.21
- Try: Dig down through grass into rock, cut a tree, then try to break an iron block by hand. Is it slow enough to make you want tools, without being boring?

Found by Ben playing 1.35, 2 January 2027: breaking stone and wood without a tool "feels too quick. defeats the purpose of grinding for the tools", and "idealy iron should only be breakable by tnt or higher level tools". Ben chose 3 hits for wood and 5 for stone earlier the same day, so this replaces that. Make wood take a couple of seconds and stone several. Iron can't be broken by hand at all: the hammer (2.21) takes back a misplaced one. Soft ground and leaves stay quick. 3.15 adds the tools.

### 2.23 Health shown over enemies, and on the Heartstone

- Status: Done, 2027-01-02
- Area: Art and sound
- Needs: 2.3
- Try: Place the Heartstone and press G. Hit a raider with the sword and the bow. Can you read how hurt they are, and how the Heartstone is doing?

Ben's request, 2 January 2027: "a togglable setting to view an enemies health when they're damaged". A small bar over the head of anyone who's been hurt, which fades away after a few seconds without a hit. A switch in the settings turns it off, and the game remembers it on that computer.

The Heartstone needs the same. Ben asked for "a health status of the heartstone", and "how does it heal when the raid is complete?" Its health only shows for a few seconds after it's hit. Show it until the Heartstone is whole again, and make it clear when it's mending.

### 2.24 Fix: backwards axes, silent blocks and a jump that clips

- Status: Ready to play, 2027-01-02
- Area: Players
- Needs: 2.3
- Try: Place a few different blocks and jump up onto them. Then press G and watch a raider swing. Do the blocks sound right, does the jump still clip, and do the axes look right?

Three small things Ben found while playing, 2 January 2027:

- "raiders are holding their axes the wrong way when attaching [attacking]". The blade should lead the swing.
- "there's no sound when placing blocks everything else is good". Breaking has sounds for each kind of block, and placing has none.
- "Can we increase the jump heigh by .1 of a block. just feel it clipping slightly and feels a bit unnatural". It's `jumpHeight` in `src/data/tuning.json`, 1.25 now. Raiders jump with the same number.

### 2.25 Fix: the sword looks like a dagger stab

- Status: Done, 2027-01-02
- Area: Art and sound
- Needs: 2.8
- Try: Press Q and swing at a practice dummy, first one click at a time and then holding the button. Does it look like a real sword swing, and does the wrist look right?

Found by Ben playing 2.8, 2 January 2027: "the sword animation still isn't quite right it looks like he's trying to stab someone with a dagger.. not swiftly swing a sword... also his wrist.... that does not look healthy". At rest, the forearm runs into the back of the hand at a sharp angle instead of lining up behind the grip. Give the arm a natural pose, both at rest and all the way through each cut, and measure how far the wrist bends. Each cut should be wide, led by the edge, with the blade trailing behind the hand and then whipping through. It has to stay within "No strobing" in DESIGN.md, and swing as quickly as it does now.

### 2.26 Ready-made walls, towers and houses

- Status: Ready to play, 2027-01-02
- Area: World
- Needs: 1.14, 1.22, 3.11
- Try: Press B and wall in your Heartstone with walls, corners and a gate. Then press G and see whether it holds. Is it quick and easy enough to place?

Ben's request, 2 January 2027: "what ever happened to the prefab buildings too? Would be good to have basic houses, walls etc pre-done". The designs are in `concepts/bases/` (1.14), but placing one in the game only comes with the forge and lumber mill (3.3), after the inventory. This brings a few basic ones forward, free to place until materials arrive: a length of wall with a walkway, a corner, a gate, a tower and a small house. Choose one, see a see-through copy snap to the grid, turn it with a key, and place it. It won't go where it can't stand up, or where something's in the way. Once it's placed, it's ordinary blocks: it can be added to, taken apart, damaged and knocked down. It makes raids much quicker to try out, so it's worth having before 2.7. *(details proposed)*

Samuel agreed on 2 January 2027 that Ben's Claude builds this.

### 2.27 Safe while you get back up

- Status: Ready to play, 2027-01-02
- Area: Players
- Needs: 2.19
- Try: Let some raiders (G) beat you beside the Heartstone. When you get back up, do you have long enough to get away?

Found by the playtester in 2.19: raiders can hit you while the screen is still clearing after you get back up. Ben agreed on 2 January 2027 to about two seconds when raiders can't hurt you, ending early if you attack. Blasts, falls and falling blocks still hurt *(proposed)*.

### 2.28 Fix: ugly sword sounds, and blocks that all sound alike

- Status: Ready to play, 2027-01-02
- Area: Art and sound
- Needs: 2.8, 2.24
- Try: Hit and place some glass, iron, stone, wood and dirt, then fight raiders (G) with the sword. Is anything still ugly, or too loud?

Ben played on 2 January 2027. Sword swings, three hits and the walls all feel right now, but "the sound of them is awful though", meaning the sword. And "all the blocks make a sound but can it vary slightly depending on the block. ie glass shouldn't sound the same as iron, or dirt". Each kind of material should be recognisable with your eyes shut, both hitting it and placing it: glass, iron, stone, wood, earth, sand, snow, leaves and cloth. Nobody here can listen to them, so check their pitch and length by measuring, and have Ben listen.

### 2.29 Fix: the view sticks after looking too far up on a ballista

- Status: Ready to play, 2027-01-02
- Area: Players
- Needs: 2.5
- Try: Right click a ballista, look as far up as you can, then back down. It should move straight away. Then let go while looking up: the view shouldn't jump.

Found while checking 2.5. On a ballista the view stops where the bow does, but the mouse keeps counting. After looking all the way up, you have to bring the mouse back a fair way before the view moves, and letting go makes the view jump. Stop the look itself at the bow's limit while someone is on one.

### 2.30 Concepts: enemy clans, with stronger versions

- Status: Ready to play, 2027-01-02
- Area: Core
- Needs: 1.21, 2.4, 2.6
- Try: On your phone, open https://sniper2580sam.github.io/tower-builder/concepts/clans/ and look through the 27 enemies. Which do you want, by number, and do raids grow at the right pace?

Samuel's request, 2 January 2027: "I think to make the game interesting and fun there will need to be more variety in what you are facing." There could be more than one faction: other clans, a different civilisation, or even wildlife. Each clan has different units, but keeps an attack unit, a siege unit and a ranged one. Each of those has stronger versions: "rather than just spamming more units to scale difficulty, we add in more variety where there are stronger enemies with different attack patterns". Later the same day: numbers can go up too, "still keeping some of the weaker units in as well, then just slowly transition to having a mix".

This item only makes concepts for both brothers to look at and choose from, in `concepts/clans/`. It doesn't change the game. Building waits for their picks.

## Stage 1, step 3: the loop

From 1.22, which is nearly finished: it moves the designs into `src/world/kit/`, adds game blocks for everything in them, and `stored` in `convert.ts` there turns a design into blocks that stand up under the game's rule. Build this on top of that.

### 3.1 Inventory and weight

- Status: To do
- Area: Players
- Needs: 2.7

One list that sorts and stacks itself, limited by weight. Follow "Inventory and weight" in DESIGN.md. Show how many of each block the player has, on the hotbar too.

Ben missed this when he played, 2 January 2027: there's no inventory to open, nothing to gather, and no way to tell how many of a block you have. Gathering is 3.9.

### 3.2 Hotbar and build mode

- Status: To do
- Area: Players
- Needs: 3.1

Nine shortcuts to carried items, and a second hotbar for blocks and prefabs.

### 3.3 Forge, lumber mill and base storage

- Status: To do
- Area: World
- Needs: 3.1

Prefabs that snap into place and obey gravity. Crafting and building use one shared store. The forge makes fortified stone (3.17) from stone and a little iron.

### 3.4 Death and dropped items

- Status: To do
- Area: Players
- Needs: 3.1

Section 7 of DESIGN.md lists what is kept. Everything else drops in a marked bag.

### 3.5 Battering ram

- Status: To do
- Area: Players
- Needs: 3.3

Carried as a kit, built on site, used on gates and walls.

### 3.6 Enemy fort

- Status: To do
- Area: World
- Needs: 1.14, 2.7, 3.13

A fort with a banner core and defenders. 1.48 puts the buildings in the world, built with `grow` from `src/world/kit/`, following "What enemy bases look like" in DESIGN.md. Get its walls from `outline`, and give them to `mostlyIn` to choose its blocks. The older, rougher parts should break more easily: see "Weak spots" in DESIGN.md. Walls and towers also need ways up, such as ladders and doors, because the designs don't have them yet and defenders have to get up there. Making a big one takes a few seconds, so do it in the background, never in one go while someone is playing. The ground around it can't be dug. Its place comes from the world's seed, following "Wild land and enemy bases" in DESIGN.md, so a different seed puts it somewhere else. Write the placing rule as a plain function for the whole map, even if only the nearest fort is built for now, and test it with many seeds: spacing, distance from the start, suitable ground, and how much of the map stays wild.

### 3.7 Raid camp and respawns

- Status: To do
- Area: Core
- Needs: 3.4, 3.6

Three respawns each. Includes when an attack starts and ends, and the fort repairing itself after a failed one.

### 3.8 Playtest: would you play it again?

- Status: To do
- Area: Playtest
- Needs: 3.2, 3.5, 3.7, 3.9

Passes if you want to play it a second time.

### 3.9 Drops and rubble piles

- Status: To do
- Area: World
- Needs: 3.1

Follow "Drops and picking up" in DESIGN.md. Breaking a block gives that block, if the player has the right tool: see "Tools" in DESIGN.md. What falls in a collapse gathers into a few rubble piles that hold everything it was made of, picked up by walking over them. Merge piles that are close together, and keep a big collapse running smoothly: a giant tree is about 600 blocks. From here on, placing a block uses one up.

### 3.10 Loot in small landmarks

- Status: To do
- Area: World
- Needs: 1.22, 3.1

Put a little loot in some of the landmarks from 1.22, better further from the start. Follow "Small landmarks" in DESIGN.md. Each can only be emptied once for now.

### 3.11 More block shapes and materials

- Status: Done, 2027-01-01
- Area: World
- Needs: 1.14
- Try: Press R to go through the shapes of a block, or hold it and turn the wheel. Build a little house with stairs for a roof, glass panes for windows, posts at the corners and a fence outside, then walk in up the steps. Do the pieces go where you expect, the right way round?

Follow "Block shapes" in DESIGN.md. Stairs, slabs, half-depth walls, posts, beams, fences and low walls in wood and stone, thin glass panes, and iron with its long reach and bars. They obey the collapse rule, can be walked up and bumped into properly, and can be placed by players, turned to face them. `src/world/shapes.ts` has them all. Ben owns how they look, and Samuel says they've agreed that his Claude can draw them with Ben's textures, for Ben to restyle later. Doors, ladders and everything fixed to a wall are in 3.13.

Samuel's decision, 1 January 2027: build this before the 1.7 playtest. If the playtest changes how collapsing works, check this again afterwards.

### 3.12 Furniture

- Status: To do
- Area: World
- Needs: 3.3, 3.11

Samuel's request, 1 January 2027. Follow "Furniture" in DESIGN.md. Recipes for each piece, and the four that do something: bed, chest, table and hearth, weapon rack. This doesn't hold up the 3.8 playtest.

### 3.13 Doors, ladders and things fixed to walls

- Status: To do
- Area: World
- Needs: 3.11

The rest of "Block shapes" in DESIGN.md, split off from 3.11 to keep that one small. Doors that open, ladders to climb, and torches, banners and flags. They hold on to what they're fixed to, carry nothing, and come down when it goes. Also plaster and the roof coverings. `src/world/kit/shapes.ts` has each one as boxes. Landmarks (1.22) already have stand-ins for them: change `convert.ts` in the same folder to use the real ones. Raiders should open or break doors, and villagers only open them. The five doors are in `concepts/doors/` (1.53), and Samuel wants them all. Don't build the doors until Ben has picked too: see "Questions for the brothers". Windows are 3.19 and gates are 3.20.

### 3.14 Thatch from wheat, and tiles from river clay

- Status: To do
- Area: World
- Needs: 3.1, 3.13

Ben's request, 2 January 2027. Samuel hasn't seen it yet. 3.13 adds the roof coverings. This is where their materials come from: wheat that players plant in soil turned with a hoe *(the hoe is proposed: see "Tools" in DESIGN.md)*, wait for and cut, which makes hay blocks and thatch, and clay dug from river beds, which makes roof tiles. Hay and thatch burn, and tiles don't: see 2.11. This is only for building. Food comes in stage 4, and can use the same wheat.

### 3.15 Shovel, pickaxe and axe

- Status: To do
- Area: Players
- Needs: 1.35, 3.1, 3.3, 3.9

Ben's request, 2 January 2027. Tools that make breaking blocks quicker, each good at one kind: a shovel for soft ground, a pickaxe for stone and an axe for wood. They add to the speeds in 1.35. Follow "Tools" in DESIGN.md. Ben and Samuel have agreed to the table, and Ben to shovels and axes only making things quicker and to slow breaking without the right pickaxe. Ask Samuel about those two, and both of them about the point marked *(proposed)*, before building this.

### 3.16 A map that fills in as you explore

- Status: To do
- Area: Core
- Needs: 3.1

Both brothers agreed on 2 January 2027. Players have a map from the start that only shows where they've been. It shows your base and friends *(proposed)*, and landmarks, enemy bases and villages once you've found them *(proposed)*. Work out how it looks with both of them first. It has to be saved with the world.

### 3.17 Fortified stone

- Status: Ready to play, 2027-01-01
- Area: World
- Needs: 1.33, 3.11
- Try: Build a wall two thick from stone and one from fortified stone, and set off one TNT against each. Is it worth having, and can you tell the two apart at a glance?

Ben's request, 2 January 2027. Samuel agreed the same day, and is happy for Ben's Claude to build it. A harder stone for building, between stone and iron. Starting point: `toughness` 36 in `src/data/materials.json`, twice stone's, with the same span of 2 and slightly heavier. With 1.33 in, a measurement put the blast's reach at 1.6 blocks, and walls one, two and three blocks thick took one, two and three TNT to get through. It comes in every shape that stone does. Make it easy to tell from stone and iron at a glance, such as darker cut blocks with iron clamps. Its picture is in `src/render`, which is Ben's area. Players can place it freely at first, like everything else. Later it's made from stone and a little iron at the forge: add that recipe with the forge (3.3).

### 3.18 Saplings, and trees that grow

- Status: To do
- Area: World
- Needs: 3.1, 3.9

Ben's request, 2 January 2027: "We also need tree replantability - ie sapling drops and growing mechanisms". Leaves sometimes drop a sapling of their own kind of tree. Plant it on soil with open sky above and it grows into that tree after a while, if there's room. A growing tree never pushes through something that players built. Trees grow while the players are away too. *(details proposed)*

### 3.19 Windows, square and curved

- Status: To do
- Area: World
- Needs: 1.53, 3.11

Samuel's request, 2 January 2027. The windows in `concepts/doors/`: round-topped, pointed and round (11 to 13), and square, tall and wide (19 to 21). They go into a wall as in 16 there: point at a wall you've built, place the window, and it cuts its shape out of the blocks already there. Each cut block keeps its own material, so it saves, breaks, weighs and holds things up as its shape allows. Breaking one opens up that corner. Glass holds nothing up. Say in words why a window can't go somewhere, such as where the wall over it would fall. Don't start until Ben has picked: see "Questions for the brothers". It has to sit well with the softer buildings in 1.52.

### 3.20 Gatehouses, as ready-made buildings

- Status: To do
- Area: World
- Needs: 1.53, 2.26, 3.13

Samuel's request, 2 January 2027: all five gatehouses in `concepts/doors/` (6 to 10), which "should also be prefabs". Players choose one with B, like the buildings in 2.26, and its walls join on at the same height. Their gates work: a log gate, oak gates with a small door, a portcullis, a drawbridge and a double gate trap. Each is a fair amount of work, so split this into one item for each gate when it's started. Enemy bases can use them too. Raiders should treat a shut gate as something to break, and go through an open one. Don't start until Ben has picked: see "Questions for the brothers".

### 3.21 Iron weapons and mail

- Status: To do
- Area: Players
- Needs: 2.14, 3.1, 3.3, 3.6, 3.9

Samuel's request, 2 January 2027, for weapons that grow with the enemies. Wait for Ben's answers under "Questions for the brothers". The second of the four tiers under "Gear tiers" in DESIGN.md: iron versions of every weapon built by then, and the first armour that players can wear. There's no iron ore in the game yet, so the iron and the recipe come from the enemy fort (3.6). Put the numbers for each tier in `src/data/`, so that steel and diamond only add to them. Ask both brothers about the numbers after they've played it.

### 3.22 The first weapon perks

- Status: To do
- Area: Players
- Needs: 3.21

Samuel's idea, 2 January 2027: random perks on looted weapons. Wait for Ben's answer and his picks. Two or three to start, such as Spin, Multishot and Snipe. Follow "Perks" under "Gear tiers" in DESIGN.md.

### 3.23 Fire arrows

- Status: To do
- Area: Players
- Needs: 2.11, 3.21

The first special arrow. Samuel said yes to special arrows on 2 January 2027. Wait for Ben's answer. Follow "Special arrows" under "Gear tiers" in DESIGN.md. Fire flickers, so measure it against "No strobing".

## Stage 1, step 4: villages

Follow "Villages" in DESIGN.md. Both brothers have agreed to this step, as long as it comes after raids work.

### 4.1 Place a village

- Status: To do
- Area: World
- Needs: 1.14, 3.8

Build one village from the prefab kit, at a place worked out from the world's seed, the same way as the forts in 3.6. It needs level ground, a road in and water nearby.

### 4.2 Villagers

- Status: To do
- Area: World
- Needs: 4.1

People who live there: they walk about, go home at night and run from danger. Reuse the way raiders find their way in 2.3.

### 4.3 Trading

- Status: To do
- Area: Players
- Needs: 3.1, 4.2

A trader who swaps spare loot for things from other biomes. Bought and sold goods use the same inventory and weights as everything else.

### 4.4 Jobs

- Status: To do
- Area: World
- Needs: 4.2

A notice board with one or two jobs, such as clearing the nearest enemy base, and a reward for finishing.

### 4.5 Hire guards and a mason

- Status: To do
- Area: Players
- Needs: 2.3, 4.3

Hired archers defend the base. A hired mason patches walls during a raid.

### 4.6 What happens when a village is attacked

- Status: To do
- Area: World
- Needs: 4.3

The gates shut and trading stops for a while. Then the village repairs itself and opens again.

### 4.7 Playtest: would you go back to the village?

- Status: To do
- Area: Playtest
- Needs: 4.4, 4.5, 4.6

Passes if you go back to the village without being told to.

## Stage 3, step 1: playing together

Samuel chose on 2 January 2027 to start this now, before stage 1 has passed its playtests, because everything added after it gets harder to fit in. Ben still has to say what he thinks: see the questions at the top. The server will run on a PC of Samuel's that's always on, so there's nothing to pay for.

### 5.1 Two players in one world

- Status: In progress, Samuel, 2027-01-02
- Area: Core
- Needs: 1.3, 1.4, 1.6, 2.20, 2.21, 2.26
- Try: Open https://sniper2580sam.github.io/tower-builder/?shared=here&name=Ben in two windows side by side in the same browser. Build a tower in one and knock its legs out in the other. The same blocks should fall in both, and each window should show the other player. Press Esc to let go of the mouse and move to the other window.

A server holds the world and runs the rules, as "Worlds and saving" in DESIGN.md says. Two players see each other move, build, break and knock things down, and what falls is the same for both, even with a slow connection or for someone who joins afterwards.

It stays out of the normal game: playing alone needs no server and doesn't change, and only a special address joins a shared world. Join codes, approving players, saving online, shared raids, health and fights, and putting the server on the internet all come later. Nothing here should make them harder.

How it works is in `src/core/online/`, and `server/README.md` says how to run the server. What isn't shared yet: the Heartstone and raids, which are switched off there, other players' arrows and ballistas, and everyone's health, which each player's own game still looks after.

## Later

Not ready to claim. Each stage is split into items when the one before it passes its playtest.

**Stage 2, full raids:** enemy bases spread across the whole map, random raids and their timing, the team's minimum players, modifiers, more attacker roles (the designs to choose from are in `concepts/clans/`, 2.30), more turrets, guards, the defence cap, Heartstone levels, outpost capture, fort regeneration, steel gear and frost arrows ("Gear tiers" in DESIGN.md), the after-raid report, and storms that change a fight (stage 2 of "Storms" in DESIGN.md).

**Stage 3, online** (two players in one world has been brought forward as 5.1)**:** a game server and its hosting, invite-only worlds for up to eight, a new random seed for each new world, invites that the owner approves, backups and rolling back, saved progress, shared unlocks, and raids that scale to the number of players.

**Stage 4, depth:** Embassy, War Beacon tiers, automation, enchanting, diamond gear, lightning arrows and perks on armour ("Gear tiers" in DESIGN.md), food, farms and wild animals ("Wildlife and farming" in DESIGN.md), more prefabs, iron and diamond, transport, a larger world, and the rest of "Under the sea" in DESIGN.md: fish, sharks and jellyfish, sunken ruins with loot, and underwater bases to raid.

**After stage 3, a PvP mode:** a build time, then attack and defend stages. Samuel's idea, 2 January 2027; Ben hasn't weighed in yet. See "A PvP mode, later" in DESIGN.md. It needs online play first. Claude: don't design or build it yet. Questions for both brothers, for when they want to work it out:

- How big are the teams?
- Do the sides swap between attacking and defending?
- How long is the build time?
- What wins a round?
- Does it run in its own world, or in the one you've been building in?

**Not placed in a stage yet:** a map or markers, teaching new players, and menus and settings.

## Conflicts to sort out

Places where the brothers' work or choices clash. Claude: when you find one that doesn't stop your item, add it here and keep building. Remove it once it's settled. The brothers go through the rest together after step 1 is built, before the 1.7 playtest.

Nothing at the moment.

## To decide

Claude: ask the brothers about these, don't choose for them. Once decided, write the answer in DESIGN.md and remove the question here.

1. What order is everything crafted in? "Gear tiers" in DESIGN.md has a suggested order. Which pickaxe gathers what is settled: see "Tools" in DESIGN.md. The point marked *(proposed)* there is still open, and Samuel hasn't seen the two above it.
2. What should the game be called in the end? Keepfall is the name for now. Choose the real one before sharing the game widely.