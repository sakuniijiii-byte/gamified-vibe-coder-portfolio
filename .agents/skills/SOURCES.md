# Maze development references

Downloaded directly as documentation (no external installers or scripts executed).

- [ag-kit](https://github.com/vudovn/ag-kit/tree/549ba3dc2eb1d40fccb5b6d792eba4101c80cd69/.agents/skills/game-development): 2d-games, 3d-games, game-art, game-audio, game-design, mobile-games, pc-games, web-games.
- [Awesome Gamedev Agent Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/2edd54a2af7234030770e862b155057df79988be/skills/disciplines): game-feel, level-design, procedural-gen.

## How the references informed Maze Runner

- **Level design / game design:** introduce the first relic on the critical path; move later relics to optional branches; gate progression on the recovered relic, never put it behind the gate.
- **Procedural generation:** stable per-realm seed; BFS critical path and route par; same-world links; seed sweep tests.
- **2D / 3D / art:** shared tile collision and objective positions in isometric and first-person views; DDA wall renderer; color and shape communicate goal, relic and map fog.
- **Game audio / game feel:** opt-in footsteps, discovery and gate cues; smoother time-based camera motion and reduced-motion support; clear status feedback.
- **Mobile / PC / web:** touch joystick and keyboard retained, mapped physical gamepad support, optional full-map assist, no new runtime dependency, early idle stop for the first-person renderer.

# Three.js game development skills (added 2026-12-22)

Copied as files at the commits below. No installers or bundled scripts were run.

- [threejs-game-skills](https://github.com/majidmanzarpour/threejs-game-skills/tree/def2d5b2525bde4cfc1a4f4be33049f7a09c60c9/skills) (MIT): start with `threejs-game-director`, which routes to gameplay, graphics, VFX, UI, debugging, QA and the 3D, image and audio generators.
- [Threejs-Awesome-Graphics-Agent-Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills/tree/9384ecd3073733427b21748eb07d10b288142392/skills) (MIT): lighting and GI, shadows, color grading, ambient occlusion, bloom, image pipeline, terrain, camera direction, visual validation. The larger example-heavy skills were left out.
- [Awesome Gamedev Agent Skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills/tree/2edd54a2af7234030770e862b155057df79988be/skills/disciplines) (Apache-2.0): performance optimization, physics tuning, camera systems, game AI, behavior trees, input systems, shader programming.

**Paid services:** `threejs-3d-generator`, `threejs-image-generator` and `threejs-audio-generator` call Tripo, Gemini and ElevenLabs when `TRIPO_API_KEY`, `GEMINI_API_KEY` or `ELEVENLABS_API_KEY` is set. Those calls cost money, so ask the project owner before making them.

**Tools in `package.json`:** `@dimforge/rapier3d-compat` (physics), `three-mesh-bvh` (fast raycasts and collision), `gltfpack` (model compression), `lil-gui` (live tuning), `stats-gl` (frame timing), `spectorjs` (WebGL frame capture), `@playwright/test` (browser tests; run `npx playwright install chromium` once). Pinefall does not import any of them yet.

# Blender and 3D asset skills (added 2026-12-22)

Copied as files at the commits below. No installers or bundled scripts were run.

- [blender-game-skills](https://github.com/majidmanzarpour/blender-game-skills/tree/f5a1a73aad4a75911185df76dcafd60b1a506c6d) (MIT): `blender-image-to-3d`, a gated image-to-mesh pipeline for Blender 4.2+.
- [blender-skills](https://github.com/EL4CTEO/blender-skills/tree/164b01d081a3a45920402b527c0dddb4b02a3b14) (MIT): `blender-core`, `blender-hardsurface-modeling`, `blender-character-rigging`, `blender-game-optimization`, `blender-export-pipelines`, `blender-asset-qa`. They target Blender 5.2+; `blender-core/scripts/run_in_blender.py` evaluates input, so read it before use.
- [dream-loop](https://github.com/achimala/dream-loop/tree/9bddb901f7d071cfefdd21e264267c757177a9df) (MIT): generate a target screenshot, then match it. Its optional fal.ai path needs a paid `FAL_KEY`.

**What Pinefall actually uses:** the models come from `tools/blender/build_assets.py`, run through the Blender 5.0.1 Python module that `tools/setup_blender.py` installs (newer Blender modules need Python 3.13). No paid service is involved: dialogue portraits and Dispatch voice lines were made with the assistant's built-in image and speech tools, and sound effects are synthesized by `tools/audio/synth_sfx.py`.
