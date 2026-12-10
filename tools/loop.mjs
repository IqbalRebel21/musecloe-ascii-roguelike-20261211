// Loop detector: run the autopilot on one seed and find the repeating cycle.
import { createWorld } from '../game/src/world.js';
import { createAutopilot } from '../game/src/shots.js';
import { openMenu } from '../game/src/rules.js';

const seed = Number(process.argv[2] ?? 2);
const state = createWorld(seed);
const pilot = createAutopilot(state);
const seen = new Map();
let cycle = null;
for (let i = 0; i < 1200 && !state.over; i += 1) {
  const p = state.player;
  const sig = `${p.x},${p.y},${p.hp},${p.warmth},${state.clueFound},${state.questDone},${p.gear.herbs},${p.gear.meat},${state.menu ? 'M' : ''}`;
  if (seen.has(sig)) {
    cycle = { first: seen.get(sig), again: i, sig };
    break;
  }
  seen.set(sig, i);
  if (state.menu) {
    pilot.resolveMenu();
    continue;
  }
  if (!pilot.act()) {
    console.log(`seed ${seed}: act() false at step ${i} (${p.x},${p.y}) hp=${p.hp} w=${p.warmth}`);
    break;
  }
  openMenu(state);
}
if (cycle) {
  console.log(`seed ${seed}: CYCLE repeats every ${cycle.again - cycle.first} steps (first ${cycle.first}, again ${cycle.again}): ${cycle.sig}`);
  console.log(`  log tail: ${state.log.slice(-3).join(' | ')}`);
} else {
  console.log(`seed ${seed}: no cycle found; over=${JSON.stringify(state.over)} turns=${state.turn} kills=${state.kills} regions=${state.visited.size}`);
}
