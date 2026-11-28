# Upfall

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/zhenggangnan33-lang/make-minecraft-01/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/zhenggangnan33-lang/make-minecraft-01/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

**Upfall** is a 3D voxel sandbox in the browser where gravity is a choice. Two islands hang over a starry Rift: Underreach below, The Upfall above. Press **F** and you fall upward, roll over, and walk on the ceiling island's underside. Six Emberglass shards, one buried in each of six biomes, relight the old lantern — and the Aether in your lungs is the clock.

Mine and build with the mouse, pick from four placeable blocks, and cross the Rift by flipping. Everything you see and hear is generated in code: the block atlas is painted pixel by pixel at load, the sky is a gradient with a field of stars, and the sounds are synthesised with the Web Audio API. Three.js is vendored locally, so the game makes no network request at all.

The world is generated from a seed: **Mossgloam**, **Cinderreach** and **Glassmarsh** on the floor island, **Pale Vault**, **Hangroot** and **Frostlace** on the ceiling island, with Driftstones floating in the gap. Watch for **Riftmoths** and **Cinderlings** — they drink Aether — while **Lumenmites** drift harmlessly. Blocks include Mossloam, Emberstone, Glassmarsh, Deepstone, Palewood, Hangroot, Frostlace, Vaultstone, Riftshale, Quartzvein, Lumenmoss, Amberglass, Emberbrick and Paleplank, and eight named feats track what you have done.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser and click to fall in.

To build the hand-in without serving: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

Controls: **WASD** move, **Space** jump, **Shift** sprint, **F** flip gravity, **LMB** mine, **RMB** place, **1-4** pick a block, **R** restart, **Esc** pause.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
