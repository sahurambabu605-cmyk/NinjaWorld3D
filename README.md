# NinjaWorld 3D

An anime-style 3D open-world ninja adventure for desktop and Android browsers, built with Three.js and plain JavaScript. No build step.

## Play it on your computer

Browsers block JavaScript modules opened straight from a file, so use a small local server:

```bash
git clone https://github.com/sahurambabu605-cmyk/NinjaWorld3D.git
cd NinjaWorld3D
python3 -m http.server 8000     # or: npx serve
```

Open <http://localhost:8000>. Three.js (r160) is bundled in `vendor/`, so nothing is downloaded from elsewhere.

To try it on a phone on the same Wi-Fi, open `http://<your-computer's-IP>:8000`.

## Publish with GitHub Pages

1. Open the repository on GitHub and go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose branch **main**, folder **/ (root)**, then **Save**.
4. Wait a minute or two, then open <https://sahurambabu605-cmyk.github.io/NinjaWorld3D/>.

Every push to `main` republishes the site. On Android, open the link in Chrome; use the ⋮ menu → **Add to Home screen** (or **Install app**) to get a fullscreen, landscape app.

## Screen orientation

The game is landscape only on phones and tablets. Tapping **New Game** or **Continue** goes fullscreen and locks landscape through the Screen Orientation API. Where a browser refuses (iPhone Safari, many in-app browsers), a message asks the player to turn the device, and the game pauses until they do.

## Controls

| Action | Touch | Keyboard |
|---|---|---|
| Move (gentle push walks) | Left joystick | WASD / arrows, C toggles walking |
| Vault a fence or crate | Sprint into it, or Jump beside it | Shift into it, or Space |
| Look | Drag the screen | Drag with mouse, Q / R |
| Attack (3-hit combo) | Attack | J |
| Jump / double jump | Jump | Space |
| Dodge / sprint | Tap / hold Dash | L / Shift |
| Block (time it for a perfect block) | Block | K |
| Use / switch ability | Special / 🔁, or tap the ability bar | I / U, 1–5 |
| Potion | 🧪 | H |
| Talk | Talk button | E |
| Inventory, map, pause | 🎒, minimap, ⏸ | B, M, Esc |

## What's in the game

- A 1.2 km world: rolling meadows, mountains, stepped cliffs, a river, a lake and waterfall, forests and connecting roads
- Leafstone Village with timber houses, tiled roofs, market square, gates, palisade and walking townsfolk
- Landmarks (a five-storey pagoda, a giant tree, the waterfall), two hidden caves and four enemy strongholds
- Wind in grass and leaves, drifting petals, moving clouds, reflective water, moving sun shadows, dust and footsteps by surface, chakra and impact effects, camera shake
- Original anime characters with painted faces, layered hair, fingers, cloth folds and cel shading. Every villager has their own look: the Kage, shopkeepers, children, elders, academy students and their teacher, gate guards, medics and village ninja
- The Kage's office on the ground floor of the great hall
- Seven kinds of enemy, including the boss and an optional legendary fight near the great tree
- A wardrobe (pause menu or inventory) for your hairstyle and clothing colours
- Six main quests ending in a boss fight, plus three side quests
- Five abilities; shadow clone and lightning are unlocked by quests
- Levels, coins, a shop, inventory, pickups and treasure chests
- Day and night, rain, storms, snow and fog, synthesised music and sound
- Autosave to `localStorage`. Saves made on the earlier, smaller map keep all progress and restart in the village.

All models and textures are generated in code, so there are no asset files to download.

## Movement and camera

Speed builds up and bleeds off, turns widen as you go faster, and reversing at a run means braking first. Long drops end in a roll or a heavy landing. The camera sits over the right shoulder, widens at a sprint and drifts back behind you.

## Graphics settings

Pause menu → **Visual style**: **Cinematic** (default: smooth shading, bloom, sun shafts, colour grading; contact shading on High) or **Anime** (hard cel steps and outlines).

Pause menu → **Graphics quality**. **Auto** starts at a medium level and lowers resolution, then detail, if frames are slow. **Low** turns off shadows and cinematic finishing and shortens detail distances.

How some effects are done: ambient occlusion is baked into vertex colours, and water reflects the sky and sun (not the surrounding scenery).

## Project layout

```
index.html, css/       page and styles
js/boot.js, main.js    loading and game loop
js/core/               input, audio, saving, maths
js/world/              terrain, vegetation, buildings, water, sky, physics
vendor/                Three.js r160 (MIT licence)
js/character/          body, face, hair, animation, and the list of who looks like what (catalog.js)
js/entities/           models, player, enemies, NPCs, effects, camera
js/game/               quest data and progression
js/ui/                 HUD, minimap, menus
tests/                 automated playthrough
```

## Tests

With Node, Playwright and Chrome installed:

```bash
node tests/run.mjs [screenshot-folder]     # gameplay, saves, touch, landscape layout
node tests/look.mjs <screenshot-folder>    # views around the world, with draw-call counts
node tests/gallery.mjs <screenshot-folder> # every character and pose, side by side
node tests/ingame.mjs <screenshot-folder>  # characters inside the running game
```

They run in headless desktop Chrome with software graphics. They do **not** measure frame rate on a real phone.
