> **Ben's reference document, kept as written.** [DESIGN.md](../../DESIGN.md) is the master copy: where the two differ, follow DESIGN.md. Anything here that isn't in DESIGN.md or TASKS.md, such as extra resources or building styles, isn't planned yet. The pictures show a direction, not what the game has to match.

# Fortress Game — Visual Design & Art Direction

**Version:** 1.0 — 1 January 2027  
**Status:** Art-direction brief for development and visual prototyping.  
**Scope:** Environment, terrain, buildings, construction integration, destruction and biome identities. This supplements the existing Fortress Game Design Document v1; it does not replace its gameplay rules or change its development stages.

## 1. Creative vision

Create an original first-person medieval fortress sandbox in which a visibly block-based, destructible landscape sits alongside beautiful, more detailed medieval architecture. The world should feel inviting to explore and satisfying to transform, while castles should look imposing and structurally believable.

The creative direction combines three influences at the level of broad visual principles:

- **Medieval storybook:** rich, earthy colours, beautiful natural vistas, warm lighting and distinctive regional architecture.
- **Geometric frontier:** simple readable forms, stylised vegetation, clean silhouettes and economical geometry.
- **Grounded medieval realism:** convincing proportions, believable stonework, timber framing and architectural construction.

**The defining contrast is voxel landscapes versus detailed modular medieval buildings.** Do not aim for photorealism, pixel-art textures or a simplistic world in which every architectural detail is a full cube. Create original assets and a distinct visual identity.

The visual experience should support the cycle of exploring, establishing a settlement, upgrading it into a fortress, defending it and witnessing visible damage to the world.

### Decision status

- **Approved direction:** the hybrid visual identity, more visibly block-based terrain, detailed medieval prefabs, a shared grid for freeform construction, and distinct biomes with different resources.
- **Approved reference:** the Heartlands concept showing a modular gatehouse and a voxel valley.
- **Expanded design proposals:** the six biome names, detailed resource lists, palettes, architectural variations, material properties, specific production assets and atmospheric effects are guidance for iteration, not final gameplay balance or new compulsory systems.
- **Development constraint:** establish the art style in the solo prototype first. The later biomes are north-star concepts, not a requirement to implement all content in Stage 1.

## 2. Shared visual language

| Element | Direction |
|---|---|
| Terrain | Square, grid-based, destructible voxel geometry; stepped hills, cliffs, ravines and banks; exposed layers of earth and rock |
| Buildings | Detailed, grounded medieval architecture; modular wall blocks, stonework, timber beams, pitched roofs, archways and braces |
| Materials | Recognisable natural colours and moderate, non-pixelated texture detail; selective bevels and surface variation |
| Vegetation | Stylised geometric irregular canopies, branching trunks, distinct biome species and restrained ground detail |
| Water | Smooth stylised surfaces against block-stepped banks; clear streams, lakes, sea and waterfalls |
| Sky | Natural, simplified non-cubic cloud shapes, atmospheric distance and clear regional lighting |
| Colour | Rich and vibrant, but not oversaturated or toy-like; individual biome colour identities |
| Scale | Human-scale doors, windows and stairs; fortresses should feel monumental relative to players and settlements |
| Destruction | Legible individual structural blocks, fragments, rubble, broken supports and persistent battle scars |
| Readability | Material types, structural supports, entrances, climbable terrain and navigable routes should be visually obvious |

### Geometry and texture

- The appearance of the world must communicate that terrain can be dug out, reshaped and destroyed one unit at a time.
- Keep terrain faces clearly recognisable as voxels; use larger-scale landforms and varied terraces instead of random single-block noise.
- Ground covers, grass and small stones may soften top surfaces but must not obscure the block grid.
- Apply material patterns, selective bevels, weathering, timber grain and masonry detail to buildings; avoid strongly pixelated or excessively high-frequency textures.
- Use medium-detail geometry at first-person distance and simplified silhouettes at longer distances. The images describe the desired appearance, not literal polygon counts or required rendering features.
- A single material should remain recognisable in architectural structures, storage, mining deposits and debris.

