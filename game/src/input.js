// Emberfall Isle — keyboard and mouse. WASD and arrows steer, Space swings
// the axe, E eats a berry, 1/2/3 build, P pauses, M mutes, Enter confirms.
// Clicking a build button builds; clicking the wilds sets a walk target.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_EAT = 8;
export const ACTION_BUILD_FIRE = 16;
export const ACTION_BUILD_SHELTER = 32;
export const ACTION_BUILD_SIGNAL = 64;

const MOVE_KEYS = {
  KeyW: { x: 0, y: -1 },
  ArrowUp: { x: 0, y: -1 },
  KeyS: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: 1 },
  KeyA: { x: -1, y: 0 },
  ArrowLeft: { x: -1, y: 0 },
  KeyD: { x: 1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};

export function createInput(canvas, buttonHit) {
  const held = new Set();
  let queued = 0;
  let actionHeld = false;
  let clickTarget = null;

  function keyDown(event) {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Enter' || event.code === 'NumpadEnter') queued |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') queued |= ACTION_PAUSE;
    if (event.code === 'KeyM') queued |= ACTION_MUTE;
    if (event.code === 'KeyE') queued |= ACTION_EAT;
    if (event.code === 'Digit1') queued |= ACTION_BUILD_FIRE;
    if (event.code === 'Digit2') queued |= ACTION_BUILD_SHELTER;
    if (event.code === 'Digit3') queued |= ACTION_BUILD_SIGNAL;
    if (event.code === 'Space') actionHeld = true;
  }

  function keyUp(event) {
    held.delete(event.code);
    if (event.code === 'Space') actionHeld = false;
  }

  function mouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (canvas.clientWidth / rect.width || 1);
    const y = (event.clientY - rect.top) * (canvas.clientHeight / rect.height || 1);
    const scaleX = 1280 / rect.width;
    const scaleY = 720 / rect.height;
    const gx = (event.clientX - rect.left) * scaleX;
    const gy = (event.clientY - rect.top) * scaleY;
    void x;
    void y;
    const hit = buttonHit ? buttonHit(gx, gy) : null;
    if (hit) {
      queued |= hit;
      return;
    }
    clickTarget = { x: gx, y: gy };
    queued |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousedown', mouseDown);

  return {
    move() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        const dir = MOVE_KEYS[code];
        if (dir) {
          x += dir.x;
          y += dir.y;
        }
      }
      return { x, y };
    },
    actionHeld() {
      return actionHeld;
    },
    takeActions() {
      const out = queued;
      queued = 0;
      return out;
    },
    takeClickTarget() {
      const out = clickTarget;
      clickTarget = null;
      return out;
    },
  };
}
