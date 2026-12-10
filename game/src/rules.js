// The rules of the mountain: turns, combat, warmth, gear, the quest, and the
// pass that changes behind you. Every player action costs exactly one turn.
// Imports the map from world.js; nothing here touches the DOM.
import {
  PLAYER_MAX_HP, PLAYER_MAX_WARMTH, WARMTH_OPEN, WARMTH_BLIZZARD, WARMTH_FIRE,
  FREEZE_DAMAGE, MONSTER_DEFS, GEAR_DEFS, regionAt, regionRect,
} from './config.js';
import {
  tileAt, setTile, monsterAt, npcAt, itemAt, trapAt, tileWalkable, neighboursOf,
  fireWithin, nearestFire, findPath, inBounds, regionName,
} from './world.js';
import { QUESTS, NPC_LINES, LORE_STONES, ENDINGS } from './quest.js';

export function log(state, message) {
  state.log.push(message);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

/** Monsters adjacent to the player (4-way). */
export function adjacentMonsters(state) {
  const p = state.player;
  const out = [];
  for (const n of neighboursOf(p.x, p.y)) {
    const m = monsterAt(state, n.x, n.y);
    if (m) out.push(m);
  }
  return out;
}

/** Damage the player deals to a monster, with gear and the Beast's firelight rule. */
export function playerAttackDamage(state, monster) {
  const gear = state.player.gear;
  let dmg = 5;
  if (gear.torch > 0 && (monster.kind === 'wolf' || monster.kind === 'sprite')) dmg += 2;
  if (gear.pick > 0 && monster.kind === 'troll') dmg += 1;
  if (monster.kind === 'beast') {
    // The Beast only burns in firelight: full damage within 3 of a campfire,
    // half (min 1) out in the cold.
    const fire = fireWithin(state, state.player.x, state.player.y, 3);
    if (!fire) dmg = Math.max(1, Math.floor(dmg / 2));
    return dmg;
  }
  // Any other monster dazzled by firelight takes +2: luring a fight to a
  // campfire is a real tactic, not flavour.
  if (fireWithin(state, monster.x, monster.y, 2)) dmg += 2;
  return dmg;
}

/** The player attacks the monster on (x, y). Returns true when it dies. */
export function attackMonster(state, monster) {
  const dmg = playerAttackDamage(state, monster);
  monster.hp -= dmg;
  const def = MONSTER_DEFS[monster.kind];
  if (monster.hp <= 0) {
    state.monsters = state.monsters.filter((m) => m.id !== monster.id);
    state.kills += 1;
    if (monster.kind === 'beast') {
      log(state, 'The Beast breaks and runs, howling, down into the dark.');
      completeQuest(state);
    } else {
      log(state, `You kill the ${def.name} (${dmg} damage).`);
      if (monster.kind === 'wolf' && state.rng.chance(0.5)) {
        state.player.gear.meat += 1;
        log(state, 'The wolf carried meat. You take it.');
      }
    }
    return true;
  }
  log(state, `You hit the ${def.name} for ${dmg} (${monster.hp}/${monster.maxHp} left).`);
  return false;
}

/** One monster's attack on the player. */
function monsterAttack(state, monster) {
  const def = MONSTER_DEFS[monster.kind];
  const p = state.player;
  p.hp -= def.dmg;
  let extra = '';
  if (def.chill) {
    p.warmth = Math.max(0, p.warmth - def.chill);
    extra = ` Its touch steals ${def.chill} warmth.`;
  }
  log(state, `The ${def.name} hits you for ${def.dmg}.${extra}`);
}

/** Monsters act after the player's turn: chase within aggro, attack adjacent. */
export function monsterTurn(state) {
  const p = state.player;
  for (const monster of state.monsters.slice()) {
    if (state.over) break;
    if (monster.distracted > 0) {
      monster.distracted -= 1;
      continue;
    }
    const def = MONSTER_DEFS[monster.kind];
    const dist = Math.abs(monster.x - p.x) + Math.abs(monster.y - p.y);
    if (dist > def.aggro) continue;
    if (dist === 1) {
      monsterAttack(state, monster);
      continue;
    }
    if (def.slow && state.turn % 2 === 1) continue; // trolls move every other turn
    // One step toward the player along the shortest path.
    const path = findPath(state, monster.x, monster.y, p.x, p.y, true);
    if (path && path.length > 0) {
      const step = path[0];
      if (!monsterAt(state, step.x, step.y) && !(step.x === p.x && step.y === p.y)) {
        monster.x = step.x;
        monster.y = step.y;
        monster.region = regionAt(step.x, step.y);
      }
    }
  }
}

/** Warmth at the end of a turn: fires warm, pines shelter, blizzards bite. */
export function warmthTick(state) {
  const p = state.player;
  const region = regionAt(p.x, p.y);
  const nearFire = fireWithin(state, p.x, p.y, 1);
  if (nearFire) {
    p.warmth = Math.min(PLAYER_MAX_WARMTH, p.warmth + WARMTH_FIRE);
    return;
  }
  // The cleared trail is sheltered: walking it costs no warmth.
  if (tileAt(state, p.x, p.y) === '=') return;
  const sheltered = neighboursOf(p.x, p.y).some((n) => tileAt(state, n.x, n.y) === 'T');
  if (sheltered) return;
  const blizzard = region === 8 || state.stormRegion === region;
  let drain = blizzard ? WARMTH_BLIZZARD : WARMTH_OPEN;
  if (tileAt(state, p.x, p.y) === '~') drain += 1; // wading the icy stream
  if (p.gear.cloak > 0) drain = Math.max(0, drain - 1);
  p.warmth = Math.max(0, p.warmth - drain);
  if (p.warmth === 0) {
    p.hp -= FREEZE_DAMAGE;
    log(state, 'You are freezing! Your strength ebbs with the cold.');
  }
}

/** The quest is done: the mountain answers, and the pass changes behind you. */
export function completeQuest(state) {
  if (state.questDone) return;
  state.questDone = true;
  log(state, state.quest.doneText);
  changePass(state);
}

/**
 * The changed pass: an avalanche seals the gate you came through, a crack
 * tears open elsewhere, new monsters fill the regions behind you, and a
 * snowstorm swallows one region.
 */
export function changePass(state) {
  if (state.changed) return;
  state.changed = true;
  const p = state.player;
  const target = state.quest.targetRegion;
  // Seal the gate into the target region nearest the player, then open a crack
  // in another wall of that region so the way home stays open.
  let sealed = null;
  let bestD = Infinity;
  for (const key of Object.keys(state.gates)) {
    const g = state.gates[key];
    if (!g.regions.includes(target) || !g.open) continue;
    const d = Math.abs(g.x - p.x) + Math.abs(g.y - p.y);
    if (d < bestD) {
      bestD = d;
      sealed = g;
    }
  }
  if (sealed) {
    for (const cell of sealed.cells) setTile(state, cell.x, cell.y, 'x');
    sealed.open = false;
    log(state, `An avalanche seals the gate to ${regionName(target)}! Rubble blocks the way.`);
  }
  // A crack opens in a wall of the target region that borders another region:
  // it must punch both wall tiles and land on open floor beyond.
  const rect = regionRect(target);
  const walls = [];
  for (let x = rect.x0 + 2; x <= rect.x1 - 2; x += 1) {
    walls.push({ x, y: rect.y0, dx: 0, dy: -1 });
    walls.push({ x, y: rect.y1, dx: 0, dy: 1 });
  }
  for (let y = rect.y0 + 2; y <= rect.y1 - 2; y += 1) {
    walls.push({ x: rect.x0, y, dx: -1, dy: 0 });
    walls.push({ x: rect.x1, y, dx: 1, dy: 0 });
  }
  const usable = walls.filter((w) => {
    if (tileAt(state, w.x, w.y) !== '#') return false;
    const mid = { x: w.x + w.dx, y: w.y + w.dy };
    const far = { x: w.x + w.dx * 2, y: w.y + w.dy * 2 };
    if (!inBounds(mid.x, mid.y) || !inBounds(far.x, far.y)) return false;
    if (tileAt(state, mid.x, mid.y) !== '#') return false;
    const ch = tileAt(state, far.x, far.y);
    return ch === '.' || ch === ',' || ch === '=' || ch === '+';
  });
  if (usable.length > 0) {
    const crack = usable[state.rng.int(0, usable.length - 1)];
    setTile(state, crack.x, crack.y, '+');
    setTile(state, crack.x + crack.dx, crack.y + crack.dy, '+');
    log(state, 'A crack tears open in the mountainside — a new way through.');
  }
  // New monsters fill the regions already visited.
  const visited = [...state.visited].filter((r) => r !== target);
  const kinds = ['wolf', 'crow', 'sprite'];
  let spawned = 0;
  let guard = 0;
  while (spawned < 6 && guard < 200) {
    guard += 1;
    const region = visited[state.rng.int(0, visited.length - 1)];
    const r = regionRect(region);
    const x = state.rng.int(r.x0 + 2, r.x1 - 2);
    const y = state.rng.int(r.y0 + 2, r.y1 - 2);
    if (tileAt(state, x, y) !== '.' && tileAt(state, x, y) !== ',') continue;
    if (monsterAt(state, x, y) || (x === p.x && y === p.y)) continue;
    if (Math.abs(x - p.x) + Math.abs(y - p.y) < 5) continue;
    const kind = kinds[state.rng.int(0, kinds.length - 1)];
    const def = MONSTER_DEFS[kind];
    state.monsters.push({ id: 1000 + spawned, kind, x, y, hp: def.hp, maxHp: def.hp, distracted: 0, region });
    spawned += 1;
  }
  log(state, 'The pass fills with what followed you — new shapes in the snow.');
  // A snowstorm swallows one other region.
  const others = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((r) => r !== regionAt(p.x, p.y) && r !== 8);
  if (others.length > 0) {
    state.stormRegion = others[state.rng.int(0, others.length - 1)];
    log(state, `A snowstorm swallows ${regionName(state.stormRegion)}.`);
  }
  state.banner = 'THE PASS HAS CHANGED';
}

/** End the run and record its outcome. */
export function endRun(state, outcome, reason) {
  if (state.over) return;
  const regions = state.visited.size;
  state.over = {
    outcome,
    reason,
    title: ENDINGS[outcome].title,
    line: ENDINGS[outcome].line,
    turns: state.turn,
    kills: state.kills,
    regions,
    gearFound: state.gearFound,
    quest: state.quest.name,
    questDone: state.questDone,
  };
}

/** After any player action: monsters move, warmth ticks, death and victory. */
export function endTurn(state) {
  if (state.over) return;
  state.turn += 1;
  monsterTurn(state);
  if (state.over) return;
  warmthTick(state);
  const p = state.player;
  if (p.hp <= 0) {
    const cause = p.warmth === 0 ? `Frozen in ${regionName(regionAt(p.x, p.y))}` : `Slain in ${regionName(regionAt(p.x, p.y))}`;
    endRun(state, 'death', cause);
    return;
  }
  // Victory: quest done and back in Base Camp.
  if (state.questDone && regionAt(p.x, p.y) === 1) {
    endRun(state, 'victory', 'Returned to Base Camp with the quest done.');
  }
}

/** Step on a tile's consequences: traps, the relic, the cairn. */
function stepConsequences(state) {
  const p = state.player;
  const trap = trapAt(state, p.x, p.y);
  if (trap && !trap.sprung) {
    trap.sprung = true;
    trap.revealed = true;
    setTile(state, p.x, p.y, '!');
    p.hp -= 2;
    log(state, 'A spike pit, hidden in the snow! (-2 HP)');
  }
  const item = itemAt(state, p.x, p.y);
  if (item && item.kind === 'relic' && !item.taken) {
    item.taken = true;
    setTile(state, p.x, p.y, '.');
    log(state, 'You lift the Sunstone Relic from its bed of snow.');
    completeQuest(state);
  }
  if (item && item.kind === 'cairn' && !item.taken) {
    if (p.gear.brand > 0) {
      item.taken = true;
      setTile(state, p.x, p.y, '.');
      p.gear.brand -= 1;
      log(state, 'You press the ember to the cairn. The curse breaks.');
      completeQuest(state);
    } else {
      log(state, 'The Cursed Cairn. Cold seeps from it. It needs an ember from the eternal flame.');
    }
  }
}

/**
 * Move the player one tile. Bumping a monster attacks it; gated tiles refuse
 * without gear; walls refuse. Returns true when a turn was spent.
 */
export function movePlayer(state, dx, dy) {
  if (state.over || state.menu) return false;
  const p = state.player;
  const nx = p.x + dx;
  const ny = p.y + dy;
  if (!inBounds(nx, ny)) return false;
  const monster = monsterAt(state, nx, ny);
  if (monster) {
    attackMonster(state, monster);
    endTurn(state);
    return true;
  }
  if (npcAt(state, nx, ny)) return false;
  const ch = tileAt(state, nx, ny);
  if (ch === 'I' || ch === 'C') {
    log(state, ch === 'I' ? 'The icefall bars the way. An iron pick would break it. (Stand beside it and press G.)' : 'The chasm bars the way. A rope would span it. (Stand beside it and press G.)');
    return false;
  }
  if (!tileWalkable(state, nx, ny)) return false;
  p.x = nx;
  p.y = ny;
  const region = regionAt(nx, ny);
  if (!state.visited.has(region)) {
    state.visited.add(region);
    log(state, `You enter ${regionName(region)} — Region ${region} of 9.`);
    if (region === 8) log(state, 'The Blizzard Bowl: the cold bites twice here. Wear fur.');
    if (region === 6) log(state, "Crows' Roost: dark as a cellar. A torch would help.");
  }
  stepConsequences(state);
  endTurn(state);
  return true;
}

/** The G key: use what is beside you — gates, caches, stones, flames, people. */
export function interact(state) {
  if (state.over || state.menu) return false;
  const p = state.player;
  // Gated gates first (a gate is two wall tiles thick: open both).
  for (const n of neighboursOf(p.x, p.y)) {
    const ch = tileAt(state, n.x, n.y);
    if (ch === 'I' && p.gear.pick > 0) {
      for (const g of Object.values(state.gates)) {
        if (g.cells.some((c) => c.x === n.x && c.y === n.y)) {
          for (const cell of g.cells) setTile(state, cell.x, cell.y, '+');
          g.open = true;
        }
      }
      log(state, 'You break the icefall with your pick. The stair is open.');
      endTurn(state);
      return true;
    }
    if (ch === 'C' && p.gear.rope > 0) {
      for (const g of Object.values(state.gates)) {
        if (g.cells.some((c) => c.x === n.x && c.y === n.y)) {
          for (const cell of g.cells) setTile(state, cell.x, cell.y, '+');
          g.open = true;
        }
      }
      log(state, 'You span the chasm with your rope. The way is open.');
      endTurn(state);
      return true;
    }
  }
  for (const n of neighboursOf(p.x, p.y)) {
    const item = itemAt(state, n.x, n.y);
    if (item && item.kind === 'cache' && !item.taken) {
      item.taken = true;
      setTile(state, n.x, n.y, '.');
      for (const gear of item.loot) {
        p.gear[gear] = (p.gear[gear] ?? 0) + 1;
        state.gearFound += 1;
      }
      if (state.rng.chance(0.5)) {
        const bonus = state.rng.chance(0.5) ? 'herbs' : 'meat';
        p.gear[bonus] += 1;
        state.gearFound += 1;
        item.loot.push(bonus);
      }
      const names = item.loot.map((g) => GEAR_DEFS[g].name).join(', ');
      log(state, `You open the cache: ${names}.`);
      endTurn(state);
      return true;
    }
    if (item && item.kind === 'clue' && !item.taken) {
      item.taken = true;
      state.clueFound = true;
      log(state, 'You read the carved stone. THE CLUE IS TRUE:');
      log(state, state.quest.clue);
      endTurn(state);
      return true;
    }
    if (item && item.kind === 'lore' && !item.taken) {
      item.taken = true;
      log(state, LORE_STONES[item.region]);
      endTurn(state);
      return true;
    }
    if (item && item.kind === 'shrine' && !item.taken) {
      item.taken = true;
      p.warmth = Math.min(PLAYER_MAX_WARMTH, p.warmth + 5);
      log(state, 'You pray at the shrine. Its coals warm you (+5 warmth).');
      endTurn(state);
      return true;
    }
    if (item && item.kind === 'flame' && !item.taken) {
      if (state.quest.type === 'curse') {
        item.taken = true;
        p.gear.brand += 1;
        state.gearFound += 1;
        log(state, 'You cup an ember from the eternal flame. The Ember Brand is yours.');
      } else {
        p.warmth = Math.min(PLAYER_MAX_WARMTH, p.warmth + 5);
        log(state, 'You warm your hands at the eternal flame (+5 warmth).');
      }
      endTurn(state);
      return true;
    }
    const npc = npcAt(state, n.x, n.y);
    if (npc && !npc.talked) {
      npc.talked = true;
      const line = NPC_LINES[npc.kind];
      log(state, `${line.name}: "${line.line}"`);
      for (const [gear, count] of Object.entries(line.gift)) {
        p.gear[gear] = (p.gear[gear] ?? 0) + count;
        state.gearFound += count;
      }
      endTurn(state);
      return true;
    }
  }
  log(state, 'Nothing to use here.');
  return false;
}

/** The U key: eat herbs to heal. */
export function useHerbs(state) {
  if (state.over || state.menu) return false;
  const p = state.player;
  if (p.gear.herbs <= 0) {
    log(state, 'No herbs left.');
    return false;
  }
  if (p.hp >= PLAYER_MAX_HP) {
    log(state, 'You are already hale.');
    return false;
  }
  p.gear.herbs -= 1;
  p.hp = Math.min(PLAYER_MAX_HP, p.hp + 6);
  log(state, 'You chew the bitter herbs. (+6 HP)');
  endTurn(state);
  return true;
}

/** The T key: turn back from Base Camp, ending the run alive but unfulfilled. */
export function turnBack(state) {
  if (state.over || state.menu) return false;
  const p = state.player;
  if (regionAt(p.x, p.y) !== 1) {
    log(state, 'Turn back only from Base Camp (Region 1). Press T there to end the run.');
    return false;
  }
  if (state.questDone) {
    endRun(state, 'victory', 'Returned to Base Camp with the quest done.');
    return true;
  }
  endRun(state, 'turnback', 'You walked back down, the quest undone.');
  return true;
}

/** Wait one turn (Space or .): rest, and let the fire warm you. */
export function waitTurn(state) {
  if (state.over || state.menu) return false;
  endTurn(state);
  return true;
}

// ---- the encounter choice: an ordinary fight is a real decision ----

/**
 * The choice menu opens when the player stands beside a monster: attack,
 * bait it with meat, fall back toward the nearest fire, or retreat. The
 * menu pauses the world until the player chooses.
 */
export function openMenu(state) {
  const monsters = adjacentMonsters(state);
  if (monsters.length === 0 || state.over) {
    state.menu = null;
    return null;
  }
  const names = monsters.map((m) => MONSTER_DEFS[m.kind].name).join(' and ');
  state.menu = { monsters: monsters.map((m) => m.id), names };
  return state.menu;
}

/** Resolve a menu choice. Returns true when a turn was spent. */
export function chooseMenu(state, choice) {
  if (!state.menu) return false;
  const p = state.player;
  const monsters = state.menu.monsters.map((id) => state.monsters.find((m) => m.id === id)).filter(Boolean);
  state.menu = null;
  if (choice === 'attack') {
    if (monsters.length > 0) {
      attackMonster(state, monsters[0]);
      endTurn(state);
      return true;
    }
    return false;
  }
  if (choice === 'bait') {
    if (p.gear.meat <= 0) {
      log(state, 'No meat to throw.');
      return false;
    }
    p.gear.meat -= 1;
    for (const m of state.monsters) {
      const d = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
      if (m.kind === 'wolf' && d <= 4) {
        m.distracted = 4;
        log(state, 'You throw the meat. The wolves turn away, sniffing.');
      }
    }
    endTurn(state);
    return true;
  }
  if (choice === 'fire') {
    const fire = nearestFire(state, p.x, p.y);
    if (!fire) return false;
    // Fall back to a tile beside the fire — never onto the fire itself.
    let best = null;
    let bestLen = Infinity;
    for (const n of neighboursOf(fire.x, fire.y)) {
      if (!tileWalkable(state, n.x, n.y, true)) continue;
      if (monsterAt(state, n.x, n.y)) continue;
      const path = findPath(state, p.x, p.y, n.x, n.y, true);
      if (path && path.length < bestLen) {
        bestLen = path.length;
        best = path;
      }
    }
    if (best && best.length > 0) {
      const step = best[0];
      p.x = step.x;
      p.y = step.y;
      log(state, 'You fall back toward the firelight.');
      endTurn(state);
      return true;
    }
    return false;
  }
  if (choice === 'retreat') {
    // One step that grows the distance to the nearest monster.
    let best = null;
    let bestD = -1;
    for (const n of neighboursOf(p.x, p.y)) {
      if (monsterAt(state, n.x, n.y)) continue;
      if (!tileWalkable(state, n.x, n.y, true)) continue;
      let d = Infinity;
      for (const m of state.monsters) d = Math.min(d, Math.abs(m.x - n.x) + Math.abs(m.y - n.y));
      if (d > bestD) {
        bestD = d;
        best = n;
      }
    }
    if (best) {
      p.x = best.x;
      p.y = best.y;
      log(state, 'You give ground, watching the dark.');
      endTurn(state);
      return true;
    }
    return false;
  }
  return false;
}
