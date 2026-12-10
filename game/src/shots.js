// The autopilot and the screenshot scenes. The autopilot plays the real rules
// forward from a fresh world — same movement, same combat, same warmth — so
// every screenshot is what a short game really looks like, and the same seed
// always gives the same frame. The scenes: cover (title), encounter (an
// ordinary fight with its real choice), return (the pass changed behind you),
// end (the run's outcome). No DOM here except through the state; node can
// import the autopilot too, for the self-test.
import { regionAt, MONSTER_DEFS } from './config.js';
import { createWorld, monsterAt, itemAt, tileAt, tileWalkable, findPath, pathCost, nearestFire, fireWithin, neighboursOf } from './world.js';
import { movePlayer, interact, useHerbs, waitTurn, openMenu, chooseMenu, adjacentMonsters, log, playerAttackDamage } from './rules.js';

/**
 * What a step costs the climber: the cleared trail is sheltered (free), open
 * snow costs 1 warmth, the icy stream and a blizzard cost more. Routing by
 * this cost is how the autopilot — and a smart player — reads the mountain.
 */
export function warmthCost(state, x, y) {
  const ch = tileAt(state, x, y);
  if (ch === '=' || ch === '+') return 0;
  let c = 1;
  if (ch === '~') c += 1;
  const region = regionAt(x, y);
  if (region === 8 || state.stormRegion === region) c += 1;
  return c;
}

