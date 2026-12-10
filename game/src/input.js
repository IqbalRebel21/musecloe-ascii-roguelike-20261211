// Keyboard input for When the Mountain Calls. One keypress is one action; the
// main loop drains the queue one action per frame, so held keys repeat at the
// operating system's own rate and every turn is deliberate.
export const ACTION = {
  UP: 'up',
  DOWN: 'down',
  LEFT: 'left',
  RIGHT: 'right',
  CONFIRM: 'confirm',
  USE: 'use',
  HERBS: 'herbs',
  TURNBACK: 'turnback',
  WAIT: 'wait',
  RESTART: 'restart',
  ATTACK: 'attack',
  BAIT: 'bait',
  FIRE: 'fire',
  RETREAT: 'retreat',
  NEWSEED: 'newseed',
};

const KEYMAP = {
  ArrowUp: ACTION.UP,
  ArrowDown: ACTION.DOWN,
  ArrowLeft: ACTION.LEFT,
  ArrowRight: ACTION.RIGHT,
  w: ACTION.UP,
  s: ACTION.DOWN,
  a: ACTION.LEFT,
  d: ACTION.RIGHT,
  W: ACTION.UP,
  S: ACTION.DOWN,
  A: ACTION.LEFT,
  D: ACTION.RIGHT,
  k: ACTION.UP,
  j: ACTION.DOWN,
  h: ACTION.LEFT,
  l: ACTION.RIGHT,
  K: ACTION.UP,
  J: ACTION.DOWN,
  H: ACTION.LEFT,
  L: ACTION.RIGHT,
  Enter: ACTION.CONFIRM,
  ' ': ACTION.WAIT,
  '.': ACTION.WAIT,
  g: ACTION.USE,
  G: ACTION.USE,
  u: ACTION.HERBS,
  U: ACTION.HERBS,
  t: ACTION.TURNBACK,
  T: ACTION.TURNBACK,
  r: ACTION.RESTART,
  R: ACTION.RESTART,
  n: ACTION.NEWSEED,
  N: ACTION.NEWSEED,
  b: ACTION.BAIT,
  B: ACTION.BAIT,
  f: ACTION.FIRE,
  F: ACTION.FIRE,
};

/** Menu keys are single letters that only mean something while a menu is open. */
const MENU_KEYS = {
  a: ACTION.ATTACK,
  A: ACTION.ATTACK,
  b: ACTION.BAIT,
  B: ACTION.BAIT,
  f: ACTION.FIRE,
  F: ACTION.FIRE,
  r: ACTION.RETREAT,
  R: ACTION.RETREAT,
};

export function createInput(target) {
  const queue = [];
  function onKey(event) {
    // A menu is open: its letters choose, arrows still move (and close it).
    const menuOpen = target.__menuOpen === true;
    const action = menuOpen && MENU_KEYS[event.key] ? MENU_KEYS[event.key] : KEYMAP[event.key];
    if (!action) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    queue.push(action);
  }
  target.addEventListener('keydown', onKey);
  return {
    take() {
      return queue.splice(0, queue.length);
    },
    setMenuOpen(open) {
      target.__menuOpen = open;
    },
  };
}
