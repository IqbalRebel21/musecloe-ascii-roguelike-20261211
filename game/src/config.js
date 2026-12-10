// Tuning and constants for When the Mountain Calls. One place for every number
// the design argues about, so balance changes never hide inside the logic.
export const MAP_W = 60;
export const MAP_H = 39;
export const REGION_W = 20;
export const REGION_H = 13;
export const REGIONS_ACROSS = 3;
export const REGIONS_DOWN = 3;

export const PLAYER_MAX_HP = 20;
export const PLAYER_MAX_WARMTH = 20;
// Warmth lost per turn: 1 in the open, 2 in a blizzard region, 0 sheltering.
export const WARMTH_OPEN = 1;
export const WARMTH_BLIZZARD = 2;
export const WARMTH_FIRE = 3; // warmth regained per turn beside a campfire
export const FREEZE_DAMAGE = 1; // hp lost per turn at 0 warmth

// Canvas cells: 60 cols x 39 rows at 16x18 fills a 960x702 map.
export const CELL_W = 16;
export const CELL_H = 18;

export const COLORS = {
  bg: '#0b1220',
  panel: '#131c2e',
  panelEdge: '#2c3e5c',
  text: '#dfe8f5',
  dim: '#8fa3c0',
  gold: '#ffd94a',
  hp: '#ff6b6b',
  warmth: '#ff9a3c',
  player: '#ffd94a',
  fire: '#ff9a3c',
  wall: '#5a6b84',
  floor: '#c7d3e6',
  trail: '#e8c87a',
  pine: '#4c9a5f',
  water: '#6fc3e8',
  quest: '#7fd4ff',
  danger: '#ff5a5a',
  changed: '#e58cff',
};

/** Region 1 is the bottom-left camp; region 9 is the top-right summit. */
export const REGION_NAMES = [
  '', // index 0 unused
  'Base Camp',
  'Pine Hollow',
  'Windcut Ridge',
  'Frozen Falls',
  'The Chasm',
  "Crows' Roost",
  'Icefall Stair',
  'Blizzard Bowl',
  'Summit Shrine',
];

/** Region number from a map tile: rows run top (7,8,9) to bottom (1,2,3). */
export function regionAt(x, y) {
  const rx = Math.floor(x / REGION_W);
  const ry = Math.floor(y / REGION_H);
  return ry * REGIONS_ACROSS + rx + 1;
}

export function regionRect(region) {
  const n = region - 1;
  const rx = n % REGIONS_ACROSS;
  const ry = Math.floor(n / REGIONS_ACROSS);
  return { x0: rx * REGION_W, y0: ry * REGION_H, x1: rx * REGION_W + REGION_W - 1, y1: ry * REGION_H + REGION_H - 1 };
}

/** Monster kinds: glyph, name, health, damage, aggro radius, colour. */
export const MONSTER_DEFS = {
  wolf: { glyph: 'w', name: 'Wolf', hp: 6, dmg: 3, aggro: 8, color: '#d8b45a' },
  crow: { glyph: 'c', name: 'Crow', hp: 3, dmg: 1, aggro: 10, color: '#9aa7bd' },
  sprite: { glyph: 's', name: 'Ice Sprite', hp: 5, dmg: 2, aggro: 6, color: '#7fd4ff', chill: 3 },
  troll: { glyph: 't', name: 'Rock Troll', hp: 14, dmg: 5, aggro: 5, color: '#c98f6b', slow: true },
  beast: { glyph: 'B', name: 'The Beast', hp: 24, dmg: 5, aggro: 7, color: '#ff5a5a' },
};

/** Gear kinds the caches hand out, in plain words for the HUD. */
export const GEAR_DEFS = {
  torch: { name: 'Torch', glyph: 'i', blurb: '+2 damage vs wolves and sprites; lights the dark; reveals traps' },
  cloak: { name: 'Fur Cloak', glyph: 'C', blurb: 'Warmth drains 1 less per turn' },
  pick: { name: 'Iron Pick', glyph: 'P', blurb: 'Breaks the icefall gate; +1 damage vs trolls' },
  rope: { name: 'Rope', glyph: 'R', blurb: 'Crosses the chasm gate' },
  herbs: { name: 'Herbs', glyph: 'h', blurb: 'Press U: heal 6 HP' },
  meat: { name: 'Meat', glyph: 'm', blurb: 'Bait: wolves wander off' },
  brand: { name: 'Ember Brand', glyph: 'e', blurb: 'An ember from the eternal flame; breaks the curse' },
};

/** What each region's cache always holds (plus a coin-flip bonus). */
export const CACHE_LOOT = {
  1: ['meat', 'meat'],
  2: ['torch'],
  3: ['herbs', 'herbs'],
  4: ['rope'],
  5: ['meat', 'herbs'],
  6: ['cloak'],
  7: ['pick'],
  8: ['herbs', 'herbs'],
  9: ['meat', 'herbs'],
};