## 3. Universal construction grid — mandatory

The user must be able to freely add their own blocks to, remove blocks from and extend prefab structures. Prefabs are shortcuts to construction, never limitations on creativity.

### Core construction requirements

1. All terrain, construction blocks and prefab structures use one universal, consistent three-dimensional grid. The exact world unit and any subdivision are to be decided during prototype testing, not inferred from scale in concept art.
2. Freeform player-built blocks can be added wherever normal occupancy and support rules permit, including to prefab walls, roofs, foundations, adjacent rooms, ramps, towers and underground spaces. The system must not force players to build only at designated prefab connection points.
3. A prefab is a preassembled blueprint of the same editable structural components available to players, or an equivalent assembly with individually addressable grid cells. It must not be an indestructible single object.
4. Prefab walls, gates, towers and player-built walls use compatible dimensions, align to the same grid and meet without gaps, visible z-fighting, unintended overlap or clipping.
5. Decorative elements, slopes, arches and half-height variations may enrich geometry. They must respect their occupied space and leave adjacent valid placement faces usable. Never allow visual geometry to suggest space is free when a neighbouring block would intersect a hidden mesh or collider.
6. Player-made extensions must use the same visual materials, proportions and treatment as their prefab counterparts. A wall attached to a prefab should not look like a lower-quality substitute.
7. Both prefab and custom blocks obey the same gravity, support, damage, collapse, repair and rebuilding rules from the game design document.
8. All construction must be visually coherent whether built by a prefab, blueprint or individual block placement.

### Visual construction kit

Start with a small shared material kit, then expand modular shapes as the prototype proves the need.

- Full structural blocks and common wall sections.
- Floors, foundation blocks, pillars, beams, braces and battlements.
- Gates, doors, window and arrow-slit sections.
- Half-height pieces, stairs, roof slopes, arches, corners and transitions when practical.
- Decorative lanterns, banners, shutters, railings and trims; decorative pieces should never falsely imply load-bearing support.

Regional style is expressed primarily through reusable material variations, roof coverings, accents and arrangements of these shared modules. Avoid building six unrelated asset libraries.

### Integration acceptance checks

Before making a new prefab or regional architectural family, demonstrate in the prototype that a player can:

- Extend an individual wall from both sides of a prefab gatehouse.
- Build a tower or adjoining room against the prefab with clean alignment.
- Remove an individual supporting block and see the appropriate structural response.
- Rebuild the missing segment from the ordinary construction kit.
- Place the structure on compatible uneven voxel terrain (with foundations where necessary).
- Inspect structures from first-person view without gaps, mesh overlap or distracting repetitive texture joins.

## 4. Architecture and settlement progression

The player's settlement should visually evolve from a humble encampment into a kingdom-scale fortress. Building style should express material and function rather than artificially require a fixed historical progression.

| Visual stage (proposal) | Character |
|---|---|
| Frontier | Rough timber, palisades, modest watchtowers, basic shelters, simple roof coverings |
| Stronghold | Stone foundations, crenellated walls, timber-framed buildings, gatehouses and covered workshops |
| Citadel | More dressed masonry, iron reinforcement, stone courtyards and taller towers |
| Dominion | Monumental keeps, layered defences, decorative masonry, regional roof materials and banners |

Players should be free to mix styles and materials. A surviving original timber village enclosed by an upgraded stone fortress is a desirable outcome.

### Building silhouettes

- **Production:** lumber mills, farms, quarries and mines are recognisable through their working surfaces, exposed materials, machinery and storage yards.
- **Crafting:** forges have hearths and chimneys; workshops have covered benches and timber structures; storage is visibly practical.
- **Strategic:** heartstone, embassy, war beacon, barracks and stables should have distinct silhouettes or clear visual markers.
- **Defence:** gates, towers, wall walks, battlements, bridges and defensive structures should be visibly useful rather than purely decorative.
- Use a shared set of components with meaningful visual variation; avoid spending time on a unique bespoke mesh for every function before the core gameplay is proven.

