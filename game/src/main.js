// Emberfall Isle — boot and the one loop: read input every frame, advance
// the island in fixed 1/60 s steps, and paint what is there. The game moves
// between five screens: title, play, paused, rescued and perished.
//
// ?seed=N fixes the island. ?shot=start|play|night|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld,
  EVENT_BUILD,
  EVENT_DAY,
  EVENT_EAT,
  EVENT_HIT,
  EVENT_NIGHT,
  EVENT_OVER,
  EVENT_PICKUP,
  EVENT_WIN,
  EVENT_WOLF_DOWN,
} from './world.js';
import {
  ACTION_BUILD_FIRE,
  ACTION_BUILD_SHELTER,
  ACTION_BUILD_SIGNAL,
  ACTION_CONFIRM,
  ACTION_EAT,
  ACTION_MUTE,
  ACTION_PAUSE,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best score then lasts this visit only.
  }
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function cameraFor(state) {
  const p = state.player;
  return {
    x: clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W),
    y: clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H),
  };
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(scene.screen, world.state, scene.best, false);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (gx, gy) => {
    if (screen !== SCREEN_PLAY) return null;
    for (const b of renderer.buildButtons(world.state)) {
      if (gx >= b.x && gx <= b.x + b.w && gy >= b.y && gy <= b.y + b.h) {
        if (b.kind === 'campfire') return ACTION_BUILD_FIRE;
        if (b.kind === 'shelter') return ACTION_BUILD_SHELTER;
        return ACTION_BUILD_SIGNAL;
      }
    }
    return null;
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let walkTo = null;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    walkTo = null;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Gather wood and stone before dark.');
  }

  function finishRun(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) {
      audio.win();
      announce(`Rescued! Score ${world.state.score}. Best ${best}.`);
    } else {
      audio.over();
      announce(`${world.state.cause} Score ${world.state.score}. Best ${best}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      const target = input.takeClickTarget();
      void target;
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_EAT) {
        if (world.eatBerry()) audio.eat();
      }
      if (actions & ACTION_BUILD_FIRE && world.tryBuild('campfire')) audio.build();
      if (actions & ACTION_BUILD_SHELTER && world.tryBuild('shelter')) audio.build();
      if (actions & ACTION_BUILD_SIGNAL && world.tryBuild('signal')) audio.build();
    }
    return actions;
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { x: 0, y: 0 }, false, true);
      return;
    }
    let move = input.move();
    if (move.x === 0 && move.y === 0 && walkTo) {
      const p = world.state.player;
      const dx = walkTo.x - p.x;
      const dy = walkTo.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 14) walkTo = null;
      else move = { x: dx / d, y: dy / d };
    }
    const clicking = input.takeClickTarget();
    if (clicking && screen === SCREEN_PLAY) {
      const cam = cameraFor(world.state);
      walkTo = { x: clicking.x + cam.x, y: clicking.y + cam.y };
    }
    const events = world.step(STEP, move, input.actionHeld(), false);
    if (events & EVENT_PICKUP) audio.chop();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_HIT) {
      audio.hurt();
      announce(`Bitten! ${Math.round(world.state.player.hp)} health left.`);
    }
    if (events & EVENT_WOLF_DOWN) audio.wolfDown();
    if (events & EVENT_DAY) audio.dawn();
    if (events & EVENT_NIGHT) audio.growl();
    if (events & EVENT_WIN) finishRun(true);
    else if (events & EVENT_OVER) finishRun(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(actions);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(screen, world.state, best, audio.muted);
  }

  // Leaving the tab pauses a running game rather than letting wolves hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall Isle. Press Enter or click to start.');
  // A read-only handle for play-testing: the world and the current screen.
  window.__ember = { world, screen: () => screen };
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
