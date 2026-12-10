// The mountain itself: seeded generation of the nine-region pass, and the pure
// map queries (tiles, regions, pathfinding) every other module reads. No DOM,
// no turns, no combat here — rules.js owns what happens on a turn.
import {
  MAP_W, MAP_H, REGION_W, REGION_H, regionAt, regionRect, REGION_NAMES,
  MONSTER_DEFS, CACHE_LOOT,
} from './config.js';
import { createRandom } from './rng.js';
import { questForSeed } from './quest.js';

export { regionAt };

// Tiles the player can stand on (gates I/C need gear; rules.js enforces that).
const FLOOR_TILES = new Set(['.', ',', '=', '+', '~', 'O', 'A']);
// Tiles that block movement entirely.
const SOLID_TILES = new Set(['#', '^', 'T', '*', '?', 'f', 'x', '%', 'I', 'C', 'G', 'H', 'K']);

function carveRoom(tiles, rect) {
  for (let y = rect.y0 + 1; y < rect.y1; y += 1) {
    for (let x = rect.x0 + 1; x < rect.x1; x += 1) tiles[y][x] = '.';
  }
}

/** The shared walls between two regions, and where a gate may sit on them. */
function sharedWall(a, b) {
  const ra = regionRect(a);
  const rb = regionRect(b);
  if (ra.x1 + 1 === rb.x0) return { vertical: true, x: ra.x1, y0: ra.y0 + 2, y1: ra.y1 - 2 }; // a left of b
  if (rb.x1 + 1 === ra.x0) return { vertical: true, x: rb.x1, y0: rb.y0 + 2, y1: rb.y1 - 2 };
  if (ra.y1 + 1 === rb.y0) return { vertical: false, y: ra.y1, x0: ra.x0 + 2, x1: ra.x1 - 2 }; // a above b
  if (rb.y1 + 1 === ra.y0) return { vertical: false, y: rb.y1, x0: rb.x0 + 2, x1: rb.x1 - 2 };
  return null;
}

function neighbours(region) {
  const out = [];
  const n = region - 1;
  const rx = n % 3;
  const ry = Math.floor(n / 3);
  if (rx > 0) out.push(region - 1);
  if (rx < 2) out.push(region + 1);
  if (ry > 0) out.push(region - 3);
  if (ry < 2) out.push(region + 3);
  return out;
}

/** The gated pairs: [regionA, regionB, gateTile, gateName]. */
const GATED = [
  [5, 8, 'C', 'the chasm'],
  [7, 8, 'I', 'the icefall'],
];

function gateTileFor(a, b) {
  for (const [ga, gb, tile] of GATED) {
    if ((ga === a && gb === b) || (ga === b && gb === a)) return tile;
  }
  return '+';
}

function randomFloorSpot(rng, tiles, region, avoid) {
  const r = regionRect(region);
  for (let tries = 0; tries < 200; tries += 1) {
    const x = rng.int(r.x0 + 2, r.x1 - 2);
    const y = rng.int(r.y0 + 2, r.y1 - 2);
    if (tiles[y][x] !== '.') continue;
    if (avoid.some((p) => Math.abs(p.x - x) + Math.abs(p.y - y) < 3)) continue;
    return { x, y };
  }
  // Crowded region: take any open floor tile rather than placing nothing.
  for (let y = r.y0 + 2; y <= r.y1 - 2; y += 1) {
    for (let x = r.x0 + 2; x <= r.x1 - 2; x += 1) {
      if (tiles[y][x] === '.') return { x, y };
    }
  }
  return null;
}