## 5. Biomes and world generation

The world should consist of distinct, naturally transitioning territories, each with signature terrain, geology, vegetation, architecture, material availability and atmosphere.

Biomes are not a fixed sequence of increasingly difficult zones. The game design already ties resource quality and danger to distance from the start; biome specialisation should complement that system and not accidentally replace it. Specific distributions and rarities are proposals for balancing.

### Resource principles

- Every biome should have enough obtainable basic construction resources to permit a starter base or outpost, although abundance and material variants differ.
- Signature resources give exploration and transport routes a purpose and support regional building identities.
- Common timber and stone may have regional visual variations. Do not introduce statistical variations unless justified by the structural system and tested.
- Specialist materials and rare ore can motivate expeditions, but avoid needless resource micromanagement or hard progression locks.
- Diamond/late-tier loot and enchanting progression remain governed by the existing game design document; they are not assigned exclusively to a single biome here.
- Several listed resources (such as clay, slate, coal, salt and medicinal plants) are proposed additions. Their crafting uses, itemisation and gameplay effects are not yet confirmed.

### Biome 01 — The Heartlands

**Character:** Fertile, inviting central-European-inspired lowlands. The natural starting environment and principal prototype art reference.

- **Terrain:** rolling voxel meadows, stepped hills, rocky outcrops, river bends, freshwater lakes and occasional escarpments.
- **Vegetation:** mature oak woodland, wildflowers, tall grass, wheat fields where cultivated, reeds and woodland clearings.
- **Architecture:** warm grey limestone, oak timber framing, cream plaster, terracotta roofs, rustic palisades, residential buildings and fortified manor houses.
- **Landmarks:** river crossings, mills, ruins, fortified hills, wooded valleys.
- **Defensive opportunities:** hills, river bends and rock ledges. Approaches should remain navigable by attackers.
- **Atmosphere:** bright, warm, grounded and welcoming; golden late-day light.

| Proposed resource | Relative availability | Potential role |
|---|---|---|
| Oak | Abundant | Common construction, beams, tools |
| Limestone | Common | Walls and foundations |
| Clay | Abundant near rivers | Bricks and roof tiles |
| Wheat/barley | Abundant | Agriculture and food |
| Iron | Limited | Tools, weapons and reinforcements |
| Reeds | Common near water | Thatch, rope or decoration |

**Palette:** Meadow #64843E; forest #334F35; warm stone #B8B1A0; oak #624631; terracotta #AD5437; river #79AFBC.

![Approved Heartlands concept: voxel terrain, detailed modular architecture and clean gatehouse integration](1-heartlands.jpg)

### Biome 02 — The Highlands

**Character:** Rugged alpine territory with powerful cliffside fortresses and mining settlements.

- **Terrain:** dramatic voxel mountains, exposed granite faces, deep ravines, terraces, narrow mountain passes, waterfalls, glacial lakes and snow-capped peaks. Green lower elevations distinguish this region from the Frostlands.
- **Vegetation:** irregular geometric pine forests, moss, alpine grasses and sparse high-elevation growth.
- **Architecture:** dark pine trusses, angular granite towers, steep slate roofs, fortified bridges, timber balconies and cliff-hugging settlements.
- **Landmarks:** waterfalls, elevated keeps, quarries, mine entrances, mountain bridges and sawmills.
- **Defensive opportunities:** ridges, natural bottlenecks, multi-level settlements and underground construction. Provide viable routes into and through mountain territories.
- **Atmosphere:** clear alpine light, cool stone contrast, warm lanterns and blue-green mountain water.

