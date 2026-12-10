// Debug: where is the clue on a seed, and why does the autopilot stall?
import { createWorld, findPath, tileAt } from '../game/src/world.js';
import { createAutopilot } from '../game/src/shots.js';
import { openMenu } from '../game/src/rules.js';

const seed = Number(process.argv[2] ?? 15);
const state = createWorld(seed);
const clue = state.items.find((it) => it.kind === 'clue');
console.log(`seed ${seed}: clue at (${clue.x},${clue.y}) tile=${tileAt(state, clue.x, clue.y)}`);
console.log(`  clue neighbours: ${[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => `(${clue.x + dx},${clue.y + dy})=${tileAt(state, clue.x + dx, clue.y + dy)}`).join(' ')}`);
console.log(`  player start (${state.player.x},${state.player.y})`);
const pilot = createAutopilot(state);
let steps = 0;
while (!state.over && steps < 200) {
  steps += 1;
  if (state.menu) {
    pilot.resolveMenu();
    continue;
  }
  const p = state.player;
  const ok = pilot.act();
  openMenu(state);
  if (!ok) {
    console.log(`STUCK at turn ${state.turn}: player (${p.x},${p.y}) tile=${tileAt(state, p.x, p.y)}`);
    console.log(`  distance to clue: ${Math.abs(p.x - clue.x) + Math.abs(p.y - clue.y)}`);
    const path = findPath(state, p.x, p.y, clue.x, clue.y, false, true);
    console.log(`  findPath to clue (ignoreMonsters): ${path ? path.length + ' steps, first=' + JSON.stringify(path[0]) : 'null'}`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = clue.x + dx;
      const ny = clue.y + dy;
      const pp = findPath(state, p.x, p.y, nx, ny, false, true);
      console.log(`  path to clue-neighbour (${nx},${ny}) tile=${tileAt(state, nx, ny)}: ${pp ? pp.length + ' steps' : 'null'}`);
    }
    break;
  }
}
console.log(`end: turns=${state.turn} clueFound=${state.clueFound}`);