/** Build a fresh world from a seed. Deterministic: same seed, same mountain. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const quest = questForSeed(seed);
  const tiles = [];
  for (let y = 0; y < MAP_H; y += 1) tiles.push(new Array(MAP_W).fill('#'));
  for (let region = 1; region <= 9; region += 1) carveRoom(tiles, regionRect(region));

  // Gates between neighbouring regions (R6-R9 has no gate: the summit is
  // reached through the Blizzard Bowl, or not at all without gear). The wall
  // between two regions is two tiles thick, so a gate punches both tiles.
  const gates = {};
  for (let region = 1; region <= 9; region += 1) {
    for (const other of neighbours(region)) {
      if (other <= region) continue;
      if (region === 6 && other === 9) continue;
      const wall = sharedWall(region, other);
      if (!wall) continue;
      const tile = gateTileFor(region, other);
      let cells;
      let entries;
      if (wall.vertical) {
        // wall.x is the left region's right edge; the right region starts at +1.
        const gy = rng.int(wall.y0, wall.y1);
        cells = [{ x: wall.x, y: gy }, { x: wall.x + 1, y: gy }];
        const left = regionRect(region).x1 === wall.x ? region : other;
        const right = left === region ? other : region;
        entries = { [left]: { x: wall.x - 1, y: gy }, [right]: { x: wall.x + 2, y: gy } };
      } else {
        // wall.y is the upper region's bottom edge; the lower region starts at +1.
        const gx = rng.int(wall.x0, wall.x1);
        cells = [{ x: gx, y: wall.y }, { x: gx, y: wall.y + 1 }];
        const upper = regionRect(region).y1 === wall.y ? region : other;
        const lower = upper === region ? other : region;
        entries = { [upper]: { x: gx, y: wall.y - 1 }, [lower]: { x: gx, y: wall.y + 2 } };
      }
      for (const cell of cells) tiles[cell.y][cell.x] = tile;
      const key = `${Math.min(region, other)}-${Math.max(region, other)}`;
      gates[key] = { x: cells[0].x, y: cells[0].y, cells, entries, tile, regions: [region, other], open: tile === '+' };
    }
  }

  const state = {
    seed,
    seedLabel: `MTN-${String(1000 + ((seed % 9000) + 9000) % 9000)}`,
    quest,
    rng,
    tiles,
    gates,
    turn: 0,
    clueFound: false,
    questDone: false,
    changed: false,
    stormRegion: null,
    banner: '',
    log: [],
    monsters: [],
    items: [],
    npcs: [],
    traps: [],
    visited: new Set([1]),
    kills: 0,
    gearFound: 0,
    player: null,
    start: null,
    over: null,
    menu: null,
  };

  // Trails: each region's gates joined to its centre, so the eye reads the way.
  for (let region = 1; region <= 9; region += 1) {
    const r = regionRect(region);
    const cx = Math.floor((r.x0 + r.x1) / 2);
    const cy = Math.floor((r.y0 + r.y1) / 2);
    for (const other of neighbours(region)) {
      if (region === 6 && other === 9) continue;
      const key = `${Math.min(region, other)}-${Math.max(region, other)}`;
      const g = gates[key];
      if (!g || !g.entries[region]) continue;
      let { x, y } = g.entries[region];
      while (x !== cx) {
        if (tiles[y][x] === '.') tiles[y][x] = '=';
        x += x < cx ? 1 : -1;
      }
      while (y !== cy) {
        if (tiles[y][x] === '.') tiles[y][x] = '=';
        y += y < cy ? 1 : -1;
      }
    }
  }

  // Terrain dressing per region.
  for (let region = 1; region <= 9; region += 1) {
    const r = regionRect(region);
    const rocks = rng.int(3, 5);
    for (let i = 0; i < rocks; i += 1) {
      const spot = randomFloorSpot(rng, tiles, region, [{ x: Math.floor((r.x0 + r.x1) / 2), y: Math.floor((r.y0 + r.y1) / 2) }]);
      if (spot) tiles[spot.y][spot.x] = '^';
    }
    const pines = region === 8 || region === 9 ? 1 : rng.int(2, 4);
    for (let i = 0; i < pines; i += 1) {
      const spot = randomFloorSpot(rng, tiles, region, []);
      if (spot) tiles[spot.y][spot.x] = 'T';
    }
    for (let i = 0; i < 8; i += 1) {
      const spot = randomFloorSpot(rng, tiles, region, []);
      if (spot) tiles[spot.y][spot.x] = ',';
    }
  }
  // The Frozen Falls has an icy stream to cross.
  {
    const r = regionRect(4);
    const y = rng.int(r.y0 + 3, r.y1 - 3);
    for (let x = r.x0 + 2; x < r.x1 - 1; x += 1) {
      if (tiles[y][x] === '.' || tiles[y][x] === ',') tiles[y][x] = '~';
    }
  }

  // One campfire and one cache per region; one hidden trap per region.
  for (let region = 1; region <= 9; region += 1) {
    const fire = randomFloorSpot(rng, tiles, region, []);
    if (fire) {
      tiles[fire.y][fire.x] = '*';
      state.items.push({ kind: 'fire', x: fire.x, y: fire.y, region });
    }
    const cache = randomFloorSpot(rng, tiles, region, fire ? [fire] : []);
    if (cache) {
      tiles[cache.y][cache.x] = '$';
      state.items.push({ kind: 'cache', x: cache.x, y: cache.y, region, loot: CACHE_LOOT[region].slice(), taken: false });
    }
    const trap = randomFloorSpot(rng, tiles, region, []);
    if (trap) state.traps.push({ x: trap.x, y: trap.y, region, revealed: false, sprung: false });
  }

  // Clue stone (the true clue) in Pine Hollow; lore stones elsewhere.
  {
    const spot = randomFloorSpot(rng, tiles, 2, []);
    if (spot) {
      tiles[spot.y][spot.x] = '?';
      state.items.push({ kind: 'clue', x: spot.x, y: spot.y, region: 2, taken: false });
    }
    for (const region of [5, 7]) {
      const lore = randomFloorSpot(rng, tiles, region, []);
      if (lore) {
        tiles[lore.y][lore.x] = '?';
        state.items.push({ kind: 'lore', x: lore.x, y: lore.y, region, taken: false });
      }
    }
    const shrine = randomFloorSpot(rng, tiles, 9, []);
    if (shrine) {
      tiles[shrine.y][shrine.x] = '?';
      state.items.push({ kind: 'shrine', x: shrine.x, y: shrine.y, region: 9, taken: false });
    }
  }

  // Quest targets.
  if (quest.type === 'relic') {
    const spot = randomFloorSpot(rng, tiles, 9, []);
    if (spot) {
      tiles[spot.y][spot.x] = 'O';
      state.items.push({ kind: 'relic', x: spot.x, y: spot.y, region: 9, taken: false });
    }
  }
  if (quest.type === 'curse') {
    const cairn = randomFloorSpot(rng, tiles, 8, []);
    if (cairn) {
      tiles[cairn.y][cairn.x] = 'A';
      state.items.push({ kind: 'cairn', x: cairn.x, y: cairn.y, region: 8, taken: false });
    }
    const flame = randomFloorSpot(rng, tiles, 5, []);
    if (flame) {
      tiles[flame.y][flame.x] = 'f';
      state.items.push({ kind: 'flame', x: flame.x, y: flame.y, region: 5, taken: false });
    }
  }

  // Monsters by region theme.
  const spawns = {
    1: ['wolf'],
    2: ['wolf', 'wolf'],
    3: ['wolf', 'wolf', 'crow'],
    4: ['crow', 'crow', 'sprite'],
    5: ['sprite', 'sprite', 'crow'],
    6: ['crow', 'crow', 'troll'],
    7: ['sprite', 'sprite', 'troll'],
    8: ['sprite', 'sprite', 'sprite'],
    9: ['wolf', 'wolf', 'wolf'],
  };
  let monsterId = 0;
  for (let region = 1; region <= 9; region += 1) {
    for (const kind of spawns[region]) {
      const spot = randomFloorSpot(rng, tiles, region, []);
      if (!spot) continue;
      const def = MONSTER_DEFS[kind];
      state.monsters.push({
        id: monsterId++,
        kind,
        x: spot.x,
        y: spot.y,
        hp: def.hp,
        maxHp: def.hp,
        distracted: 0,
        region,
      });
    }
  }
  if (quest.type === 'beast') {
    const spot = randomFloorSpot(rng, tiles, 9, []);
    if (spot) {
      const def = MONSTER_DEFS.beast;
      state.monsters.push({ id: monsterId++, kind: 'beast', x: spot.x, y: spot.y, hp: def.hp, maxHp: def.hp, distracted: 0, region: 9 });
    }
  }

  // NPCs: the Guide at Base Camp, the Hermit at the Falls, the Keeper at the Shrine.
  const npcSpots = [
    { kind: 'guide', region: 1, glyph: 'G' },
    { kind: 'hermit', region: 4, glyph: 'H' },
    { kind: 'keeper', region: 9, glyph: 'K' },
  ];
  for (const npc of npcSpots) {
    const spot = randomFloorSpot(rng, tiles, npc.region, []);
    if (!spot) continue;
    tiles[spot.y][spot.x] = npc.glyph;
    state.npcs.push({ kind: npc.kind, glyph: npc.glyph, x: spot.x, y: spot.y, region: npc.region, talked: false });
  }

  // The adventurer starts at Base Camp, beside its fire.
  const fire1 = state.items.find((it) => it.kind === 'fire' && it.region === 1);
  const start = fire1 ? { x: fire1.x, y: fire1.y - 1 } : { x: 3, y: 36 };
  if (tiles[start.y][start.x] !== '.' && tiles[start.y][start.x] !== '=') {
    start.x = 3;
    start.y = 36;
  }
  state.start = start;
  state.player = {
    x: start.x,
    y: start.y,
    hp: 20,
    maxHp: 20,
    warmth: 20,
    maxWarmth: 20,
    gear: { torch: 0, cloak: 0, pick: 0, rope: 0, herbs: 2, meat: 1, brand: 0 },
  };
  state.log.push(`Seed ${state.seedLabel}. Quest: ${quest.name}.`);
  state.log.push('Find the carved stone in Pine Hollow — it tells the truth.');
  return state;
}

// ---- queries ----

export function inBounds(x, y) {
  return x >= 0 && x < MAP_W && y >= 0 && y < MAP_H;
}

export function tileAt(state, x, y) {
  if (!inBounds(x, y)) return '#';
  return state.tiles[y][x];
}

export function setTile(state, x, y, ch) {
  if (inBounds(x, y)) state.tiles[y][x] = ch;
}

export function monsterAt(state, x, y) {
  return state.monsters.find((m) => m.x === x && m.y === y) ?? null;
}

export function npcAt(state, x, y) {
  return state.npcs.find((n) => n.x === x && n.y === y) ?? null;
}

export function itemAt(state, x, y) {
  return state.items.find((it) => it.x === x && it.y === y) ?? null;
}

export function trapAt(state, x, y) {
  return state.traps.find((t) => t.x === x && t.y === y) ?? null;
}

export function isSolidTile(ch) {
  return SOLID_TILES.has(ch);
}

/** Can the player ever stand here (ignoring monsters)? gearOpen: I/C count as open. */
export function tileWalkable(state, x, y, gearOpen = false) {
  const ch = tileAt(state, x, y);
  if (FLOOR_TILES.has(ch)) return true;
  if (gearOpen && (ch === 'I' || ch === 'C')) return true;
  return false;
}

