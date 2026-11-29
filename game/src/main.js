// main.js — Topple Lab boot, game loop and state machine.
// States: 'title' (live scene behind the title overlay), 'play' (free
// play), 'challenge' (Star Topple with timer), 'result' (score panel).

import { World, insideBox } from './engine.js';
import { makeBall, makeBox, makePlank } from './bodies.js';
import { drawScene, Effects } from './render.js';
import { attachInput } from './input.js';
import { wireToolbar } from './toolbar.js';
import { buildTower, buildPyramid, buildRamp, buildChallengeTower } from './presets.js';
import { Challenge } from './challenge.js';
import { ensureAudio, playThud, playPop, playBoom, playFanfare } from './audio.js';

const canvas = document.getElementById('lab');
const ctx = canvas.getContext('2d');
const titleEl = document.getElementById('title-screen');
const resultEl = document.getElementById('result-panel');
const scoreEl = document.getElementById('hud-score');
const timerEl = document.getElementById('hud-timer');
const starsEl = document.getElementById('hud-stars');
const bombsEl = document.getElementById('hud-bombs');
const bodiesEl = document.getElementById('hud-bodies');
const scoreWrap = document.getElementById('hud-score-wrap');
const starsWrap = document.getElementById('hud-stars-wrap');
const timerWrap = document.getElementById('hud-timer-wrap');
const bombsWrap = document.getElementById('hud-bombs-wrap');
const bodiesWrap = document.getElementById('hud-bodies-wrap');
const modeEl = document.getElementById('hud-mode');
const finalScoreEl = document.getElementById('final-score');
const resultTitleEl = document.getElementById('result-title');

const world = new World(960, 540);
const effects = new Effects();
const challenge = new Challenge();

let state = 'title';
let tool = 'hand';
let paused = false;
let slowmo = false;
let gravityScale = 1;
let drag = null; // {body, vx, vy}
let springFirst = null;
let resultShownAt = 0;

world.onImpact = (x, y, impulse) => {
  playThud(impulse);
  if (impulse > 6) effects.burst(x, y, Math.min(10, 3 + impulse), '#cbb27a', 120);
};

function resize() {
  const wrap = document.getElementById('stage');
  const w = Math.max(320, wrap.clientWidth);
  const h = Math.max(320, wrap.clientHeight);
  canvas.width = w;
  canvas.height = h;
  world.resize(w, h);
}
window.addEventListener('resize', resize);
resize();

// The first thing a visitor sees is a real, built scene behind the title.
buildTower(world);

function setTool(next) {
  tool = next;
  springFirst = null;
  canvas.style.cursor = next === 'hand' ? 'grab' : 'crosshair';
}

function bodyAt(x, y) {
  // Topmost body whose shape actually contains the point: circles use a
  // distance test, boxes use the precise point-in-rotated-box test.
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.shape === 'circle') {
      if (Math.hypot(b.x - x, b.y - y) <= b.r + 6) return b;
    } else if (insideBox({ x, y }, b, 6)) {
      return b;
    }
  }
  return null;
}

function explode(x, y) {
  const RADIUS = 180;
  for (const b of world.bodies) {
    const dx = b.x - x, dy = b.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > RADIUS) continue;
    const fall = 1 - dist / RADIUS;
    const power = 950 * fall + 120;
    const nx = dist > 1 ? dx / dist : 0, ny = dist > 1 ? dy / dist : -1;
    b.vx += nx * power + (Math.random() - 0.5) * 160 * fall;
    b.vy += ny * power - 260 * fall + (Math.random() - 0.5) * 120 * fall;
    // Per-body spin and positional jitter so a stack breaks apart
    // instead of launching as one rigid unit.
    b.va += (Math.random() - 0.5) * 16 * fall;
    b.x += (Math.random() - 0.5) * 12 * fall;
    b.y += (Math.random() - 0.5) * 10 * fall;
    b.sleeping = false;
    b.sleepy = 0;
  }
  effects.burst(x, y, 34, '#ff9f1c', 420);
  effects.burst(x, y, 18, '#6c757d', 200);
  effects.addShake(9);
  playBoom();
}

const game = {
  setTool,
  loadPreset(name) {
    if (state === 'challenge' || state === 'result') startFreePlay();
    if (name === 'tower') buildTower(world);
    if (name === 'pyramid') buildPyramid(world);
    if (name === 'ramp') buildRamp(world);
    springFirst = null;
  },
  setGravityScale(scale) {
    gravityScale = scale;
    world.gravity.y = 1500 * scale;
    world.gravity.x = 0;
  },
  toggleSlowmo() {
    slowmo = !slowmo;
    return slowmo;
  },
  togglePause() {
    paused = !paused;
    return paused;
  },
  clearAll() {
    world.clear();
    springFirst = null;
    if (state === 'challenge') startChallenge();
  },
};

