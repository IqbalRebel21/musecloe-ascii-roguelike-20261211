// Headless gameplay test for When the Mountain Calls. Imports only the DOM-free
// modules (rng, config, quest, world, rules, shots) and checks the game the way
// a player would: generate worlds, verify the pass is whole, and autoplay whole
// runs to see whether the mountain can be climbed at all.
// Usage: node tools/selftest.mjs [firstSeed] [lastSeed]
import { createWorld, passConnected, countPOIs, regionAt } from '../game/src/world.js';
import { autoplay } from '../game/src/shots.js';
import { playerAttackDamage } from '../game/src/rules.js';
import { MONSTER_DEFS } from '../game/src/config.js';

const first = Number(process.argv[2] ?? 1);
const last = Number(process.argv[3] ?? 40);
let failures = 0;
function check(ok, label) {
  if (!ok) {
    failures += 1;
    console.log(`  FAIL: ${label}`);
  }
}

console.log(`== world generation: seeds ${first}..${last} ==`);
let poiMin = Infinity;
let poiMax = 0;
let monsterMin = Infinity;
let monsterMax = 0;
for (let seed = first; seed <= last; seed += 1) {
  const w = createWorld(seed);
  check(passConnected(w), `seed ${seed}: all 9 regions reachable with gear`);
  check(w.items.some((it) => it.kind === 'clue'), `seed ${seed}: clue stone placed`);
  check(w.items.filter((it) => it.kind === 'cache').length === 9, `seed ${seed}: 9 caches`);
  check(w.items.filter((it) => it.kind === 'fire').length === 9, `seed ${seed}: 9 campfires`);
  check(w.npcs.length === 3, `seed ${seed}: 3 NPCs`);
  check(w.traps.length === 9, `seed ${seed}: 9 traps`);
  check(w.monsters.length >= 24, `seed ${seed}: >=24 monsters (got ${w.monsters.length})`);
  if (w.quest.type === 'relic') check(w.items.some((it) => it.kind === 'relic'), `seed ${seed}: relic placed`);
  if (w.quest.type === 'curse') {
    check(w.items.some((it) => it.kind === 'cairn'), `seed ${seed}: cairn placed`);
    check(w.items.some((it) => it.kind === 'flame'), `seed ${seed}: eternal flame placed`);
  }
  if (w.quest.type === 'beast') check(w.monsters.some((m) => m.kind === 'beast'), `seed ${seed}: beast placed`);
  const pois = countPOIs(w);
  poiMin = Math.min(poiMin, pois);
  poiMax = Math.max(poiMax, pois);
  monsterMin = Math.min(monsterMin, w.monsters.length);
  monsterMax = Math.max(monsterMax, w.monsters.length);
}
console.log(`  POIs per world: ${poiMin}..${poiMax}; monsters: ${monsterMin}..${monsterMax}`);

console.log('== combat rules ==');
{
  const w = createWorld(1);
  const beast = w.monsters.find((m) => m.kind === 'beast') ?? { kind: 'beast', x: 5, y: 5, hp: 24, maxHp: 24 };
  // Stand the player on open ground far from any campfire (no fire within 3).
  const { fireWithin } = await import('../game/src/world.js');
  let placed = false;
  for (let y = 2; y < 37 && !placed; y += 1) {
    for (let x = 2; x < 58 && !placed; x += 1) {
      if (!fireWithin(w, x, y, 3)) {
        w.player.x = x;
        w.player.y = y;
        placed = true;
      }
    }
  }
  check(placed, 'found open ground away from fire for the cold test');
  const cold = playerAttackDamage(w, beast);
  check(cold <= 2, `beast takes half damage in the cold (got ${cold})`);
  // Stand the player beside a campfire and the beast burns full.
  const fire = w.items.find((it) => it.kind === 'fire');
  w.player.x = fire.x;
  w.player.y = fire.y;
  const warm = playerAttackDamage(w, beast);
  check(warm === 5, `beast takes full damage in firelight (got ${warm})`);
  // A wolf dazzled by firelight takes +2 (5 base + 2).
  const wolf = { kind: 'wolf', x: fire.x + 1, y: fire.y, hp: 6, maxHp: 6 };
  const dazzled = playerAttackDamage(w, wolf);
  check(dazzled === 7, `wolf near fire takes +2 dazzled damage (got ${dazzled})`);
  const sprite = { kind: 'sprite', hp: 5, maxHp: 5 };
  check(MONSTER_DEFS.sprite.chill === 3, 'ice sprite chills 3 warmth');
}

console.log(`== autoplay: seeds ${first}..${last} ==`);
const wins = [];
const deaths = [];
const stuck = [];
for (let seed = first; seed <= last; seed += 1) {
  const r = autoplay(seed);
  const tag = r.over ? `${r.over.outcome} (${r.over.reason})` : r.stuck ? 'STUCK' : 'gave up';
  console.log(`  seed ${seed} [${r.questDone ? 'quest' : 'no-quest'}]: ${tag}, ${r.turns} turns, ${r.kills} kills, ${r.regions}/9 regions, hp ${r.hp}, warmth ${r.warmth}`);
  if (r.over?.outcome === 'victory') wins.push(seed);
  else if (r.over?.outcome === 'death') deaths.push(seed);
  else stuck.push(seed);
}
console.log(`  victories: ${wins.length} (${wins.join(', ') || 'none'})`);
console.log(`  deaths: ${deaths.length}; stuck/unfinished: ${stuck.length} (${stuck.join(', ') || 'none'})`);
console.log(failures === 0 ? 'SELFTEST: all invariant checks passed' : `SELFTEST: ${failures} invariant check(s) FAILED`);
process.exitCode = failures === 0 ? 0 : 1;
