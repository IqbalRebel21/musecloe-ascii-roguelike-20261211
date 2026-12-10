# When the Mountain Calls: The ASCII Roguelike

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/IqbalRebel21/musecloe-ascii-roguelike-20261211/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/IqbalRebel21/musecloe-ascii-roguelike-20261211/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

Entry for the make.fun bounty **When the Mountain Calls: The ASCII Roguelike** — climb nine regions to the Summit Shrine, finish one quest, and get back down alive.

## The one rule: STAY WARM OR DIE

Warmth is a second health bar. Every turn in the open cold drains it, blizzards drain double, the cleared trail shelters you, and campfires warm you. Freeze at 0 warmth and you lose 1 HP a turn.

## What is in the mountain

- **9 regions** on a 60×39 map (Base Camp → Summit Shrine), each with its own campfire, supply cache and hidden trap — **34–36 points of interest** per world.
- **3 quests**, one per seed: recover the Sunstone Relic, break the Curse of the White Pass (ember from the eternal flame), or drive out the Beast of the Pass. A carved stone in Region 2 always tells the truth about the quest — target, region and gear needed.
- **5 monster kinds, 24–25 monsters** per world: wolves (6 HP), crows, ice sprites (chill your warmth), trolls (14 HP, slow), and the Beast (24 HP — only full damage in firelight).
- **3 NPCs**: the Old Guide at Base Camp, the Hermit of the Falls, the Shrine Keeper — each with a line that helps.
- **3 endings**: victory (quest done, back in Base Camp), death, or turn back (press T in Base Camp).
- **Gear that shapes decisions**: torch (+2 vs wolf/sprite), iron pick (opens the icefall gate, +1 vs troll), rope (spans the chasm), fur cloak (blizzard shelter), herbs and meat (bait a wolf away).
- **The pass changes behind you**: once the quest is done, an avalanche seals one gate, a crack opens a new way, 6 fresh monsters spawn, and a snowstorm swallows one region.
- **4 screenshots**, each staged by playing the real rules forward from seed 1 — title, an ordinary wolf encounter with its real choice menu, the changed pass on the way home, and the victory screen.

## Play it

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Arrows / WASD to move · G use · U herbs · T turn back · Space wait · R restart. `?seed=N` fixes the mountain; `?shot=cover|encounter|return|end&seed=N` stages a scene.

## Test it

```sh
node tools/selftest.mjs 1 20   # world generation, combat rules, 20 autoplay runs
```

Autopilot wins on seeds 1 and 16 (seed 1: victory in 428 turns, 14 kills, 5 of 9 regions). All invariant checks pass: 9 regions reachable with gear, 9 caches, 9 campfires, 3 NPCs, 9 traps, 24–25 monsters per world.
