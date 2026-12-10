// Debug trace: run the autopilot on one seed and print every decision.
import { createWorld } from '../game/src/world.js';
import { createAutopilot } from '../game/src/shots.js';
import { openMenu } from '../game/src/rules.js';
import { regionAt } from '../game/src/config.js';

const seed = Number(process.argv[2] ?? 10);
const maxSteps = Number(process.argv[3] ?? 60);
const state = createWorld(seed);
const pilot = createAutopilot(state);
console.log(`seed ${seed}: quest=${state.quest.type} start=(${state.player.x},${state.player.y}) clue region 2`);
for (let i = 0; i < maxSteps && !state.over; i += 1) {
  const p = state.player;
  const before = { x: p.x, y: p.y, hp: p.hp, w: p.warmth, turn: state.turn, region: regionAt(p.x, p.y) };
  if (state.menu) {
    pilot.resolveMenu();
    console.log(`t${before.turn} MENU hp=${before.hp} w=${before.w} -> (${p.x},${p.y}) hp=${p.hp} w=${p.warmth} menu=${!!state.menu}`);
    continue;
  }
  const ok = pilot.act();
  openMenu(state);
  console.log(`t${before.turn} (${before.x},${before.y}) R${before.region} hp=${before.hp} w=${before.w} act=${ok} -> (${p.x},${p.y}) R${regionAt(p.x, p.y)} hp=${p.hp} w=${p.warmth} menu=${!!state.menu} log=${JSON.stringify(state.log[state.log.length - 1])}`);
  if (!ok) {
    console.log('  ACT RETURNED FALSE — stuck. clueFound=' + state.clueFound + ' questDone=' + state.questDone);
    break;
  }
}
console.log(`end: over=${JSON.stringify(state.over)} turns=${state.turn} kills=${state.kills} regions=${state.visited.size}`);
