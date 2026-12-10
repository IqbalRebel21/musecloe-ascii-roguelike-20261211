// Debug: log the autopilot's actions in a window around the cycle.
import { createWorld } from '../game/src/world.js';
import { createAutopilot } from '../game/src/shots.js';
import { openMenu } from '../game/src/rules.js';
import { regionAt } from '../game/src/config.js';

const seed = Number(process.argv[2] ?? 12);
const from = Number(process.argv[3] ?? 280);
const to = Number(process.argv[4] ?? 300);
const state = createWorld(seed);
const pilot = createAutopilot(state);
for (let i = 0; i < to && !state.over; i += 1) {
  const p = state.player;
  const before = { x: p.x, y: p.y, hp: p.hp, w: p.warmth, turn: state.turn };
  let what;
  if (state.menu) {
    const names = state.menu.names;
    pilot.resolveMenu();
    what = `MENU(${names})`;
  } else {
    const ok = pilot.act();
    what = ok ? 'act' : 'act=FALSE';
    openMenu(state);
  }
  if (i >= from) {
    console.log(`i${i} t${before.turn} (${before.x},${before.y}) R${regionAt(before.x, before.y)} hp=${before.hp} w=${before.w} ${what} -> (${p.x},${p.y}) hp=${p.hp} w=${p.warmth} menu=${!!state.menu} | ${state.log[state.log.length - 1]}`);
  }
}
