// Test: stage each of the 4 shots on seed 1 and report the resulting state.
import { createWorld } from '../game/src/world.js';
import { stageShot } from '../game/src/shots.js';
import { regionAt } from '../game/src/config.js';

const seed = Number(process.argv[2] ?? 1);
for (const name of ['cover', 'encounter', 'return', 'end']) {
  const state = createWorld(seed);
  const { screen } = stageShot(name, state);
  const p = state.player;
  console.log(
    `${name}: screen=${screen} over=${JSON.stringify(state.over)} turn=${state.turn} kills=${state.kills} ` +
      `questDone=${state.questDone} changed=${state.changed} region=${regionAt(p.x, p.y)} ` +
      `pos=(${p.x},${p.y}) hp=${p.hp} w=${p.warmth} menu=${state.menu ? state.menu.names : 'none'}`,
  );
}