attachInput(canvas, {
  down(x, y) {
    ensureAudio();
    if (state === 'title' || state === 'result') return;
    if (tool === 'hand') {
      const b = bodyAt(x, y);
      if (b) {
        b.held = true;
        b.vx = 0; b.vy = 0; b.va = 0;
        drag = { body: b, vx: 0, vy: 0 };
        canvas.style.cursor = 'grabbing';
      }
    } else if (tool === 'ball') {
      world.add(makeBall(x, Math.min(y, world.groundY - 20)));
    } else if (tool === 'box') {
      world.add(makeBox(x, Math.min(y, world.groundY - 24)));
    } else if (tool === 'plank') {
      world.add(makePlank(x, Math.min(y, world.groundY - 12)));
    } else if (tool === 'bomb') {
      // Challenge runs have a 2-bomb budget; Free Play is unlimited.
      if (state === 'challenge') {
        if (!challenge.useBomb()) { updateHud(); return; }
        updateHud();
      }
      explode(x, y);
    } else if (tool === 'eraser') {
      const b = bodyAt(x, y);
      if (b) {
        effects.burst(b.x, b.y, 10, '#adb5bd', 140);
        world.remove(b);
      }
    } else if (tool === 'spring') {
      const b = bodyAt(x, y);
      if (!b) return;
      if (!springFirst) {
        springFirst = b;
        effects.popup(b.x, b.y - 30, 'Spring: pick another!', '#4361ee');
      } else if (springFirst !== b) {
        const rest = Math.hypot(b.x - springFirst.x, b.y - springFirst.y);
        world.springs.push({ a: springFirst, b, rest, k: 26, damp: 2.2 });
        effects.popup((b.x + springFirst.x) / 2, (b.y + springFirst.y) / 2 - 20, 'Spring linked!', '#4361ee');
        springFirst = null;
      }
    }
  },
  move(x, y, vel) {
    if (drag) {
      drag.body.x = x;
      // A held body's centre can never be dragged below ground level.
      drag.body.y = Math.min(y, world.groundY);
      drag.vx = vel.vx;
      drag.vy = vel.vy;
    }
  },
  up(x, y, vel) {
    if (drag) {
      drag.body.held = false;
      drag.body.vx = vel.vx || drag.vx;
      drag.body.vy = vel.vy || drag.vy;
      drag = null;
      canvas.style.cursor = tool === 'hand' ? 'grab' : 'crosshair';
    }
  },
});

function startFreePlay() {
  challenge.stop();
  // Entering Free Play resets the score / stars / timer display.
  challenge.score = 0;
  challenge.starsDown = 0;
  challenge.timeLeft = 60;
  challenge.bombsLeft = 2;
  state = 'play';
  titleEl.classList.add('hidden');
  resultEl.classList.add('hidden');
  modeEl.textContent = 'Free Play';
  updateHud();
}

function startChallenge() {
  resize();
  buildChallengeTower(world);
  challenge.start();
  state = 'challenge';
  titleEl.classList.add('hidden');
  resultEl.classList.add('hidden');
  modeEl.textContent = '⭐ Star Topple';
  updateHud();
}

function showResult() {
  state = 'result';
  resultShownAt = performance.now();
  resultTitleEl.textContent = challenge.won ? '🎉 You Win! All Stars Down!' : "⏰ Game Over — Time's Up!";
  finalScoreEl.textContent = String(challenge.score);
  document.getElementById('result-detail').textContent =
    `Stars down: ${challenge.starsDown} / 3 · Final score ${challenge.score} points`;
  resultEl.classList.remove('hidden');
  if (challenge.won) playFanfare();
}

function updateHud() {
  const freePlay = state === 'play';
  // Free Play shows a live body count instead of Score / Stars / Time.
  scoreWrap.style.display = freePlay ? 'none' : '';
  starsWrap.style.display = freePlay ? 'none' : '';
  timerWrap.style.display = freePlay ? 'none' : '';
  bodiesWrap.style.display = freePlay ? '' : 'none';
  bombsWrap.style.display = freePlay ? 'none' : '';
  bodiesEl.textContent = String(world.bodies.length);
  scoreEl.textContent = String(challenge.score);
  starsEl.textContent = `${challenge.starsDown} / 3`;
  bombsEl.textContent = state === 'challenge' ? String(challenge.bombsLeft) : '∞';
  if (state === 'challenge') timerEl.textContent = `${Math.max(0, Math.ceil(challenge.timeLeft))}s`;
  else timerEl.textContent = '∞';
}

document.getElementById('btn-play').addEventListener('click', () => { ensureAudio(); startFreePlay(); });
document.getElementById('btn-challenge').addEventListener('click', () => { ensureAudio(); startChallenge(); });
document.getElementById('btn-again').addEventListener('click', () => { ensureAudio(); startChallenge(); });
document.getElementById('btn-free').addEventListener('click', () => { ensureAudio(); buildTower(world); startFreePlay(); });

wireToolbar(game);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (slowmo) dt *= 0.35;
  if (!paused) {
    world.step(dt);
    effects.update(dt);
    if (state === 'challenge') {
      const events = challenge.update(world, dt);
      for (const ev of events) {
        if (ev.type === 'star') {
          effects.popup(ev.x, ev.y - 34, '+100', '#ff8c1a');
          effects.burst(ev.x, ev.y, 16, '#ffd93b', 220);
          playPop();
        }
        if (ev.type === 'win') {
          effects.popup(world.width / 2, 120, `Time bonus +${ev.bonus}!`, '#2a9d8f');
        }
      }
      updateHud();
      if (challenge.finished) showResult();
    } else if (state === 'play') {
      updateHud();
    }
  }
  const dragInfo = drag ? { body: drag.body, vx: drag.vx, vy: drag.vy } : null;
  drawScene(ctx, world, effects, dragInfo, now / 1000);
}
requestAnimationFrame(frame);
