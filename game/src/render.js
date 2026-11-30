// Emberfall Isle — everything the eye sees: the island, its trees and fires,
// the survivor and the wolves, the HUD, and the title, pause, rescue and
// perished screens. All art is drawn in code; nothing is loaded.
import { BUILD, DAY_LENGTH, DAYS_TO_SIGNAL, NIGHT_END, NIGHT_START, PLAYER, VIEW_H, VIEW_W, WORLD_H, WORLD_W } from './config.js';
import { daylightAt } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_OVER = 'over';

const ISLAND_CX = WORLD_W / 2;
const ISLAND_CY = WORLD_H / 2;
const ISLAND_RX = WORLD_W / 2 - 130;
const ISLAND_RY = WORLD_H / 2 - 110;

// Deterministic speckle for one index: grass tufts, pebbles and flowers.
function hashRand(i, salt) {
  let h = (i * 374761393 + salt * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, back) {
  ctx.fillStyle = back;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0.003) {
    roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, (h - 4) / 2);
    ctx.fill();
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = VIEW_W * DPR;
  canvas.height = VIEW_H * DPR;
  ctx.scale(DPR, DPR);

  function drawTree(node, time) {
    const sway = Math.sin(time * 0.9 + node.sway) * 3;
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(node.x - 5, node.y - 6, 10, 26);
    const greens = ['#2e6b34', '#357a3a', '#2a5f30'];
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = greens[i % 3];
      ctx.beginPath();
      ctx.arc(node.x + sway * (i + 1) * 0.3 - 14 + i * 14, node.y - 26 - i * 12, 24 - i * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (node.hits < node.maxHits) {
      ctx.fillStyle = '#ffd34d';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${node.hits}/${node.maxHits}`, node.x, node.y - 62);
    }
  }

  function drawRock(node) {
    ctx.fillStyle = '#8d9299';
    ctx.beginPath();
    ctx.moveTo(node.x - 22, node.y + 10);
    ctx.lineTo(node.x - 14, node.y - 14);
    ctx.lineTo(node.x + 8, node.y - 18);
    ctx.lineTo(node.x + 22, node.y + 4);
    ctx.lineTo(node.x + 10, node.y + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a9adb3';
    ctx.beginPath();
    ctx.moveTo(node.x - 14, node.y - 14);
    ctx.lineTo(node.x + 8, node.y - 18);
    ctx.lineTo(node.x + 4, node.y - 2);
    ctx.lineTo(node.x - 10, node.y - 2);
    ctx.closePath();
    ctx.fill();
    if (node.hits < node.maxHits) {
      ctx.fillStyle = '#ffd34d';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${node.hits}/${node.maxHits}`, node.x, node.y - 26);
    }
  }

  function drawBush(node, time) {
    ctx.fillStyle = '#2f7a33';
    ctx.beginPath();
    ctx.arc(node.x - 12, node.y, 15, 0, Math.PI * 2);
    ctx.arc(node.x + 12, node.y, 15, 0, Math.PI * 2);
    ctx.arc(node.x, node.y - 10, 16, 0, Math.PI * 2);
    ctx.fill();
    const berries = node.hits;
    for (let i = 0; i < berries; i += 1) {
      const a = (i / Math.max(1, berries)) * Math.PI * 2 + time * 0.2;
      ctx.fillStyle = '#e33e4e';
      ctx.beginPath();
      ctx.arc(node.x + Math.cos(a) * 13, node.y - 4 + Math.sin(a) * 9, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFlame(ctx2, x, y, scale, time, seedOff) {
    const f = 1 + Math.sin(time * 9 + seedOff) * 0.12;
    const grad = ctx2.createRadialGradient(x, y, 2, x, y, 46 * scale);
    grad.addColorStop(0, 'rgba(255, 214, 90, 0.95)');
    grad.addColorStop(0.5, 'rgba(255, 140, 40, 0.55)');
    grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx2.fillStyle = grad;
    ctx2.beginPath();
    ctx2.arc(x, y, 46 * scale, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.fillStyle = '#ff8c2e';
    ctx2.beginPath();
    ctx2.moveTo(x - 13 * scale * f, y + 8 * scale);
    ctx2.quadraticCurveTo(x - 16 * scale, y - 18 * scale * f, x, y - 30 * scale * f);
    ctx2.quadraticCurveTo(x + 16 * scale, y - 18 * scale * f, x + 13 * scale * f, y + 8 * scale);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = '#ffd94d';
    ctx2.beginPath();
    ctx2.moveTo(x - 7 * scale, y + 6 * scale);
    ctx2.quadraticCurveTo(x - 8 * scale, y - 10 * scale * f, x, y - 18 * scale * f);
    ctx2.quadraticCurveTo(x + 8 * scale, y - 10 * scale * f, x + 7 * scale, y + 6 * scale);
    ctx2.closePath();
    ctx2.fill();
  }

  function drawCampfire(fire, time) {
    ctx.fillStyle = '#7d838a';
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fire.x + Math.cos(a) * 20, fire.y + Math.sin(a) * 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5d3a1e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(fire.x - 14, fire.y + 6);
    ctx.lineTo(fire.x + 14, fire.y - 4);
    ctx.moveTo(fire.x + 14, fire.y + 6);
    ctx.lineTo(fire.x - 14, fire.y - 4);
    ctx.stroke();
    drawFlame(ctx, fire.x, fire.y - 6, 0.8, time, fire.x);
  }

  function drawShelter(shelter) {
    ctx.fillStyle = '#8a6b45';
    ctx.beginPath();
    ctx.moveTo(shelter.x - 42, shelter.y + 22);
    ctx.lineTo(shelter.x, shelter.y - 34);
    ctx.lineTo(shelter.x + 42, shelter.y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a8845a';
    ctx.beginPath();
    ctx.moveTo(shelter.x - 28, shelter.y + 22);
    ctx.lineTo(shelter.x, shelter.y - 18);
    ctx.lineTo(shelter.x + 28, shelter.y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#3a2a18';
    ctx.beginPath();
    ctx.moveTo(shelter.x - 12, shelter.y + 22);
    ctx.lineTo(shelter.x, shelter.y - 2);
    ctx.lineTo(shelter.x + 12, shelter.y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd34d';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHELTER', shelter.x, shelter.y + 38);
  }

  function drawSignal(signal, time) {
    ctx.fillStyle = '#6d6d6d';
    ctx.beginPath();
    ctx.moveTo(signal.x - 30, signal.y + 16);
    ctx.lineTo(signal.x - 20, signal.y - 22);
    ctx.lineTo(signal.x + 20, signal.y - 22);
    ctx.lineTo(signal.x + 30, signal.y + 16);
    ctx.closePath();
    ctx.fill();
    drawFlame(ctx, signal.x, signal.y - 26, 1.5, time, signal.y);
    ctx.fillStyle = 'rgba(200, 200, 200, 0.5)';
    for (let i = 0; i < 3; i += 1) {
      const sy = signal.y - 60 - i * 22 - ((time * 14 + i * 30) % 40);
      ctx.beginPath();
      ctx.arc(signal.x + Math.sin(time + i * 2) * 10, sy, 12 + i * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawWolf(wolf, time, night) {
    const bob = Math.sin(time * 10 + wolf.x) * 2;
    ctx.fillStyle = '#5d6470';
    ctx.beginPath();
    ctx.ellipse(wolf.x, wolf.y + bob, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    const ang = Math.atan2(wolf.y, wolf.x);
    void ang;
    ctx.beginPath();
    ctx.arc(wolf.x + 20, wolf.y - 6 + bob, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wolf.x + 14, wolf.y - 14 + bob);
    ctx.lineTo(wolf.x + 18, wolf.y - 24 + bob);
    ctx.lineTo(wolf.x + 24, wolf.y - 14 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = night ? '#ffe066' : '#2b2b2b';
    ctx.beginPath();
    ctx.arc(wolf.x + 23, wolf.y - 8 + bob, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5d6470';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wolf.x - 22, wolf.y + bob);
    ctx.lineTo(wolf.x - 34, wolf.y - 8 + bob);
    ctx.stroke();
    if (wolf.hp < 2) {
      ctx.fillStyle = '#ff5a4d';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♥', wolf.x, wolf.y - 30);
    }
  }

  function drawPlayer(p, time) {
    const bob = p.moving ? Math.sin(time * 12) * 2 : Math.sin(time * 2) * 0.8;
    // A pale ring at the survivor's feet, so the eye finds them at a glance.
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y + 10, PLAYER.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 15, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Legs and orange jacket.
    ctx.fillStyle = '#3c4a5a';
    ctx.fillRect(p.x - 9, p.y + 6 + bob * 0.4, 7, 10);
    ctx.fillRect(p.x + 2, p.y + 6 - bob * 0.4, 7, 10);
    ctx.fillStyle = '#e8722a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    ctx.fill();
    // Face and bush hat.
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 3, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a6b2f';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 7, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(p.x - 14, p.y - 8, 28, 3);
    // Axe, raised while swinging.
    const swing = p.swing > 0 ? (1 - p.swing / PLAYER.swingSeconds) * Math.PI * 0.9 : 0;
    const ax = p.x + Math.cos(p.facing) * 22;
    const ay = p.y + Math.sin(p.facing) * 22;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(p.facing - Math.PI / 2 - swing);
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -18);
    ctx.stroke();
    ctx.fillStyle = '#c9ced6';
    ctx.beginPath();
    ctx.moveTo(0, -20);
    ctx.lineTo(10, -14);
    ctx.lineTo(0, -8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawWorld(state, camX, camY) {
    const time = state.time;
    // Sea.
    const sea = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sea.addColorStop(0, '#1d6f8e');
    sea.addColorStop(1, '#155a75');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-camX, -camY);
    // Island sand rim, then grass.
    ctx.fillStyle = '#e3cd96';
    ctx.beginPath();
    ctx.ellipse(ISLAND_CX, ISLAND_CY, ISLAND_RX + 34, ISLAND_RY + 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#69a84f';
    ctx.beginPath();
    ctx.ellipse(ISLAND_CX, ISLAND_CY, ISLAND_RX, ISLAND_RY, 0, 0, Math.PI * 2);
    ctx.fill();
    // Grass patches and speckles.
    for (let i = 0; i < 260; i += 1) {
      const a = hashRand(i, 1) * Math.PI * 2;
      const r = Math.sqrt(hashRand(i, 2)) * 0.96;
      const x = ISLAND_CX + Math.cos(a) * r * ISLAND_RX;
      const y = ISLAND_CY + Math.sin(a) * r * ISLAND_RY;
      ctx.fillStyle = hashRand(i, 3) > 0.5 ? '#5d9c46' : '#77b25c';
      ctx.beginPath();
      ctx.arc(x, y, 14 + hashRand(i, 4) * 30, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 320; i += 1) {
      const a = hashRand(i, 5) * Math.PI * 2;
      const r = Math.sqrt(hashRand(i, 6)) * 0.94;
      const x = ISLAND_CX + Math.cos(a) * r * ISLAND_RX;
      const y = ISLAND_CY + Math.sin(a) * r * ISLAND_RY;
      ctx.strokeStyle = '#4c8a3c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 3, y - 7);
      ctx.moveTo(x + 5, y);
      ctx.lineTo(x + 8, y - 6);
      ctx.stroke();
      if (hashRand(i, 7) > 0.86) {
        ctx.fillStyle = hashRand(i, 8) > 0.5 ? '#f2e394' : '#e88ca0';
        ctx.beginPath();
        ctx.arc(x + 10, y - 3, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // A worn camp clearing where the survivor woke up.
    ctx.fillStyle = 'rgba(227, 205, 150, 0.5)';
    ctx.beginPath();
    ctx.ellipse(ISLAND_CX, ISLAND_CY + 40, 130, 80, 0, 0, Math.PI * 2);
    ctx.fill();
    // Nodes, builds, wolves, player — painter's order by y.
    const draws = [];
    for (const n of state.nodes) draws.push({ y: n.y, fn: () => (n.kind === 'tree' ? drawTree(n, time) : n.kind === 'rock' ? drawRock(n) : drawBush(n, time)) });
    for (const s of state.shelters) draws.push({ y: s.y, fn: () => drawShelter(s) });
    for (const f of state.campfires) draws.push({ y: f.y, fn: () => drawCampfire(f, time) });
    if (state.signal) draws.push({ y: state.signal.y, fn: () => drawSignal(state.signal, time) });
    for (const w of state.wolves) draws.push({ y: w.y, fn: () => drawWolf(w, time, state.wasNight) });
    draws.push({ y: state.player.y, fn: () => drawPlayer(state.player, time) });
    draws.sort((a, b) => a.y - b.y);
    for (const d of draws) d.fn();
    // Firelight pools at night.
    const light = 1 - daylightAt((state.time % DAY_LENGTH) / DAY_LENGTH);
    if (light > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const f of state.campfires) {
        const g = ctx.createRadialGradient(f.x, f.y, 8, f.x, f.y, 190);
        g.addColorStop(0, `rgba(255, 170, 60, ${0.34 * light})`);
        g.addColorStop(1, 'rgba(255, 170, 60, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 190, 0, Math.PI * 2);
        ctx.fill();
      }
      if (state.signal) {
        const g = ctx.createRadialGradient(state.signal.x, state.signal.y, 8, state.signal.x, state.signal.y, 260);
        g.addColorStop(0, `rgba(255, 180, 70, ${0.4 * light})`);
        g.addColorStop(1, 'rgba(255, 180, 70, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(state.signal.x, state.signal.y, 260, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    // Fireflies after dark.
    if (light > 0.4) {
      ctx.fillStyle = 'rgba(255, 240, 140, 0.9)';
      for (let i = 0; i < 24; i += 1) {
        const fx = state.player.x + (hashRand(i, 11) - 0.5) * 900 + Math.sin(time * 0.7 + i) * 30;
        const fy = state.player.y + (hashRand(i, 12) - 0.5) * 600 + Math.cos(time * 0.5 + i * 2) * 20;
        ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(time * 2 + i));
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Rain.
    if (state.rain.active) {
      ctx.strokeStyle = 'rgba(180, 210, 235, 0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 60; i += 1) {
        const rx = camX + ((hashRand(i, 21) * VIEW_W + time * 320) % VIEW_W);
        const ry = camY + ((hashRand(i, 22) * VIEW_H + time * 620) % VIEW_H);
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 5, ry + 13);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Night falls over everything.
    if (light > 0.02) {
      ctx.fillStyle = `rgba(8, 16, 54, ${0.55 * light})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      // Moon.
      const dayT = (state.time % DAY_LENGTH) / DAY_LENGTH;
      if (dayT >= NIGHT_START && dayT <= NIGHT_END) {
        const mx = 1060;
        const my = 84;
        ctx.fillStyle = '#f4ecd0';
        ctx.beginPath();
        ctx.arc(mx, my, 30, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d9cfa8';
        ctx.beginPath();
        ctx.arc(mx - 9, my - 5, 6, 0, Math.PI * 2);
        ctx.arc(mx + 8, my + 8, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Sun by day.
    const dayT2 = (state.time % DAY_LENGTH) / DAY_LENGTH;
    if (dayT2 < NIGHT_START) {
      const sx = 120 + (dayT2 / NIGHT_START) * 1040;
      const sy = 110 - Math.sin((dayT2 / NIGHT_START) * Math.PI) * 46;
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.arc(sx, sy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy, 44, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHud(state, muted) {
    const p = state.player;
    ctx.textAlign = 'left';
    // Top-left: health and hunger.
    ctx.fillStyle = 'rgba(12, 20, 16, 0.72)';
    roundRect(ctx, 14, 12, 300, 74, 12);
    ctx.fill();
    ctx.fillStyle = '#f5f0dc';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('❤ HEALTH', 28, 34);
    bar(ctx, 110, 22, 186, 16, p.hp / PLAYER.maxHealth, p.hp < 30 ? '#e5484d' : '#57c465', '#2c3a2e');
    ctx.fillText('🍖 HUNGER', 28, 60);
    bar(ctx, 110, 48, 186, 16, p.hunger / PLAYER.maxHunger, p.hunger < 30 ? '#e8a13c' : '#e8c33c', '#2c3a2e');
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#cfd8c8';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(p.hp)} / ${Math.round(p.hunger)}`, 300, 78);
    ctx.textAlign = 'left';
    // Top-center: day and the sun's path.
    ctx.fillStyle = 'rgba(12, 20, 16, 0.72)';
    roundRect(ctx, VIEW_W / 2 - 150, 12, 300, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#f5f0dc';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'center';
    const day = Math.floor(state.time / DAY_LENGTH) + 1;
    const dayT = (state.time % DAY_LENGTH) / DAY_LENGTH;
    const night = dayT >= NIGHT_START && dayT <= NIGHT_END;
    ctx.fillText(night ? `☾ DAY ${day} — NIGHT` : `☀ DAY ${day} / ${DAYS_TO_SIGNAL}`, VIEW_W / 2, 34);
    ctx.strokeStyle = '#8fae7d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(VIEW_W / 2, 62, 34, Math.PI, 0);
    ctx.stroke();
    const dialA = Math.PI + dayT * Math.PI;
    ctx.fillStyle = night ? '#f4ecd0' : '#ffd94d';
    ctx.beginPath();
    ctx.arc(VIEW_W / 2 + Math.cos(dialA) * 34, 62 + Math.sin(dialA) * 34, 6, 0, Math.PI * 2);
    ctx.fill();
    // Top-right: score and wolves.
    ctx.fillStyle = 'rgba(12, 20, 16, 0.72)';
    roundRect(ctx, VIEW_W - 214, 12, 200, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#f5f0dc';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${state.score}`, VIEW_W - 28, 34);
    ctx.font = '13px sans-serif';
    ctx.fillStyle = state.wolves.length ? '#ff9d7a' : '#cfd8c8';
    ctx.fillText(state.wolves.length ? `🐺 ${state.wolves.length} ${state.wolves.length === 1 ? 'wolf' : 'wolves'} near` : 'No wolves near', VIEW_W - 28, 54);
    // Bottom-left: the pack.
    ctx.fillStyle = 'rgba(12, 20, 16, 0.72)';
    roundRect(ctx, 14, VIEW_H - 62, 330, 48, 12);
    ctx.fill();
    ctx.fillStyle = '#f5f0dc';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`🪵 ${state.inv.wood}   🪨 ${state.inv.stone}   🫐 ${state.inv.berry}`, 28, VIEW_H - 30);
    ctx.font = '12px sans-serif';
    ctx.fillStyle = '#cfd8c8';
    ctx.fillText('INVENTORY', 28, VIEW_H - 48);
    // Bottom-right: build buttons (clickable, keys 1/2/3).
    const buttons = buildButtons(state);
    for (const b of buttons) {
      ctx.fillStyle = b.ok ? 'rgba(46, 107, 52, 0.92)' : 'rgba(60, 60, 60, 0.85)';
      roundRect(ctx, b.x, b.y, b.w, b.h, 10);
      ctx.fill();
      ctx.strokeStyle = b.ok ? '#8fd694' : '#777';
      ctx.lineWidth = 1.5;
      roundRect(ctx, b.x, b.y, b.w, b.h, 10);
      ctx.stroke();
      ctx.fillStyle = '#f5f0dc';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.x + b.w / 2, b.y + 19);
      ctx.font = '11px sans-serif';
      ctx.fillStyle = '#d8e6cf';
      ctx.fillText(b.cost, b.x + b.w / 2, b.y + 35);
    }
    // Message toast.
    if (state.messageT > 0 && state.message) {
      ctx.font = 'bold 15px sans-serif';
      const w = ctx.measureText(state.message).width + 32;
      ctx.fillStyle = 'rgba(12, 20, 16, 0.78)';
      roundRect(ctx, VIEW_W / 2 - w / 2, 78, w, 34, 10);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.textAlign = 'center';
      ctx.fillText(state.message, VIEW_W / 2, 100);
    }
    if (muted) {
      ctx.fillStyle = '#cfd8c8';
      ctx.font = '13px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('MUTED (M)', VIEW_W - 16, VIEW_H - 70);
    }
    ctx.textAlign = 'left';
  }

  // The clickable build buttons, shared by the HUD and the mouse handler.
  function buildButtons(state) {
    const defs = [
      { key: '1', kind: 'campfire', label: '[1] 🔥 Campfire', cost: `${BUILD.campfire.wood} wood · ${BUILD.campfire.stone} stone` },
      { key: '2', kind: 'shelter', label: '[2] ⛺ Shelter', cost: `${BUILD.shelter.wood} wood · ${BUILD.shelter.stone} stone` },
      { key: '3', kind: 'signal', label: '[3] 📡 Signal fire', cost: `${BUILD.signal.wood} wood · ${BUILD.signal.stone} stone` },
    ];
    return defs.map((d, i) => {
      const ok = d.kind === 'signal'
        ? state.inv.wood >= BUILD.signal.wood && state.inv.stone >= BUILD.signal.stone && Math.floor(state.time / DAY_LENGTH) + 1 >= DAYS_TO_SIGNAL && !state.signal
        : state.inv.wood >= BUILD[d.kind].wood && state.inv.stone >= BUILD[d.kind].stone;
      return { ...d, ok, x: VIEW_W - 560 + i * 182, y: VIEW_H - 62, w: 172, h: 48 };
    });
  }

  function panel(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 14, 12, 0.62)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f7f3e2';
    roundRect(ctx, VIEW_W / 2 - 330, 150, 660, 400, 18);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    roundRect(ctx, VIEW_W / 2 - 330, 150, 660, 400, 18);
    ctx.stroke();
    ctx.fillStyle = '#1d2b1e';
    ctx.font = 'bold 40px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW_W / 2, 220);
    ctx.font = '17px sans-serif';
    ctx.fillStyle = '#3c4a3c';
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 268 + i * 30));
    ctx.textAlign = 'left';
  }

  function draw(screen, state, best, muted, info) {
    const p = state.player;
    const camX = clamp(p.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
    const camY = clamp(p.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    drawWorld(state, camX, camY);
    drawHud(state, muted);
    if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(8, 14, 12, 0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd94d';
      ctx.font = 'bold 64px sans-serif';
      ctx.fillText('EMBERFALL ISLE', VIEW_W / 2, 190);
      ctx.fillStyle = '#f7f3e2';
      ctx.font = '20px sans-serif';
      ctx.fillText('Shipwrecked. Alone. Three days until rescue is possible.', VIEW_W / 2, 236);
      ctx.font = '17px sans-serif';
      ctx.fillStyle = '#d8e6cf';
      const lines = [
        'Gather wood, stone and berries — build a campfire, then a shelter.',
        'Wolves hunt at night. Firelight keeps them back; hunger never sleeps.',
        'On day 3, light the signal fire and hold on until the boat comes.',
        '',
        'WASD / arrows — move      Space — chop, pick, swing      E — eat a berry',
        '1 / 2 / 3 — build campfire, shelter, signal fire      P — pause      M — mute',
        '',
        'Press Enter or click to begin.',
      ];
      lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 290 + i * 30));
      ctx.textAlign = 'left';
    } else if (screen === SCREEN_PAUSED) {
      panel('PAUSED', ['The island waits. The wolves do not.', '', 'Press P or Enter to keep surviving.'], '#8fae7d');
    } else if (screen === SCREEN_WIN) {
      const day = Math.floor(state.time / DAY_LENGTH) + 1;
      panel('RESCUED!', [
        `You survived ${day} ${day === 1 ? 'day' : 'days'} on Emberfall Isle.`,
        `Score ${state.score}  ·  gathered ${state.gathered}  ·  wolves driven off ${state.kills}`,
        `Best score ${Math.max(best, state.score)}`,
        '',
        'The boat fades into the sunrise. Press Enter to play again.',
      ], '#ffd94d');
    } else if (screen === SCREEN_OVER) {
      panel('THE ISLE KEEPS YOU', [
        state.cause || 'Your story ends here.',
        `Score ${state.score}  ·  best ${Math.max(best, state.score)}`,
        '',
        'Press Enter to wash ashore again.',
      ], '#e5484d');
    }
  }

  return { draw, buildButtons };
}
