# Ember Banner — Tactics of the Ashen Vale

[![make.fun](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/feriyansyahlubis/turn-based-tactics-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/feriyansyahlubis/turn-based-tactics-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

Six heroes. Five battlefields. One banner that will not burn.

**Ember Banner** is a complete, original turn-based tactics game that runs in a desktop browser from static files — no network, no build step, no libraries. Command the Ember Banner across the Ashen Vale: out-think raiders, cultists and wraiths, hold the Banner Point, survive the Emberwood ambush, break Captain Rook, and face the two-phase Pyre Tyrant.

## How to play

Serve the `game/` folder with any static server (or open `game/index.html`) in desktop Chrome.

- **Turn order:** units act fastest-first (SPD) — the bar at the top always shows who is next.
- **Deploy:** before each battle, click a hero then a green tile to rearrange your formation (swap or move), then Begin.
- **Move:** bright blue tiles show where the active hero can go (terrain costs); the red rim is attack reach. Hover shows the path — hover an enemy in reach to preview the combat forecast from the best tile.
- **Attack:** after moving, click a red enemy for the combat forecast (damage, hit %, crit %, counterattack), click again to strike.
- **Terrain matters:** forest/ruin cover, high ground (+hit, +1 range), wayforts heal, water and walls block, roads are fast.
- **Abilities [Q]:** Shield Wall, Thorn Volley (3×3), Ember Nova (cross AoE), Tide Mend (heal), Gale Charge (dash-strike), Venom Strike (poison).
- **Danger zone [G]** shows every tile enemies can hit next turn. **Undo [U]** a move before acting, **F** drinks a draught. Hold **Space** (or the 2× button) to fast-forward enemy turns. **Tab** inspects enemies, **E** ends the turn, **P** pauses, **M** mutes, **H** opens help. Level-up boons are chosen with **1/2/3**.
- **Campaign:** 5 chapters with varied objectives (rout / seize-and-hold / survive / boss), XP and level-up boon choices, gold and a war-camp shop between battles, progress saved in `localStorage`.

Keyboard (WASD/arrows + Enter/Esc, including menus, deployment, boons and the end screen) and mouse/touch are both fully supported. All art is drawn in canvas, all sound is WebAudio-synthesised — everything is original and offline.

## Structure

- `game/index.html` — entry point (1280×800 canvas, scales to fit)
- `game/src/data.js` — terrain, hero classes, enemy kinds, campaign maps, shop
- `game/src/engine.js` — pure battle engine: seeded RNG, movement BFS, forecasts, initiative, enemy AI
- `game/src/render.js` — canvas renderer: terrain, unit figures, highlights, particles, screens
- `game/src/audio.js` — WebAudio synth SFX + ember-pad ambience
- `game/src/main.js` — controller: input, turn flow, abilities, campaign persistence
- `sim.mjs` — headless balance simulator (greedy bot vs AI on the same engine): `node sim.mjs 300`
- `main.ts` — hands the game in (copies `game/` + `screenshots/` to `/output`, writes the dossier)
- `screenshots/` — real renders of the game (first is the cover)

## License

MIT — see `LICENSE`.