/** Adjacent (4-way) tiles of a position. */
export function neighboursOf(x, y) {
  return [
    { x: x + 1, y },
    { x: x - 1, y },
    { x, y: y + 1 },
    { x, y: y - 1 },
  ];
}

/** Is a campfire within `radius` (Chebyshev: beside counts, diagonals included)? */
export function fireWithin(state, x, y, radius) {
  for (const it of state.items) {
    if (it.kind !== 'fire') continue;
    if (Math.max(Math.abs(it.x - x), Math.abs(it.y - y)) <= radius) return it;
  }
  return null;
}

/** Nearest campfire to a tile (Manhattan distance). */
export function nearestFire(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const it of state.items) {
    if (it.kind !== 'fire') continue;
    const d = Math.abs(it.x - x) + Math.abs(it.y - y);
    if (d < bestD) {
      bestD = d;
      best = it;
    }
  }
  return best;
}

/**
 * Cheapest path from (sx, sy) to (tx, ty) for the player (Dijkstra over the
 * 60x39 map: tiny, so a plain list stands in for a heap). Monsters block the
 * way (except the target tile itself) unless `ignoreMonsters` is set; gated
 * tiles count as open only when `gearOpen` is true. `costFn(state, x, y)` is
 * the cost of stepping onto a tile — the default charges 1 everywhere, while
 * the player's own routing charges the cold: the cleared trail costs nothing,
 * open snow costs 1, the icy stream and a blizzard cost more. Returns a list
 * of steps, or null when unreachable.
 */
