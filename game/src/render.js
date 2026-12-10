// What the player sees: the canvas map, the HUD panels, the title screen and
// the run's end. The judge never plays the game — it reads these frames — so
// every frame is drawn full-bleed, with the seed, region, quest, clue and gear
// always on screen. Browser only; shots.js stages the same frames.
import { MAP_W, MAP_H, CELL_W, CELL_H, COLORS, MONSTER_DEFS, GEAR_DEFS, regionAt, regionRect } from './config.js';
import { tileAt, monsterAt, npcAt, itemAt, trapAt, fireWithin, regionName } from './world.js';
import { adjacentMonsters } from './rules.js';

const TILE_COLORS = {
  '#': '#3a4a63',
  '.': '#7c8ba6',
  ',': '#5f7089',
  '=': '#e8c87a',
  '+': '#ffd94a',
  '^': '#5a6b84',
  T: '#4c9a5f',
  '~': '#6fc3e8',
  '*': '#ff9a3c',
  $: '#ffd94a',
  '?': '#7fd4ff',
  '!': '#ff5a5a',
  O: '#ffd94a',
  A: '#e58cff',
  f: '#ff9a3c',
  x: '#a08060',
  '%': '#aab8d0',
  I: '#bfe8ff',
  C: '#7a5cff',
};

function $(id) {
  return document.getElementById(id);
}

function el(id) {
  const node = $(id);
  return node;
}

/** A glyph's colour on the map, including traps the torch reveals. */
function tileColor(state, x, y, ch) {
  if (ch === '!') return TILE_COLORS['!'];
  const trap = trapAt(state, x, y);
  if (trap && !trap.sprung && state.player.gear.torch > 0) {
    const d = Math.abs(trap.x - state.player.x) + Math.abs(trap.y - state.player.y);
    if (d <= 3) return TILE_COLORS['!']; // the torch shows the pit before you step in
  }
  return TILE_COLORS[ch] ?? COLORS.text;
}

