# Ash’s World

A browser-based portfolio, arcade, and workshop. The lookout is the directory for 30 standalone project sites.

## Run locally

```sh
npm ci
npm run dev
npx tsc --noEmit
npm run build
```

Publish the entire `dist/` directory. Configure your static host to serve `index.html` for `/projects/*` routes; `vercel.json` provides this rewrite for Vercel. Project URLs such as `/projects/neon-snake` and `/projects/budget-ledger/guide` can be opened directly and shared.

Each project runs in the browser. Quest progress, personal bests, and applicable workspace records are stored on the current device. Use the tools’ export controls where available to keep a copy of your data. The café, storefront, and SaaS concepts demonstrate interactions only: they do not charge payments, send messages, or create real orders or accounts.

## Pinefall (3D open-world prototype)

Open `/pinefall` or choose **Pinefall · Open World** in the directory. The WebGL scene is loaded only on that route. A WebGL 2 browser is required; the original Maze Runner remains playable without it. Use WASD or the touch joystick to move, drag to orbit the camera, use Space to jump (or brake in the rover), and use E to interact. Restore the three relays, then report to Pinefall Outpost. Progress stays in the current browser.

Original 3D assets are in `public/world/*.glb`. To rebuild them with headless Blender (Python 3.11 for the Blender module, and `npm ci` for gltfpack):

```sh
python3 tools/setup_blender.py
/tmp/blender-env/bin/blender --background --python tools/blender/build_assets.py -- [names...]
```

Sound effects are synthesized by `tools/audio/synth_sfx.py public/world/sfx`, and `tools/audio/radio_voice.py RAW_DIR public/world/voices` turns clean speech into the Dispatch radio clips (run both with `/tmp/blender-env/bin/python`). The voice recordings and the dialogue portraits in `public/world/portraits/` are AI-generated. Hosts must serve `index.html` for `/pinefall` in addition to `/projects/*`.

### Pinefall district activities

Follow the roads to **Willowbend Village** and **Northbridge City**. Plant carrots in the eight marked farm beds, wait about 16 seconds, harvest them, then sell them to Ivo at the city market. Talk to residents and observe deer, sheep, and ducks from nearby. Press **J** to open the field journal. Fast travel to a settlement becomes available on the map after you discover it. Farm inventory, deliveries, sightings, conversations, and settlement discoveries are saved locally along with relay progress. Movable crates are session props and reset when the game reloads.

### Pinefall mobile controls

Start dragging in the lower-left movement area to place the floating analog joystick. Move it partway to walk, or all the way to auto-sprint. Use a second finger to drag the camera on the open playfield. Jump, sprint toggle, interact, and recenter are separate buttons. In the rover, the layout switches to left/right steering and holdable drive, reverse, and brake pedals. Open **Control settings** from the top bar for sensitivity, vertical inversion, left-handed layout, and the auto-sprint toggle. Keyboard controls remain available; press **C** to recenter the camera.

### Juniper Crossing and traffic

Follow the northwest road beyond Slatewatch Peak, or track Juniper Crossing from the map. The playable world is 680 meters across. Walk through the open doorways at the outpost, Willowbend, Ember Shore and Juniper Crossing; roofs cut away when you are inside. City towers are exterior scenery.

Northbridge has a delivery van and a touring car on traffic loops. Approach a stopped car and use the context action to take over. The parked pickup at Juniper Crossing is available without a driver. The last vehicle you controlled is saved with its position; traffic otherwise resets on reload.

### The Valley Is Listening

Restore the three relays and report to Pinefall Outpost to unlock an additional three-mission story. The objective tracker and journal show the next step: recover the survey dispatch in Juniper Crossing, transmit a warning from Glasswater Harbor, and align the Frostline Observatory beacon. Story progress is saved locally. Existing relay saves remain compatible.

Pine, aspen, cedar, and willow grow in different regions. Foxes and hares can be observed and logged in the wildlife journal alongside the original wildlife survey.

At Glasswater, broadcast the warning, open the shelter and secure the boats in either order, then confirm the all-clear at the signal desk. The warning and preparations are saved separately. Rain is regional, the crew heads for shelter, and the outer dock closes until the all-clear.

### Frontier horses

The Willowbend road camp and Juniper Crossing camp both have saddled horses. Approach and interact to mount or dismount. On keyboard, steer with `A/D`, move with `W/S`, hold `Shift` to gallop, and use `Space` to slow. On touch, use the riding controls; holding Ride builds to a gallop. Horses stay where you leave them and their positions are saved independently of the rover. Reloading puts you back on foot.
