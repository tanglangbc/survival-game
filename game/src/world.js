// Emberfall Isle — the island itself: its trees, rocks and berry bushes, the
// survivor's health and hunger, the wolves that hunt after dark, and the three
// things that can be built from gathered goods. Pure simulation, no DOM, so
// the same code runs the live game and the staged screenshots.
import {
  BERRY_FOOD,
  BUILD,
  DAY_LENGTH,
  DAYS_TO_SIGNAL,
  NIGHT_END,
  NIGHT_START,
  PLAYER,
  SCORE,
  WOLF,
  WORLD_H,
  WORLD_W,
} from './config.js';

export const EVENT_PICKUP = 1;
export const EVENT_BUILD = 2;
export const EVENT_HIT = 4;
export const EVENT_EAT = 8;
export const EVENT_WOLF_DOWN = 16;
export const EVENT_DAY = 32;
export const EVENT_WIN = 64;
export const EVENT_OVER = 128;
export const EVENT_NIGHT = 256;

const NODE_TYPES = { tree: 'wood', rock: 'stone', bush: 'berry' };
const NODE_HITS = { tree: 3, rock: 3, bush: 4 };
const ISLAND_CX = WORLD_W / 2;
const ISLAND_CY = WORLD_H / 2;
const ISLAND_RX = WORLD_W / 2 - 130;
const ISLAND_RY = WORLD_H / 2 - 110;

function onIsland(x, y) {
  const dx = (x - ISLAND_CX) / ISLAND_RX;
  const dy = (y - ISLAND_CY) / ISLAND_RY;
  return dx * dx + dy * dy < 0.92;
}

function clampToIsland(state, x, y) {
  const dx = (x - ISLAND_CX) / ISLAND_RX;
  const dy = (y - ISLAND_CY) / ISLAND_RY;
  const d = Math.hypot(dx, dy);
  if (d <= 0.92) return { x, y };
  const s = 0.92 / d;
  return { x: ISLAND_CX + dx * s * ISLAND_RX, y: ISLAND_CY + dy * s * ISLAND_RY };
}

export function daylightAt(dayT) {
  // 1 in full day, 0 in deep night, eased across dawn and dusk.
  if (dayT < NIGHT_START - 0.06 || dayT > NIGHT_END + 0.05) return 1;
  if (dayT >= NIGHT_START && dayT <= NIGHT_END) return 0;
  if (dayT < NIGHT_START) {
    const t = (dayT - (NIGHT_START - 0.06)) / 0.06;
    return 1 - t * t * (3 - 2 * t);
  }
  const t = (dayT - NIGHT_END) / 0.05;
  return t * t * (3 - 2 * t);
}