export function findPath(state, sx, sy, tx, ty, gearOpen = false, ignoreMonsters = false, costFn = null) {
  if (sx === tx && sy === ty) return [];
  const cost = costFn ?? (() => 1);
  const key = (x, y) => y * MAP_W + x;
  const dist = new Map([[key(sx, sy), 0]]);
  const prev = new Map();
  const done = new Set();
  // A binary heap of tiles, keyed by their distance (the map is small, but
  // the autopilot calls this hundreds of times a run: a heap, not a scan).
  const heap = [];
  const heapDist = (node) => dist.get(key(node.x, node.y)) ?? Infinity;
  function heapPush(node) {
    heap.push(node);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heapDist(heap[parent]) <= heapDist(node)) break;
      heap[i] = heap[parent];
      i = parent;
    }
    heap[i] = node;
  }
  function heapPop() {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        const right = left + 1;
        let smallest = i;
        if (left < heap.length && heapDist(heap[left]) < heapDist(heap[smallest])) smallest = left;
        if (right < heap.length && heapDist(heap[right]) < heapDist(heap[smallest])) smallest = right;
        if (smallest === i) break;
        const tmp = heap[i];
        heap[i] = heap[smallest];
        heap[smallest] = tmp;
        i = smallest;
      }
    }
    return top;
  }
  heapPush({ x: sx, y: sy });
  while (heap.length > 0) {
    const cur = heapPop();
    const curKey = key(cur.x, cur.y);
    if (done.has(curKey)) continue;
    done.add(curKey);
    if (cur.x === tx && cur.y === ty) {
      const steps = [];
      let at = { x: tx, y: ty };
      while (!(at.x === sx && at.y === sy)) {
        steps.unshift(at);
        at = prev.get(key(at.x, at.y));
      }
      return steps;
    }
    for (const n of neighboursOf(cur.x, cur.y)) {
      if (!inBounds(n.x, n.y)) continue;
      const k = key(n.x, n.y);
      if (done.has(k)) continue;
      const isTarget = n.x === tx && n.y === ty;
      if (!isTarget && !ignoreMonsters && monsterAt(state, n.x, n.y)) continue;
      if (!isTarget && !tileWalkable(state, n.x, n.y, gearOpen)) continue;
      const nd = (dist.get(curKey) ?? Infinity) + cost(state, n.x, n.y);
      if (nd < (dist.get(k) ?? Infinity)) {
        dist.set(k, nd);
        prev.set(k, cur);
        heapPush(n);
      }
    }
  }
  return null;
}

/** The warmth a route costs, step by step (for comparing candidate routes). */
export function pathCost(state, path, costFn) {
  if (!path) return Infinity;
  let total = 0;
  for (const step of path) total += costFn(state, step.x, step.y);
  return total;
}

/** Is every region reachable from the start (the pass is whole)? */
export function passConnected(state) {
  for (let region = 1; region <= 9; region += 1) {
    const r = regionRect(region);
    const cx = Math.floor((r.x0 + r.x1) / 2);
    const cy = Math.floor((r.y0 + r.y1) / 2);
    if (!findPath(state, state.start.x, state.start.y, cx, cy, true)) return false;
  }
  return true;
}

/** Count the interactive points (fires, caches, stones, shrines, NPCs, traps). */
export function countPOIs(state) {
  const spots = state.items.filter((it) => it.kind === 'fire' || it.kind === 'cache' || it.kind === 'clue' || it.kind === 'lore' || it.kind === 'shrine' || it.kind === 'flame' || it.kind === 'relic' || it.kind === 'cairn').length;
  return spots + state.npcs.length + state.traps.length;
}

export function regionName(region) {
  return REGION_NAMES[region] ?? `Region ${region}`;
}
