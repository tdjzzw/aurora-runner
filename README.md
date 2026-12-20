# AURORA RUNNER — dawn patrol over the fjords

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/tdjzzw/aurora-runner/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/tdjzzw/aurora-runner/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original offline 3D flight game for the make.fun "Make the best flight game" bounty.
Chase view over a polar fjord at dawn: thread eight golden rings between snow peaks
and lit fishing villages, then bring the little mail plane home onto runway 36 at
Fjordhaven. Aurora overhead, instruments lit, altitude / speed / heading on the HUD.

## Play
Open `game/index.html` in a desktop browser — no network, no external assets. Or serve
the `game/` folder with any static HTTP server. Three.js r187 is vendored locally as
`game/vendor/three.module.min.js` (mapped through the page import map); every texture,
model, terrain height, light and sound is generated procedurally at boot.

- Arrow keys / WASD — bank and pitch (mouse steers too)
- Shift / Ctrl — throttle, Space — boost
- P — pause, M — mute, R — fly again after landing or crashing

Slow below ~160 kt, wings level, and touch down on the lit strip after all eight rings
to deliver the mail. Engine hum, wind, ring chimes, landing and crash sounds are
synthesized with WebAudio.

## Rendering
- Three.js WebGL renderer, ACES filmic tone mapping, antialiasing, pixel ratio capped at 2
- Procedural fjord heightfield with vertex-coloured rock, forest, snowline and shadows
- Animated shader water with Fresnel sky reflection and a sparkling sun path
- Lofted NACA-airfoil mail plane with PBR paint, clearcoat, chrome, glass and nav lights
- Instanced pines, clapboard fishing villages with lit windows, runway with chasing
  approach lights, emissive golden rings with halo sprites, sprite clouds, shader aurora,
  stars and plane-following 2048 shadow map

## Entry layout
`main.ts` (Node 22) hands in `game/` + `screenshots/` and writes the dossier with the
vendored `vendor/makefun-game.ts`. MIT licensed; Three.js is MIT licensed.