/** The autopilot: one decision per call, playing the real rules. */
export function createAutopilot(state) {
  function hasGear(kind) {
    return (state.player.gear[kind] ?? 0) > 0;
  }

  // The autopilot's memory: once it picks a destination it sticks to it
  // until the job is done. Recomputing "the nearest cache" every turn made
  // it flip between two equally far caches and walk back and forth forever
  // (seeds 2 and 19 both ping-ponged for 1200 turns). A goal is abandoned
  // only when it is done, or when no progress is made toward it for 50 turns
  // (30 for a herb fetch) — long enough to allow detours around walls.
  let goalKey = null;
  let herbKey = null;
  let goalStall = 0;
  let herbStall = 0;

  function goalTarget(key) {
    // Resolve a goal key to today's coordinates (the beast wanders, so its
    // tile is looked up fresh; caches and quest items never move).
    if (key === 'clue') {
      const clue = state.items.find((it) => it.kind === 'clue');
      return clue ? { kind: 'adjacent', x: clue.x, y: clue.y, interact: true } : null;
    }
    if (key === 'gear:rope' || key === 'gear:pick') {
      const region = key === 'gear:rope' ? 4 : 7;
      const cache = state.items.find((it) => it.kind === 'cache' && it.region === region && !it.taken);
      return cache ? { kind: 'adjacent', x: cache.x, y: cache.y, interact: true } : null;
    }
    if (key === 'flame') {
      const flame = state.items.find((it) => it.kind === 'flame' && !it.taken);
      return flame ? { kind: 'adjacent', x: flame.x, y: flame.y, interact: true } : null;
    }
    if (key === 'relic') {
      const relic = state.items.find((it) => it.kind === 'relic' && !it.taken);
      return relic ? { kind: 'tile', x: relic.x, y: relic.y } : null;
    }
    if (key === 'cairn') {
      const cairn = state.items.find((it) => it.kind === 'cairn' && !it.taken);
      return cairn ? { kind: 'tile', x: cairn.x, y: cairn.y } : null;
    }
    if (key === 'beast') {
      const beast = state.monsters.find((m) => m.kind === 'beast');
      return beast ? { kind: 'monster', x: beast.x, y: beast.y } : null;
    }
    if (key === 'start') return { kind: 'tile', x: state.start.x, y: state.start.y };
    if (key && key.startsWith('herbs:')) {
      const region = Number(key.slice(6));
      const cache = state.items.find((it) => it.kind === 'cache' && it.region === region && !it.taken);
      return cache ? { kind: 'adjacent', x: cache.x, y: cache.y, interact: true } : null;
    }
    return null;
  }

  function goalValid(key) {
    // Still worth chasing? A goal is done when its cache is opened, its
    // item taken, its monster dead, or the phase it belongs to has passed.
    if (!key) return false;
    if (key === 'clue') return !state.clueFound;
    if (key === 'gear:rope' || key === 'gear:pick') return !hasGear('pick') && !hasGear('rope');
    if (key === 'flame') return !hasGear('brand');
    if (key === 'relic' || key === 'cairn') return !state.questDone;
    if (key === 'beast') return !state.questDone && state.monsters.some((m) => m.kind === 'beast');
    if (key === 'start') return true;
    if (key.startsWith('herbs:')) return state.player.gear.herbs === 0;
    return false;
  }

  function goalDistance(target) {
    // How far the player is from being done with this goal: for an adjacent
    // or monster goal, standing beside the target is distance 0.
    const p = state.player;
    if (!target) return Infinity;
    const d = Math.abs(p.x - target.x) + Math.abs(p.y - target.y);
    if (target.kind === 'adjacent' || target.kind === 'monster') return Math.max(0, d - 1);
    return d;
  }

  function pathToAdjacent(tx, ty, gearOpen, ignoreMonsters = false) {
    // The cheapest route (by warmth) to a walkable tile beside (tx, ty).
    // The player's own tile is not a destination: standing on it already
    // means the target is beside you, and a zero-length path reads as stuck.
    let best = null;
    let bestCost = Infinity;
    for (const n of neighboursOf(tx, ty)) {
      if (n.x === state.player.x && n.y === state.player.y) continue;
      // The neighbour itself must be somewhere the player can stand: the
      // pathfinder's target bypass would otherwise hand back a route onto a
      // pine, a rock or a fire, and the first step would refuse.
      if (!tileWalkable(state, n.x, n.y, gearOpen)) continue;
      if (!ignoreMonsters && monsterAt(state, n.x, n.y)) continue;
      const path = findPath(state, state.player.x, state.player.y, n.x, n.y, gearOpen, ignoreMonsters, warmthCost);
      if (!path) continue;
      const c = pathCost(state, path, warmthCost);
      if (c < bestCost) {
        bestCost = c;
        best = path;
      }
    }
    return best;
  }

  function stepAlong(path) {
    if (!path || path.length === 0) return false;
    const p = state.player;
    const next = path[0];
    const ch = tileAt(state, next.x, next.y);
    if (ch === 'I' || ch === 'C') {
      // A gated tile: open it with the gear instead of walking into it.
      if (hasGear('pick') || hasGear('rope')) return interact(state);
      return false;
    }
    // A monster on the next step: bump-attack it instead of giving up.
    return movePlayer(state, next.x - p.x, next.y - p.y);
  }

  function goToTile(tx, ty) {
    const gearOpen = hasGear('pick') || hasGear('rope');
    let path = findPath(state, state.player.x, state.player.y, tx, ty, gearOpen, false, warmthCost);
    if (!path) path = findPath(state, state.player.x, state.player.y, tx, ty, gearOpen, true, warmthCost);
    if (!path) path = findPath(state, state.player.x, state.player.y, tx, ty, false, false, warmthCost);
    if (!path) path = findPath(state, state.player.x, state.player.y, tx, ty, false, true, warmthCost);
    return stepAlong(path);
  }

  function goToAdjacent(tx, ty) {
    const gearOpen = hasGear('pick') || hasGear('rope');
    let path = pathToAdjacent(tx, ty, gearOpen);
    if (!path) path = pathToAdjacent(tx, ty, gearOpen, true);
    if (!path) path = pathToAdjacent(tx, ty, false);
    if (!path) path = pathToAdjacent(tx, ty, false, true);
    return stepAlong(path);
  }

  function objective() {
    const p = state.player;
    const quest = state.quest;
    if (!state.clueFound) {
      const clue = state.items.find((it) => it.kind === 'clue');
      if (clue) return { key: 'clue', kind: 'adjacent', x: clue.x, y: clue.y, interact: true };
    }
    if (!state.questDone) {
      if (!hasGear('pick') && !hasGear('rope')) {
        // The high pass needs pick or rope: take whichever cache is closer.
        const pickCache = state.items.find((it) => it.kind === 'cache' && it.region === 7 && !it.taken);
        const ropeCache = state.items.find((it) => it.kind === 'cache' && it.region === 4 && !it.taken);
        const options = [pickCache, ropeCache].filter(Boolean);
        let best = null;
        let bestLen = Infinity;
        for (const cache of options) {
          const path = pathToAdjacent(cache.x, cache.y, false);
          if (path && path.length < bestLen) {
            bestLen = path.length;
            best = cache;
          }
        }
        if (best) return { key: best.region === 4 ? 'gear:rope' : 'gear:pick', kind: 'adjacent', x: best.x, y: best.y, interact: true };
      }
      if (quest.type === 'curse' && !hasGear('brand')) {
        const flame = state.items.find((it) => it.kind === 'flame');
        if (flame && !flame.taken) return { key: 'flame', kind: 'adjacent', x: flame.x, y: flame.y, interact: true };
      }
      if (quest.type === 'relic') {
        const relic = state.items.find((it) => it.kind === 'relic' && !it.taken);
        if (relic) return { key: 'relic', kind: 'tile', x: relic.x, y: relic.y };
      }
      if (quest.type === 'curse') {
        const cairn = state.items.find((it) => it.kind === 'cairn' && !it.taken);
        if (cairn) return { key: 'cairn', kind: 'tile', x: cairn.x, y: cairn.y };
      }
      if (quest.type === 'beast') {
        const beast = state.monsters.find((m) => m.kind === 'beast');
        if (beast) return { key: 'beast', kind: 'monster', x: beast.x, y: beast.y };
      }
    }
    // Quest done (or nothing left to chase): walk home to Base Camp.
    return { key: 'start', kind: 'tile', x: state.start.x, y: state.start.y };
  }

  /** The main objective, sticky: keep the chosen destination until it is done. */
  function stickyObjective() {
    const fresh = objective();
    if (!fresh) return null;
    if (goalKey && goalValid(goalKey)) {
      const kept = goalTarget(goalKey);
      if (kept) return { ...kept, key: goalKey };
    }
    goalKey = fresh.key;
    goalStall = 0;
    return fresh;
  }

  /** The herb-fetch objective, sticky the same way (one cache per region). */
  function herbObjective() {
    if (herbKey && goalValid(herbKey)) {
      const kept = goalTarget(herbKey);
      if (kept) return { ...kept, key: herbKey };
    }
    const caches = state.items.filter((it) => it.kind === 'cache' && !it.taken);
    let best = null;
    let bestCost = Infinity;
    for (const cache of caches) {
      const path = pathToAdjacent(cache.x, cache.y, hasGear('pick') || hasGear('rope'));
      if (!path) continue;
      const c = pathCost(state, path, warmthCost);
      if (c < bestCost) {
        bestCost = c;
        best = cache;
      }
    }
    if (!best) return null;
    herbKey = 'herbs:' + best.region;
    herbStall = 0;
    return { key: herbKey, kind: 'adjacent', x: best.x, y: best.y, interact: true };
  }

  /** One autopilot action. Returns false when stuck. */
  function act() {
    if (state.over) return false;
    const p = state.player;
    // Heal when hurt and herbs are at hand.
    if (p.hp <= 10 && p.gear.herbs > 0) return useHerbs(state);
    // Cold first: rest by a fire until properly warm, or head for one.
    if (fireWithin(state, p.x, p.y, 1) && p.warmth < 18) return waitTurn(state);
    if (p.warmth <= 7) {
      const fire = nearestFire(state, p.x, p.y);
      if (fire) return goToAdjacent(fire.x, fire.y);
    }
    // Hurt and out of herbs: fetch medicine from one cache (sticky, so the
    // target cannot flip between two caches every turn). Otherwise the main
    // objective, also sticky.
    let obj = null;
    let isHerb = false;
    if (p.hp <= 6 && p.gear.herbs === 0) {
      obj = herbObjective();
      isHerb = !!obj;
    }
    if (!obj) obj = stickyObjective();
    if (!obj) return false;
    const distBefore = goalDistance(obj);
    let done = false;
    if (obj.kind === 'tile') {
      if (p.x === obj.x && p.y === obj.y) done = waitTurn(state);
      else done = goToTile(obj.x, obj.y);
    } else if (obj.kind === 'adjacent') {
      const adjacent = Math.abs(p.x - obj.x) + Math.abs(p.y - obj.y) === 1;
      if (adjacent) {
        if (isHerb) herbKey = null;
        done = interact(state);
      } else {
        done = goToAdjacent(obj.x, obj.y);
      }
    } else if (obj.kind === 'monster') {
      const beast = state.monsters.find((m) => m.kind === 'beast');
      if (!beast) return false;
      const dist = Math.abs(p.x - beast.x) + Math.abs(p.y - beast.y);
      if (dist === 1) {
        // Bump-attack: step into the beast.
        done = movePlayer(state, beast.x - p.x, beast.y - p.y);
      } else {
        done = goToAdjacent(beast.x, beast.y);
      }
    }
    if (!done) return false;
    // Stall guard: if the player is not getting closer to the goal, count
    // it; past the limit, drop the goal so a fresh one is picked next turn.
    const distAfter = goalDistance(obj);
    if (distAfter >= distBefore) {
      if (isHerb) {
        herbStall += 1;
        if (herbStall >= 30) herbKey = null;
      } else {
        goalStall += 1;
        if (goalStall >= 50) goalKey = null;
      }
    } else if (isHerb) {
      herbStall = 0;
    } else {
      goalStall = 0;
    }
    return done;
  }

  /** Resolve an open encounter menu the way a careful player would. */
  function resolveMenu() {
    if (!state.menu) return false;
    const p = state.player;
    const monsters = state.menu.monsters
      .map((id) => state.monsters.find((m) => m.id === id))
      .filter(Boolean);
    const wolves = monsters.some((m) => m.kind === 'wolf');
    // A free kill first: if the first monster beside you dies to one hit
    // (torch vs wolf, pick vs troll, firelight), take it — no bite back.
    const first = monsters[0];
    if (first && first.hp <= playerAttackDamage(state, first)) return chooseMenu(state, 'attack');
    // Attack when you survive one round of everything beside you: a lone wolf
    // needs two of your hits (5 damage each) and deals one 3-damage bite back,
    // so from 4 HP up you win the trade.
    const incoming = monsters.reduce((sum, m) => sum + MONSTER_DEFS[m.kind].dmg, 0);
    if (p.hp > incoming) return chooseMenu(state, 'attack');
    if (wolves && p.gear.meat > 0) return chooseMenu(state, 'bait');
    const fire = nearestFire(state, p.x, p.y);
    if (fire && Math.abs(fire.x - p.x) + Math.abs(fire.y - p.y) <= 8) return chooseMenu(state, 'fire');
    return chooseMenu(state, 'retreat');
  }

  return { act, resolveMenu };
}

