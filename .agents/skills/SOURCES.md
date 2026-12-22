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
