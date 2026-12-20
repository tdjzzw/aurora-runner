# AURORA RUNNER — dawn patrol over the fjords

An original offline flight game for the make.fun "Make the best flight game" bounty.
Chase view over a polar fjord at dawn: thread eight golden rings between snow peaks
and lit fishing villages, then bring the little mail plane home onto the strip at
Fjordhaven. Aurora overhead, instruments lit, altitude / speed / heading on the HUD.

## Play
Open `game/index.html` in a desktop browser — no network, no assets, everything is
drawn by the one file. Or serve it: `node serve.ts` style static hosting works too.

- Arrow keys / WASD — bank and pitch (mouse steers too)
- Shift / Ctrl — throttle, Space — boost
- P — pause, M — mute, R — fly again after landing or crashing

Slow below ~160 kt, wings level, and touch down on the lit strip to deliver the mail.
Engine hum and ring chimes are synthesized with WebAudio.

## Entry layout
`main.ts` (Node 22) hands in `game/` + `screenshots/` and writes the dossier with the
vendored `vendor/makefun-game.ts`. MIT licensed.
