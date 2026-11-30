// Emberfall Isle — the staged scenes behind ?shot=start|play|night|end.
// Each one drives the real rules forward with a plain autopilot: it scores
// eight directions by progress toward what the survivor needs next, minus
// the danger of nearby wolves, and builds when it can afford to. The start
// scene idles on the title screen; play gathers and builds a campfire by
// day; night waits for dark with the fire lit and wolves closing in; end
// fast-forwards to the morning of day 3, lights the signal fire through the
// game's own build path, and holds until the rescue boat comes.
import { BUILD, DAY_LENGTH, DAYS_TO_SIGNAL, NIGHT_START, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 150;
const NIGHT_LIMIT_SECONDS = 400;
const SAMPLE = 1 / 30;

const DIRS = [
  { x: 0, y: 0 },
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
  { x: 0.7071, y: 0.7071 }, { x: -0.7071, y: 0.7071 },
  { x: 0.7071, y: -0.7071 }, { x: -0.7071, y: -0.7071 },
];

function wolfDanger(state, x, y) {
  let danger = 0;
  for (const wolf of state.wolves) {
    const d = Math.hypot(wolf.x - x, wolf.y - y);
    if (d < 260) danger += (260 - d) * 2.0;
  }
  return danger;
}

function fireComfort(state, x, y) {
  let comfort = 0;
  for (const fire of state.campfires) {
    const d = Math.hypot(fire.x - x, fire.y - y);
    if (d < 200) comfort += (200 - d) * 0.5;
  }
  return comfort;
}

// Pick a direction, whether to swing the axe, and what to build, if anything.
export function autopilot(world) {
  const state = world.state;
  const p = state.player;
  const night = world.isNight();
  const fire = state.campfires[0] || null;

  // What the survivor still needs.
  const wantFire = !fire;
  const wantShelter = Boolean(fire) && state.shelters.length === 0;
  const needWood = (wantFire ? BUILD.campfire.wood : 0) + (wantShelter ? BUILD.shelter.wood : 0) + 4;
  const needStone = (wantFire ? BUILD.campfire.stone : 0) + (wantShelter ? BUILD.shelter.stone : 0) + 2;

  // Build the moment it is affordable — fires before shelters.
  if (wantFire && world.canBuild('campfire').ok) return { dir: DIRS[0], action: false, build: 'campfire' };
  if (wantShelter && world.canBuild('shelter').ok) return { dir: DIRS[0], action: false, build: 'shelter' };

  // A wolf on top of the survivor: swing, and step away from it.
  const near = world.nearestWolf(p.x, p.y);
  if (near && near.dist < 70) {
    const away = { x: (p.x - near.wolf.x) / (near.dist || 1), y: (p.y - near.wolf.y) / (near.dist || 1) };
    return { dir: away, action: true, build: null };
  }

  // At night, home is the firelight.
  let target = null;
  let targetKind = null;
  if (night && fire) {
    target = fire;
  } else if (state.inv.wood < needWood) {
    const found = world.nearestNode('tree', p.x, p.y);
    if (found) {
      target = found.node;
      targetKind = 'tree';
    }
  }
  if (!target && state.inv.stone < needStone) {
    const found = world.nearestNode('rock', p.x, p.y);
    if (found) {
      target = found.node;
      targetKind = 'rock';
    }
  }
  if (!target && p.hunger < 65) {
    const found = world.nearestNode('bush', p.x, p.y);
    if (found) {
      target = found.node;
      targetKind = 'bush';
    }
  }
  if (!target) {
    const found = world.nearestNode(null, p.x, p.y);
    if (found) {
      target = found.node;
      targetKind = found.node.kind;
    }
  }
  if (!target && fire) target = fire;

  const inReach = target && targetKind && Math.hypot(target.x - p.x, target.y - p.y) < 64;
  let best = DIRS[0];
  let bestScore = -Infinity;
  for (const dir of DIRS) {
    const nx = p.x + dir.x * 265 * SAMPLE * 12;
    const ny = p.y + dir.y * 265 * SAMPLE * 12;
    let score = 0;
    if (target) score -= Math.hypot(target.x - nx, target.y - ny) * 1.0;
    score -= wolfDanger(state, nx, ny);
    if (night) score += fireComfort(state, nx, ny);
    if (dir.x === 0 && dir.y === 0) score -= inReach ? 0 : 40;
    if (score > bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  return { dir: best, action: Boolean(inReach), build: null };
}

function runPilot(world, seconds, stopWhen) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const choice = autopilot(world);
    if (choice.build) world.tryBuild(choice.build);
    const events = world.step(STEP, choice.dir, choice.action, false);
    if (events & EVENT_WIN || events & EVENT_OVER) return events;
    if (stopWhen && stopWhen(world.state, i)) return 0;
  }
  return 0;
}

// Walk the survivor back to the campfire so the shot frames the player,
// the fire and the shelter together instead of an empty stretch of grass.
function walkToFire(world, maxSeconds) {
  const fire = world.state.campfires[0];
  if (!fire) return;
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const p = world.state.player;
    const dx = fire.x - p.x;
    const dy = fire.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 95) return;
    world.step(STEP, { x: dx / d, y: dy / d }, false, false);
  }
}

export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { x: 0, y: 0 }, false, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    runPilot(world, PLAY_SECONDS, (s) => s.campfires.length > 0 && s.gathered >= 8 && s.time > 28);
    // Staging fallback: a fire is the point of this shot.
    if (state.campfires.length === 0) {
      world.grant(6, 4, 0);
      world.tryBuild('campfire');
    }
    walkToFire(world, 12);
    return { screen: SCREEN_PLAY, best: state.score };
  }
  if (name === 'night') {
    runPilot(world, NIGHT_LIMIT_SECONDS, (s) => world.isNight() && s.wolves.length > 0 && s.campfires.length > 0 && s.time > (NIGHT_START * DAY_LENGTH + 8));
    if (state.campfires.length === 0) {
      world.grant(6, 4, 0);
      world.tryBuild('campfire');
    }
    if (!world.isNight()) {
      // Dusk slipped past while gathering: step on into the night.
      for (let i = 0; i < 600 && !world.isNight(); i += 1) world.step(STEP, { x: 0, y: 0 }, false, true);
    }
    walkToFire(world, 8);
    return { screen: SCREEN_PLAY, best: state.score };
  }
  // end: day 3 morning, signal fire through the real build path, rescue follows.
  runPilot(world, 60, null);
  state.time = (DAYS_TO_SIGNAL - 1) * DAY_LENGTH + 8;
  state.day = DAYS_TO_SIGNAL;
  state.wasNight = false;
  state.wolves = [];
  if (state.campfires.length === 0) {
    world.grant(6, 4, 0);
    world.tryBuild('campfire');
  }
  world.grant(12, 6, 2);
  world.tryBuild('signal');
  let events = 0;
  for (let i = 0; i < 600 && !(events & EVENT_WIN); i += 1) {
    events = world.step(STEP, { x: 0, y: 0 }, false, true);
  }
  if (events & EVENT_WIN) return { screen: SCREEN_WIN, best: state.score };
  if (state.over) return { screen: SCREEN_OVER, best: state.score };
  return { screen: SCREEN_PLAY, best: state.score };
}