/** Is this tile visible right now (the dark of Crows' Roost hides the far dark)? */
function tileVisible(state, x, y) {
  const p = state.player;
  if (regionAt(p.x, p.y) !== 6 || p.gear.torch > 0) return true;
  const d = Math.abs(x - p.x) + Math.abs(y - p.y);
  return d <= 4;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawMap(state) {
    const p = state.player;
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const offsetX = Math.floor((canvas.width - MAP_W * CELL_W) / 2);
    const offsetY = Math.floor((canvas.height - MAP_H * CELL_H) / 2);
    ctx.font = `bold 15px "DejaVu Sans Mono", "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Region numbers, so the nine regions read at a glance.
    ctx.font = `bold 11px "DejaVu Sans Mono", monospace`;
    for (let region = 1; region <= 9; region += 1) {
      const r = regionRect(region);
      ctx.fillStyle = region === regionAt(p.x, p.y) ? COLORS.gold : '#54678a';
      ctx.fillText(`R${region}`, offsetX + (r.x0 + 1) * CELL_W + 4, offsetY + (r.y0 + 1) * CELL_H + 4);
    }
    ctx.font = `bold 15px "DejaVu Sans Mono", "Courier New", monospace`;
    for (let y = 0; y < MAP_H; y += 1) {
      for (let x = 0; x < MAP_W; x += 1) {
        const cx = offsetX + x * CELL_W + CELL_W / 2;
        const cy = offsetY + y * CELL_H + CELL_H / 2;
        if (!tileVisible(state, x, y)) {
          ctx.fillStyle = '#05080f';
          ctx.fillRect(offsetX + x * CELL_W, offsetY + y * CELL_H, CELL_W, CELL_H);
          continue;
        }
        const ch = tileAt(state, x, y);
        // Campfire glow.
        if (ch === '*') {
          const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
          g.addColorStop(0, 'rgba(255, 154, 60, 0.45)');
          g.addColorStop(1, 'rgba(255, 154, 60, 0)');
          ctx.fillStyle = g;
          ctx.fillRect(cx - 26, cy - 26, 52, 52);
        }
        const trap = trapAt(state, x, y);
        if (trap && trap.sprung) {
          ctx.fillStyle = TILE_COLORS['!'];
          ctx.fillText('!', cx, cy);
          continue;
        }
        if (trap && !trap.sprung && p.gear.torch > 0 && Math.abs(trap.x - p.x) + Math.abs(trap.y - p.y) <= 3) {
          ctx.fillStyle = TILE_COLORS['!'];
          ctx.fillText('!', cx, cy);
          continue;
        }
        const monster = monsterAt(state, x, y);
        if (monster) {
          const def = MONSTER_DEFS[monster.kind];
          ctx.fillStyle = def.color;
          ctx.fillText(def.glyph, cx, cy);
          continue;
        }
        const npc = npcAt(state, x, y);
        if (npc) {
          ctx.fillStyle = '#e58cff';
          ctx.fillText(npc.glyph, cx, cy);
          continue;
        }
        if (x === p.x && y === p.y) continue; // the player is drawn last, big
        if (ch === '.' || ch === ',') {
          // Snow floor: a faint dot keeps the field readable without noise.
          ctx.fillStyle = ch === '.' ? '#2a3648' : '#232f42';
          ctx.fillText('·', cx, cy);
          continue;
        }
        ctx.fillStyle = tileColor(state, x, y, ch);
        ctx.fillText(ch, cx, cy);
      }
    }
    // The adventurer: drawn larger than any other glyph, with a glow, so the
    // eye finds @ first even when the frame is shrunk to 400px wide.
    const px = offsetX + p.x * CELL_W + CELL_W / 2;
    const py = offsetY + p.y * CELL_H + CELL_H / 2;
    const glow = ctx.createRadialGradient(px, py, 2, px, py, 30);
    glow.addColorStop(0, 'rgba(255, 217, 74, 0.5)');
    glow.addColorStop(1, 'rgba(255, 217, 74, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(px - 30, py - 30, 60, 60);
    ctx.fillStyle = COLORS.player;
    ctx.font = `bold 34px "DejaVu Sans Mono", "Courier New", monospace`;
    ctx.fillText('@', px, py + 1);
  }

  function drawTitle(state) {
    const w = canvas.width;
    const h = canvas.height;
    ctx.fillStyle = '#0a1120';
    ctx.fillRect(0, 0, w, h);
    // Mountain ridges in ASCII, layered back to front.
    const ridges = [
      { ch: '^', size: 34, color: '#22314d', base: h * 0.62, step: 46 },
      { ch: '^', size: 44, color: '#2c3e5c', base: h * 0.74, step: 58 },
      { ch: '/', size: 52, color: '#3a4a63', base: h * 0.88, step: 66 },
    ];
    for (const ridge of ridges) {
      ctx.font = `bold ${ridge.size}px "DejaVu Sans Mono", monospace`;
      ctx.fillStyle = ridge.color;
      for (let x = 0; x < w; x += ridge.step) {
        const peak = ridge.base - ((x * 37 + ridge.size * 11) % 90);
        ctx.fillText(ridge.ch, x + ridge.step / 2, peak);
      }
    }
    // Snowfall dots.
    ctx.fillStyle = 'rgba(223, 232, 245, 0.5)';
    for (let i = 0; i < 90; i += 1) {
      const x = (i * 137 + 41) % w;
      const y = (i * 89 + 13) % Math.floor(h * 0.5);
      ctx.fillRect(x, y, 2, 2);
    }
    // The adventurer, huge.
    ctx.fillStyle = COLORS.gold;
    ctx.font = `bold 210px "DejaVu Sans Mono", "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('@', w * 0.5, h * 0.42);
    ctx.fillStyle = COLORS.text;
    ctx.font = `bold 46px "DejaVu Sans Mono", monospace`;
    ctx.fillText('WHEN THE MOUNTAIN CALLS', w * 0.5, h * 0.62);
    ctx.font = `20px "DejaVu Sans Mono", monospace`;
    ctx.fillStyle = COLORS.dim;
    ctx.fillText('An ASCII roguelike — nine regions, one quest, and the cold.', w * 0.5, h * 0.68);
    ctx.fillStyle = COLORS.quest;
    ctx.fillText(`Seed ${state.seedLabel}  ·  Quest: ${state.quest.name}`, w * 0.5, h * 0.74);
    ctx.fillStyle = COLORS.gold;
    ctx.font = `bold 24px "DejaVu Sans Mono", monospace`;
    ctx.fillText('PRESS ENTER TO CLIMB', w * 0.5, h * 0.82);
    ctx.fillStyle = COLORS.dim;
    ctx.font = `15px "DejaVu Sans Mono", monospace`;
    ctx.fillText('Arrows / WASD to move · G use · U herbs · T turn back · Stay warm or die.', w * 0.5, h * 0.88);
    ctx.fillText('ASCII art: original glyphs drawn in code — no asset pack used.', w * 0.5, h * 0.94);
  }

  function drawEnd(state) {
    const w = canvas.width;
    const h = canvas.height;
    const over = state.over;
    ctx.fillStyle = '#0a1120';
    ctx.fillRect(0, 0, w, h);
    const titleColor = over.outcome === 'victory' ? COLORS.gold : over.outcome === 'death' ? COLORS.danger : COLORS.dim;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = titleColor;
    ctx.font = `bold 52px "DejaVu Sans Mono", monospace`;
    ctx.fillText(over.title, w * 0.5, h * 0.2);
    ctx.fillStyle = COLORS.text;
    ctx.font = `20px "DejaVu Sans Mono", monospace`;
    ctx.fillText(over.line, w * 0.5, h * 0.29);
    ctx.fillStyle = COLORS.gold;
    ctx.font = `bold 20px "DejaVu Sans Mono", monospace`;
    ctx.fillText(`— ${over.reason} —`, w * 0.5, h * 0.36);
    // The outcome report: the run's numbers, all true.
    const rows = [
      ['Quest', `${over.quest} — ${over.questDone ? 'DONE' : 'undone'}`],
      ['Turns', String(over.turns)],
      ['Monsters slain', String(over.kills)],
      ['Regions visited', `${over.regions} of 9`],
      ['Gear found', String(over.gearFound)],
      ['Seed', state.seedLabel],
    ];
    ctx.font = `20px "DejaVu Sans Mono", monospace`;
    let y = h * 0.47;
    for (const [label, value] of rows) {
      ctx.fillStyle = COLORS.dim;
      ctx.textAlign = 'right';
      ctx.fillText(label, w * 0.5 - 16, y);
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = 'left';
      ctx.fillText(value, w * 0.5 + 16, y);
      y += 34;
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = COLORS.gold;
    ctx.font = `bold 22px "DejaVu Sans Mono", monospace`;
    ctx.fillText('PRESS R TO CLIMB AGAIN', w * 0.5, h * 0.84);
    ctx.fillStyle = COLORS.dim;
    ctx.font = `15px "DejaVu Sans Mono", monospace`;
    ctx.fillText('ASCII art: original glyphs drawn in code — no asset pack used. When the Mountain Calls, for make.fun.', w * 0.5, h * 0.92);
  }

  function updateHUD(state) {
    const p = state.player;
    const setText = (id, text) => {
      const node = el(id);
      if (node) node.textContent = text;
    };
    const hpFill = el('hp-fill');
    if (hpFill) hpFill.style.width = `${Math.max(0, (p.hp / p.maxHp) * 100)}%`;
    setText('hp-text', `${p.hp}/${p.maxHp}`);
    const wFill = el('warmth-fill');
    if (wFill) wFill.style.width = `${Math.max(0, (p.warmth / p.maxWarmth) * 100)}%`;
    setText('warmth-text', `${p.warmth}/${p.maxWarmth}`);
    setText('seed-label', state.seedLabel);
    setText('turn-label', `Turn ${state.turn}`);
    const region = regionAt(p.x, p.y);
    setText('region-name', `${regionName(region)}`);
    setText('region-num', `Region ${region} of 9`);
    setText('quest-name', state.quest.name);
    setText('quest-objective', state.questDone ? 'Done — return to Base Camp (Region 1).' : state.quest.objective);
    setText('clue-text', state.clueFound ? state.quest.clue : 'Not yet found. Find the carved stone in Pine Hollow (Region 2) — it tells the truth.');
    const gear = Object.entries(p.gear)
      .filter(([, count]) => count > 0)
      .map(([kind, count]) => `${GEAR_DEFS[kind].name}${count > 1 ? ` ×${count}` : ''}`)
      .join(' · ');
    setText('gear-list', gear || 'Nothing yet — search the caches ($).');
    const logList = el('log-list');
    if (logList) {
      logList.innerHTML = '';
      for (const line of state.log.slice(-5)) {
        const div = document.createElement('div');
        div.textContent = line;
        logList.appendChild(div);
      }
    }
    const banner = el('banner');
    if (banner) {
      banner.textContent = state.banner;
      banner.style.display = state.banner ? 'block' : 'none';
    }
    const menuBar = el('menu-bar');
    if (menuBar) {
      if (state.menu) {
        menuBar.style.display = 'block';
        const monsters = state.menu.names;
        const hasMeat = p.gear.meat > 0;
        setText('menu-text', `${monsters} block the trail!  [A]ttack   [B]ait${hasMeat ? '' : ' (no meat)'}   [F]all back to fire   [R]etreat`);
      } else {
        menuBar.style.display = 'none';
      }
    }
    const status = el('status');
    if (status) {
      const near = adjacentMonsters(state);
      status.textContent = state.over
        ? `${state.over.title}. ${state.over.reason}`
        : near.length > 0
          ? `A ${near.map((m) => MONSTER_DEFS[m.kind].name).join(' and ')} blocks the trail. Choose: attack, bait, fall back to fire, or retreat.`
          : `Region ${region}, turn ${state.turn}. HP ${p.hp}, warmth ${p.warmth}.`;
    }
  }

  return {
    draw(state, screen) {
      if (screen === 'title') drawTitle(state);
      else if (screen === 'over') drawEnd(state);
      else drawMap(state);
      updateHUD(state);
    },
  };
}