| Proposed resource | Relative availability | Potential role |
|---|---|---|
| Pine | Abundant | Building timber and beams |
| Granite | Abundant | Fortification masonry |
| Slate | Common | Roofing and paving |
| Iron ore | Abundant | Gear and reinforcement |
| Coal | Common | Possible forge fuel |
| Fertile soil | Limited | Agriculture |

**Palette:** Pine #3E6045; alpine grass #83934E; granite #747D87; slate #424951; timber #644B38; lake #4B9FAE.

![Highlands concept](2-highlands.jpg)

### Biome 03 — The Southern Coast

**Character:** Sunlit Mediterranean-style shores, coastal trade routes and limestone fortifications.

- **Terrain:** warm voxel limestone cliffs, beaches, stepped headlands, natural harbours, islands, rocky coves and dry terraced hills.
- **Vegetation:** olive trees, cypress trees, hardy scrub, flowering shrubs and dry grass. Distinct irregular silhouettes rather than temperate oak forests.
- **Architecture:** pale golden stone, warm ochre plaster, terracotta roof tiles, arches, shaded courtyards, coastal watchtowers and fortified harbours.
- **Landmarks:** island fortresses, sea-facing walls, small fishing settlements, timber piers, sheltered bays and hillside terraces.
- **Defensive opportunities:** sea cliffs, narrow causeways, headlands and harbour entrances. Leave enough land access for raids under the existing game rules.
- **Atmosphere:** brilliant daylight, Mediterranean blue skies, turquoise sea and warm stone; coastal settlements should feel open and sun-drenched.

| Proposed resource | Relative availability | Potential role |
|---|---|---|
| Coastal limestone | Abundant | Pale masonry and walls |
| Olive/cypress wood | Common | Regional timber or decorative wood |
| Clay | Common | Terracotta and plaster-related crafting |
| Salt | Common near shore | Possible food preservation or trade |
| Fish | Abundant in water | Food, if fishing is implemented |
| Iron | Limited | Standard gear and reinforcement |

**Palette:** Golden limestone #D5C39A; ochre #C69C55; olive #788252; cypress #344C3B; terracotta #B55D40; sea #269BA8.

![Southern Coast concept](3-southern-coast.jpg)

### Biome 04 — The Frostlands

**Character:** A beautiful, fully winter-covered northern wilderness, contrasting cold landscapes with warm fortified settlements.

- **Terrain:** snow-covered voxel terraces, exposed basalt, frozen lakes, blue ice formations, deep snowy valleys, frozen waterfalls and windswept ridges.
- **Vegetation:** snow-laden spruce forests, hardy shrubs and sparse winter grass.
- **Architecture:** dark spruce beams, deep grey basalt or local stone, steep snow-covered wooden roofs, heavy gatehouses, sheltered courtyards and strong foundations.
- **Landmarks:** frozen lake-side keeps, snowbound watchtowers, covered timber yards, icy caves and remote stone outposts.
- **Defensive opportunities:** narrow frozen valleys, ice-bound crossings and heavily sheltered bases. Do not assume ice-related traversal or survival mechanics until those are designed.
- **Atmosphere:** crisp blue daylight, soft atmospheric haze, snowy white tones, deep shadows and amber window light; not horror or perpetual gloom.

| Proposed resource | Relative availability | Potential role |
|---|---|---|
| Spruce | Common | Timber and roof shingles |
| Basalt/dark stone | Abundant | Fortress masonry |
| Ice/snow | Abundant | Regional construction or decorative material, if useful |
| Iron/mineral deposits | Common | Gear and reinforcement |
| Fur or hardy wildlife | Optional | Cold-region resource, only if animals and clothing are implemented |
| Fertile soil | Limited | Agriculture |

**Palette:** Snow #E7EDF2; ice #84B6D3; stone #424B55; spruce #365447; timber #654C39; hearth amber #DA9744.

![Frostlands concept](4-frostlands.jpg)

### Biome 05 — The Badlands

**Character:** Vast arid canyons and rust-red plateaus with warm-toned citadels and scarce greenery.