/**
 * Set `state` (a fresh world) to the named scene and return the screen to
 * draw over it. The scenes are reached by playing the real game forward.
 */
export function stageShot(name, state) {
  if (name !== 'encounter' && name !== 'return' && name !== 'end') {
    return { state, screen: 'title' };
  }
  const pilot = createAutopilot(state);
  let changeTurn = null;

  for (let i = 0; i < 1200 && !state.over; i += 1) {
    if (state.menu) {
      if (name === 'encounter') {
        const wolves = adjacentMonsters(state).some((m) => m.kind === 'wolf');
        if (wolves) break; // keep the wolf choice open for the frame
      }
      pilot.resolveMenu();
      continue;
    }
    if (!pilot.act()) break;
    openMenu(state);
    if (state.changed && changeTurn === null) changeTurn = state.turn;
    if (name === 'return' && state.changed && changeTurn !== null) {
      const backHome = regionAt(state.player.x, state.player.y) !== state.quest.targetRegion;
      if (backHome && state.turn - changeTurn >= 3) break;
    }
    if (name === 'encounter') {
      const wolves = adjacentMonsters(state).some((m) => m.kind === 'wolf');
      if (wolves && openMenu(state)) break;
    }
  }
  if (name === 'end' && state.over) return { state, screen: 'over' };
  return { state, screen: 'play' };
}

/** Play a whole run headlessly and report how it ended (for the self-test). */
export function autoplay(seed, maxTurns = 1200) {
  const state = createWorld(seed);
  const pilot = createAutopilot(state);
  let steps = 0;
  while (!state.over && steps < maxTurns) {
    steps += 1;
    if (state.menu) {
      pilot.resolveMenu();
      continue;
    }
    if (!pilot.act()) break;
    openMenu(state);
  }
  return {
    seed,
    over: state.over,
    turns: state.turn,
    steps,
    kills: state.kills,
    regions: state.visited.size,
    questDone: state.questDone,
    changed: state.changed,
    hp: state.player.hp,
    warmth: state.player.warmth,
    stuck: !state.over && steps >= maxTurns,
  };
}