export function createWorld(rng) {
  const state = {};
  const world = {
    state,
    reset,
    step,
    tryBuild,
    eatBerry,
    canBuild,
    isNight,
    daylight,
    dayNumber,
    dayFraction,
    nearestNode,
    nearestWolf,
    grant,
  };

  function scatterNodes() {
    state.nodes = [];
    const place = (kind, count, minGap) => {
      let tries = 0;
      while (state.nodes.filter((n) => n.kind === kind).length < count && tries < 400) {
        tries += 1;
        const x = rng.range(180, WORLD_W - 180);
        const y = rng.range(160, WORLD_H - 160);
        if (!onIsland(x, y)) continue;
        if (Math.hypot(x - ISLAND_CX, y - ISLAND_CY) < 150) continue;
        if (state.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < minGap)) continue;
        state.nodes.push({ kind, x, y, hits: NODE_HITS[kind], maxHits: NODE_HITS[kind], sway: rng.range(0, Math.PI * 2) });
      }
    };
    place('tree', 64, 90);
    place('rock', 26, 110);
    place('bush', 22, 110);
  }

  function reset() {
    state.time = 0;
    state.day = 1;
    state.wasNight = false;
    state.player = {
      x: ISLAND_CX,
      y: ISLAND_CY + 40,
      hp: PLAYER.maxHealth,
      hunger: PLAYER.maxHunger,
      facing: -Math.PI / 2,
      swing: 0,
      swingCd: 0,
      moving: false,
    };
    state.inv = { wood: 0, stone: 0, berry: 2 };
    state.campfires = [];
    state.shelters = [];
    state.signal = null;
    state.wolves = [];
    state.respawns = [];
    state.score = 0;
    state.kills = 0;
    state.gathered = 0;
    state.builtCount = 0;
    state.rescueIn = 0;
    state.over = false;
    state.won = false;
    state.cause = '';
    state.message = 'Day 1 — gather wood and stone before dark.';
    state.messageT = 4;
    state.rain = { active: false, until: 0, next: rng.range(40, 90) };
    state.flashes = [];
    scatterNodes();
  }

  function dayNumber() {
    return Math.floor(state.time / DAY_LENGTH) + 1;
  }

  function dayFraction() {
    return (state.time % DAY_LENGTH) / DAY_LENGTH;
  }

  function isNight() {
    const t = dayFraction();
    return t >= NIGHT_START && t <= NIGHT_END;
  }

  function daylight() {
    return daylightAt(dayFraction());
  }

  function say(text, seconds = 4) {
    state.message = text;
    state.messageT = seconds;
  }

  function nearestNode(kind, x, y) {
    let best = null;
    let bestD = Infinity;
    for (const node of state.nodes) {
      if (kind && node.kind !== kind) continue;
      const d = Math.hypot(node.x - x, node.y - y);
      if (d < bestD) {
        bestD = d;
        best = node;
      }
    }
    return best ? { node: best, dist: bestD } : null;
  }

  function nearestWolf(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const wolf of state.wolves) {
      const d = Math.hypot(wolf.x - x, wolf.y - y);
      if (d < bestD) {
        bestD = d;
        best = wolf;
      }
    }
    return best ? { wolf: best, dist: bestD } : null;
  }

  function nearFire(x, y, radius) {
    return state.campfires.some((f) => Math.hypot(f.x - x, f.y - y) < radius);
  }

  function nearShelter(x, y) {
    return state.shelters.some((s) => Math.hypot(s.x - x, s.y - y) < 110);
  }

  function canBuild(kind) {
    const cost = BUILD[kind];
    if (!cost) return { ok: false, why: 'nothing to build' };
    if (kind === 'signal' && dayNumber() < DAYS_TO_SIGNAL) {
      return { ok: false, why: `signal fire needs day ${DAYS_TO_SIGNAL} — survive until then` };
    }
    if (kind === 'signal' && state.signal) return { ok: false, why: 'the signal fire already burns' };
    if (kind === 'campfire' && state.campfires.length >= 2) return { ok: false, why: 'two campfires are enough' };
    if (kind === 'shelter' && state.shelters.length >= 2) return { ok: false, why: 'two shelters are enough' };
    for (const key of Object.keys(cost)) {
      if (key === 'label') continue;
      if (state.inv[key] < cost[key]) {
        return { ok: false, why: `need ${cost.wood} wood, ${cost.stone} stone` };
      }
    }
    return { ok: true, why: '' };
  }

  function tryBuild(kind) {
    const check = canBuild(kind);
    if (!check.ok) {
      say(check.why);
      return false;
    }
    const cost = BUILD[kind];
    state.inv.wood -= cost.wood;
    state.inv.stone -= cost.stone;
    const p = state.player;
    if (kind === 'campfire') state.campfires.push({ x: p.x + Math.cos(p.facing) * 46, y: p.y + Math.sin(p.facing) * 46 });
    if (kind === 'shelter') state.shelters.push({ x: p.x + Math.cos(p.facing) * 56, y: p.y + Math.sin(p.facing) * 56 });
    if (kind === 'signal') {
      state.signal = { x: p.x + Math.cos(p.facing) * 60, y: p.y + Math.sin(p.facing) * 60 };
      state.rescueIn = 6;
      say('Signal fire lit! A rescue boat is coming — hold on!');
    } else {
      say(`${BUILD[kind].label} built. Wolves keep clear of firelight.`);
    }
    state.score += SCORE.build;
    state.builtCount += 1;
    return true;
  }

  function eatBerry() {
    if (state.inv.berry <= 0) {
      say('No berries — shake a berry bush with Space.');
      return false;
    }
    if (state.player.hunger >= PLAYER.maxHunger) {
      say('Already full.');
      return false;
    }
    state.inv.berry -= 1;
    state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + BERRY_FOOD);
    state.player.hp = Math.min(PLAYER.maxHealth, state.player.hp + 4);
    return true;
  }

  // Staging helper for screenshots only: hand the survivor goods.
  function grant(wood, stone, berry) {
    state.inv.wood += wood;
    state.inv.stone += stone;
    state.inv.berry += berry;
  }

  function spawnWolves(count) {
    const p = state.player;
    for (let i = 0; i < count; i += 1) {
      const angle = rng.range(0, Math.PI * 2);
      const dist = rng.range(520, 720);
      let x = p.x + Math.cos(angle) * dist;
      let y = p.y + Math.sin(angle) * dist;
      const fixed = clampToIsland(state, x, y);
      x = fixed.x;
      y = fixed.y;
      state.wolves.push({
        x,
        y,
        hp: WOLF.hits,
        speed: WOLF.baseSpeed + WOLF.speedPerDay * (dayNumber() - 1),
        biteCd: 0,
        growl: rng.range(0, 2),
      });
    }
  }

  function swingHits() {
    const p = state.player;
    let events = 0;
    // The axe bites wolves first.
    for (const wolf of state.wolves) {
      const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
      if (d > PLAYER.reach + WOLF.radius) continue;
      const ang = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.2) continue;
      wolf.hp -= 1;
      wolf.x += Math.cos(ang) * 26;
      wolf.y += Math.sin(ang) * 26;
      if (wolf.hp <= 0) {
        state.kills += 1;
        state.score += SCORE.wolf;
        events |= EVENT_WOLF_DOWN;
        say('Wolf driven off!');
      }
    }
    state.wolves = state.wolves.filter((w) => w.hp > 0);
    // Then it bites into the nearest node inside reach.
    const near = nearestNode(null, p.x, p.y);
    if (near && near.dist < PLAYER.reach + 26) {
      const node = near.node;
      const ang = Math.atan2(node.y - p.y, node.x - p.x);
      let diff = Math.abs(ang - p.facing);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff <= 1.4) {
        node.hits -= 1;
        const good = NODE_TYPES[node.kind];
        state.inv[good] += 1;
        state.score += SCORE[good];
        state.gathered += 1;
        events |= EVENT_PICKUP;
        if (node.hits <= 0) {
          state.nodes = state.nodes.filter((n) => n !== node);
          state.respawns.push({ kind: node.kind, in: 25 });
          if (node.kind === 'tree') say('Tree felled — wood +1.');
          if (node.kind === 'rock') say('Stone pried loose.');
          if (node.kind === 'bush') say('Berries picked. Eat with E.');
        }
      }
    }
    return events;
  }

  function step(dt, move, action, idle) {
    if (state.over || state.won) return 0;
    let events = 0;
    const p = state.player;
    state.time += dt;
    if (state.messageT > 0) state.messageT -= dt;

    // Day rollover and nightfall.
    const night = isNight();
    if (night && !state.wasNight) {
      state.wasNight = true;
      const count = Math.min(1 + dayNumber(), 5);
      spawnWolves(count);
      say(`Night falls — ${count} ${count === 1 ? 'wolf' : 'wolves'} stalk the dark. Stay by the fire!`, 5);
      events |= EVENT_NIGHT;
    }
    if (!night && state.wasNight) {
      state.wasNight = false;
      state.wolves = [];
      say('Dawn. The wolves melt back into the trees.');
    }
    const day = dayNumber();
    if (day !== state.day) {
      state.day = day;
      state.score += SCORE.day;
      say(`Day ${day} — ${day >= DAYS_TO_SIGNAL ? 'you can light the signal fire (key 3).' : `${DAYS_TO_SIGNAL - day + 1} more ${DAYS_TO_SIGNAL - day + 1 === 1 ? 'day' : 'days'} until rescue is possible.`}`, 5);
      events |= EVENT_DAY;
    }

    // Weather: short drizzles from day 2 on, more often at night.
    if (!state.rain.active && state.time > state.rain.next && day >= 2) {
      state.rain.active = true;
      state.rain.until = state.time + rng.range(8, 16);
    }
    if (state.rain.active && state.time > state.rain.until) {
      state.rain.active = false;
      state.rain.next = state.time + rng.range(45, 100);
    }

    // Movement.
    const len = Math.hypot(move.x, move.y);
    if (len > 0.01 && !idle) {
      const nx = p.x + (move.x / Math.max(1, len)) * PLAYER.speed * dt;
      const ny = p.y + (move.y / Math.max(1, len)) * PLAYER.speed * dt;
      const fixed = clampToIsland(state, nx, ny);
      p.x = fixed.x;
      p.y = fixed.y;
      p.facing = Math.atan2(move.y, move.x);
      p.moving = true;
    } else {
      p.moving = false;
    }

    // The axe.
    if (p.swingCd > 0) p.swingCd -= dt;
    if (p.swing > 0) p.swing -= dt;
    if (action && p.swingCd <= 0 && !idle) {
      p.swing = PLAYER.swingSeconds;
      p.swingCd = PLAYER.swingCooldown;
      events |= swingHits();
    }

    // Hunger, rest and starvation.
    const sheltered = nearShelter(p.x, p.y);
    const byFire = nearFire(p.x, p.y, 130);
    const drain = PLAYER.hungerDrain * (sheltered ? 0.5 : 1) * (idle ? 0.4 : 1);
    p.hunger = Math.max(0, p.hunger - drain * dt);
    if (p.hunger <= 0) {
      p.hp -= PLAYER.starveDrain * dt;
    } else if (p.hunger > 50 && (byFire || sheltered)) {
      p.hp = Math.min(PLAYER.maxHealth, p.hp + PLAYER.restHeal * dt);
    }

    // Wolves hunt.
    for (const wolf of state.wolves) {
      if (wolf.biteCd > 0) wolf.biteCd -= dt;
      const dx = p.x - wolf.x;
      const dy = p.y - wolf.y;
      const d = Math.hypot(dx, dy);
      const fire = state.campfires.find((f) => Math.hypot(f.x - wolf.x, f.y - wolf.y) < WOLF.fireKeepOut);
      let mx = 0;
      let my = 0;
      if (fire && d > 60) {
        // Circle the firelight, looking for a gap — never step inside it.
        const fx = fire.x - wolf.x;
        const fy = fire.y - wolf.y;
        const fd = Math.hypot(fx, fy) || 1;
        mx = (-fy / fd) * 0.6 + (dx / (d || 1)) * 0.4;
        my = (fx / fd) * 0.6 + (dy / (d || 1)) * 0.4;
      } else if (d > 1) {
        mx = dx / d;
        my = dy / d;
      }
      const ml = Math.hypot(mx, my) || 1;
      wolf.x += (mx / ml) * wolf.speed * dt;
      wolf.y += (my / ml) * wolf.speed * dt;
      const fixed = clampToIsland(state, wolf.x, wolf.y);
      wolf.x = fixed.x;
      wolf.y = fixed.y;
      if (d < PLAYER.radius + WOLF.radius + 2 && wolf.biteCd <= 0) {
        wolf.biteCd = WOLF.biteCooldown;
        p.hp -= WOLF.bite;
        p.x += (dx / (d || 1)) * 22;
        p.y += (dy / (d || 1)) * 22;
        events |= EVENT_HIT;
        say('Bitten! Drive it off with Space, or run for the fire.');
      }
    }

    // Fallen trees and picked bushes grow back elsewhere.
    for (const r of state.respawns) r.in -= dt;
    const due = state.respawns.filter((r) => r.in <= 0);
    state.respawns = state.respawns.filter((r) => r.in > 0);
    for (const r of due) {
      for (let tries = 0; tries < 60; tries += 1) {
        const x = rng.range(180, WORLD_W - 180);
        const y = rng.range(160, WORLD_H - 160);
        if (!onIsland(x, y)) continue;
        if (state.nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 90)) continue;
        state.nodes.push({ kind: r.kind, x, y, hits: NODE_HITS[r.kind], maxHits: NODE_HITS[r.kind], sway: rng.range(0, Math.PI * 2) });
        break;
      }
    }

    // Rescue: a lit signal fire on day 3 brings the boat.
    if (state.signal && state.rescueIn > 0) {
      state.rescueIn -= dt;
      if (state.rescueIn <= 0) {
        state.won = true;
        state.score += SCORE.win;
        events |= EVENT_WIN;
      }
    }

    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
      state.cause = state.player.hunger <= 0 ? 'Starved on the island.' : 'Taken by the wolves.';
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return world;
}