- **Terrain:** exposed red and ochre voxel sandstone layers, mesas, stepped ravines, rocky terraces, occasional narrow rivers and oases.
- **Vegetation:** sparse scrub, dry grass, hardy desert trees and low succulent-like plants.
- **Architecture:** red and golden sandstone, cream plaster, shaded courtyards, square towers, deep archways, compact fortified trading outposts.
- **Landmarks:** canyon bridges, mesa-top strongholds, quarries, oasis settlements and caravan routes.
- **Defensive opportunities:** high plateaus, ravines, narrow approaches and bridges. Visual access to resources should encourage movement below and above the main plateau.
- **Atmosphere:** golden sunlight, vivid geological strata, warm shadows and contrasting green pockets; avoid monochrome brown environments.

| Proposed resource | Relative availability | Potential role |
|---|---|---|
| Sandstone | Abundant | Walls, foundations and decoration |
| Clay | Common near waterways | Bricks, tiles and pottery materials |
| Copper ore | Proposed concentration | Optional alloy, decorative or crafting material |
| Stone/mineral deposits | Common | Mining and construction |
| Dry timber | Limited | Basic construction and repairs |
| Fertile soil/water | Localised | Farming near oases or rivers |

**Palette:** Rust #AF5938; sandstone #C78350; ochre #D2A15C; cream #E3C69B; scrub #77744A; oasis #4A9999.

![Badlands concept](5-badlands.jpg)

### Biome 06 — The Ancient Forest

**Character:** Dense old-growth woodland with massive trees, overgrown ruins and secluded fortified clearings.

- **Terrain:** moss-covered voxel slopes, deep soil layers, meandering streams, rocky ledges, overgrown foundations and sheltered valleys.
- **Vegetation:** enormous hardwood trees with stylised branching canopies, ferns, roots, mushrooms and layered greenery. Keep readable paths and genuine building clearings.
- **Architecture:** dark hardwood structures, elevated timber walkways, timber watchtowers, bark-coloured roofs, mossy stone foundations and woodland palisades.
- **Landmarks:** forgotten masonry ruins, partially fallen towers, giant trees, forest streams and elevated outposts.
- **Defensive opportunities:** concealed woodland approaches, terraced bases, tree-adjacent structures and watchtowers. Trees are environmental features, not an exemption from the shared construction and support rules.
- **Atmosphere:** emerald and jade colours, dappled sunlight, warm wood and occasional clearings; mysterious and peaceful rather than frightening.

| Proposed resource | Relative availability | Potential role |
|---|---|---|
| Hardwood | Abundant | Timber, beams and regional buildings |
| Resin | Common | Potential crafting or finishing material |
| Medicinal plants | Common | Optional restorative crafting |
| Mossy stone | Common | Foundations and themed masonry |
| Common ores | Limited | Standard tools and reinforcement |
| Rare ruin loot | Location-dependent | Exploration and raid rewards, governed by the existing loot rules |

**Palette:** Emerald #2E633D; jade #4B814C; moss #71854F; bark #634530; old stone #858A72; dappled light #E6D4A0.

![Ancient Forest concept](6-ancient-forest.jpg)

## 6. Biome transitions and procedural composition

Make regions coherent, not separate visual skins placed abruptly beside one another.

- Use gradual vegetation and climate changes: oak forests become mixed woods then pine forests; grass gives way to dry scrub or snow.
- Transition geological layers and exposed rock colours over a reasonable distance, with visible seams only when appropriate to the geology.
- Use navigable valleys, ridges, rivers, coastlines and clearings to make landscapes visually memorable and tactically interesting.
- Generate distinctive large-scale silhouettes and memorable landmarks rather than purely random terrain noise.
- Preserve a consistent voxel grid across boundaries. No biome may require its own incompatible construction grid.
- Imported regional building materials remain usable in other biomes. Players should be able to combine sandstone, oak, granite, slate and other compatible components in one fortress.

## 7. Rival clans (proposal)

