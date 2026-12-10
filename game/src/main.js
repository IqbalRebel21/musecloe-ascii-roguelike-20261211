// Boot and the one loop for When the Mountain Calls. Screens: title, play,
// paused, over. ?seed=N fixes the mountain. ?shot=cover|encounter|return|end
// (with &seed=N) stages that scene from the real rules instead of running the
// loop, paints it twice and sets window.__shotReady for a screenshot.
import { createWorld } from './world.js';
import { createRandom, hashSeed } from './rng.js';
import { movePlayer, interact, useHerbs, turnBack, waitTurn, openMenu, chooseMenu } from './rules.js';
import { createRenderer } from './render.js';
import { createInput, ACTION } from './input.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
let state = createWorld(seed);
let screen = 'title';

function sizeCanvas() {
  const wide = screen === 'title' || screen === 'over';
  document.body.classList.toggle('wide', wide);
  canvas.width = wide ? window.innerWidth : Math.min(960, window.innerWidth - 320);
  canvas.height = window.innerHeight - 80;
  if (canvas.height < 480) canvas.height = 480;
}

function paint() {
  sizeCanvas();
  renderer.draw(state, screen);
}

function runShot(name) {
  const result = stageShot(name, state);
  state = result.state;
  screen = result.screen;
  let painted = 0;
  function paintShot() {
    paint();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paintShot);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paintShot);
}

function runGame() {
  const input = createInput(window);
  let last = performance.now();

  function startGame() {
    state = createWorld(seed);
    screen = 'play';
    paint();
  }

  function endGame() {
    screen = 'over';
    paint();
  }

  function afterAction() {
    if (state.over) {
      endGame();
      return;
    }
    // Standing beside a monster opens the encounter choice.
    const menu = openMenu(state);
    input.setMenuOpen(!!menu);
    paint();
  }

  function handleAction(action) {
    if (screen === 'title') {
      if (action === ACTION.CONFIRM) startGame();
      else if (action === ACTION.NEWSEED) {
        state = createWorld(Math.floor(Math.random() * 4294967296));
        paint();
      }
      return;
    }
    if (screen === 'over') {
      if (action === ACTION.RESTART) startGame();
      return;
    }
    if (screen !== 'play') return;
    if (state.menu) {
      if (action === ACTION.ATTACK) chooseMenu(state, 'attack');
      else if (action === ACTION.BAIT) chooseMenu(state, 'bait');
      else if (action === ACTION.FIRE) chooseMenu(state, 'fire');
      else if (action === ACTION.RETREAT) chooseMenu(state, 'retreat');
      else if (action === ACTION.UP) movePlayer(state, 0, -1);
      else if (action === ACTION.DOWN) movePlayer(state, 0, 1);
      else if (action === ACTION.LEFT) movePlayer(state, -1, 0);
      else if (action === ACTION.RIGHT) movePlayer(state, 1, 0);
      afterAction();
      return;
    }
    switch (action) {
      case ACTION.UP: movePlayer(state, 0, -1); break;
      case ACTION.DOWN: movePlayer(state, 0, 1); break;
      case ACTION.LEFT: movePlayer(state, -1, 0); break;
      case ACTION.RIGHT: movePlayer(state, 1, 0); break;
      case ACTION.USE: interact(state); break;
      case ACTION.HERBS: useHerbs(state); break;
      case ACTION.TURNBACK: turnBack(state); break;
      case ACTION.WAIT: waitTurn(state); break;
      default: break;
    }
    afterAction();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 16) return;
    last = now;
    const actions = input.take();
    for (const action of actions) handleAction(action);
    if (screen === 'play' || screen === 'title' || screen === 'over') paint();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      paint();
    } else if (!document.hidden && screen === 'paused') {
      screen = 'play';
      paint();
    }
  });
  window.addEventListener('resize', paint);
  paint();
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