Give clans visual identities through banners, structural arrangements, roof profiles and preferred material palettes. A smaller enemy outpost and a larger stronghold should share enough modular assets to feel related while differing in layout and scale.

Do not bind a clan permanently to a single biome if the procedural and enemy systems benefit from flexibility. Enemy architecture must follow the same editable grid and destruction rules as player bases. The current game design excludes undead and horror; visual variation should reinforce rival human medieval settlements and fortified warbands.

## 8. Destruction and battle scars

Destruction is a signature visual feature, not an incidental effect.

| Material | Visual response |
|---|---|
| Stone | Visible cracks, detached blocks, fragments, dust, structural collapse and rubble |
| Timber | Split beams, broken braces, scattered wood fragments and falling roof segments |
| Iron | Detached or visibly stressed reinforcement components; limited bending effects only if practical |
| Earth/rock | Excavation, displaced blocks, craters and exposed geological layers |
| Vegetation | Appropriate damage or removal of affected foliage; decorative detail should not obscure essential damage |

- A breach should agree visually with the actual missing structure. Rubble and debris must not appear to support a floating intact wall when the simulation disagrees.
- Use clear feedback for weakening structural supports, if implemented: cracks, visual shifts and restrained dust.
- After a fight, players should understand where a wall failed, what remains repairable and what needs replacing.
- Maintain persistent visible damage according to the game rules; do not reset the player's structures purely for cosmetic purposes.
- Use limited, pooled or simplified debris at distance to protect performance, without hiding consequences near the player.

## 9. Lighting, atmosphere and visual priorities

- Daylight needs to support first-person navigation and construction; shadows should not obscure placement points.
- Use biome-specific atmosphere, sky treatment and colour temperature, balanced with cohesive shared lighting.
- Settlements look inviting with amber windows, lanterns and forge light; keep light placement practical, especially in early builds.
- Use atmospheric perspective and recognisable distant silhouettes to show the scale of territory.
- Water, cloud, vegetation and particle effects can add character, but must remain subordinate to the construction and destruction experience.

## 10. Prototype implementation priorities — art direction only

The original Stage 1 mechanics remain the priority. Do not expand into six production-ready biomes before testing whether building, gravity and combat are fun.

1. **Heartlands art test:** one small voxel landscape with a timber settlement, a stone fortress and a destroyed section.
2. **Shared modular kit test:** standard blocks, wall, gatehouse and tower/wooden structure using identical materials and grid dimensions. Verify all integration checks in Section 3.
3. **Destruction art test:** destroy and repair part of the kit; review it in first-person at near and far distances.
4. **Performance test:** evaluate how visual fidelity, draw distance, geometry and debris affect the solo browser prototype.
5. **Regional expansion:** derive reusable style variants from the proven kit. Add biome-specific terrain, vegetation, materials and architecture after the core test succeeds.

### Visual-quality acceptance

The prototype is heading in the right direction when:

- The terrain is unmistakably block-based without becoming an undifferentiated sea of cubes.
- Buildings are more detailed, visually appealing and historically grounded.
- Prefabs and manually placed blocks look like the same construction system.
- Freeform construction works from the visual perspective without collisions, clipping or gaps.
- A damaged fortress has an understandable, satisfying collapse and a clear repairable state.
- The world remains legible and performs acceptably under the actual gameplay conditions.

## 11. Concept artwork guidance

The six accompanying images are original concept studies illustrating the desired art direction. They are not actual in-game screenshots, final production assets, geometry specifications or proof of engine-level collision, physics or performance.

They should communicate the intended level of terrain blockiness, architectural detailing, colour, scale and regional differences. Where a rendered detail conflicts with the universal construction grid or the existing game mechanics, the grid and confirmed gameplay requirements take precedence. Do not reproduce the exact fortress layouts; use them to establish a coherent visual vocabulary.

The approved Heartlands image is the primary art reference. The other five images are regional explorations based on it.

