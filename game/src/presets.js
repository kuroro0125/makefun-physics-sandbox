// presets.js — one-tap scenes. Each builder clears the world and stacks
// a structure on the ground, centred in the lab.

import { makeBall, makeBox, makePlank, makeStar } from './bodies.js';

// One tower level = a pair of 44px crates with a 15px plank laid on top,
// so levels stack 59px apart with faces just touching.
const LEVEL_H = 59;

// Shared tower builder. With { stars: true } it builds the challenge
// variant: three stars on the top plank plus stacked spare balls.
export function buildTower(world, opts = {}) {
  const stars = !!opts.stars;
  world.clear();
  const cx = world.width / 2;
  const gy = world.groundY;
  const levels = 3;
  for (let i = 0; i < levels; i++) {
    const y = gy - 22 - i * LEVEL_H;
    world.add(makeBox(cx - 34, y));
    world.add(makeBox(cx + 34, y));
    world.add(makePlank(cx, y - 29.5, 170, 15));
  }
  if (stars) {
    const topPlankTop = gy - 22 - (levels - 1) * LEVEL_H - 37;
    world.add(makeStar(cx - 52, topPlankTop - 15));
    world.add(makeStar(cx, topPlankTop - 15));
    world.add(makeStar(cx + 52, topPlankTop - 15));
    // Two spare balls on the side: the player's ammunition.
    world.add(makeBall(world.width * 0.16, gy - 20, 19));
    world.add(makeBall(world.width * 0.16, gy - 62, 19));
  } else {
    // A loose ball on the grass beside the tower, ready to be flung at it.
    world.add(makeBall(cx - 230, gy - 18, 17));
    world.add(makeBall(cx + 235, gy - 18, 14));
  }
}

export function buildPyramid(world) {
  world.clear();
  const cx = world.width / 2;
  const gy = world.groundY;
  const rows = 5;
  for (let row = 0; row < rows; row++) {
    const count = rows - row;
    const y = gy - 22 - row * 45;
    for (let i = 0; i < count; i++) {
      const x = cx + (i - (count - 1) / 2) * 47;
      world.add(makeBox(x, y));
    }
  }
  world.add(makeBall(cx, gy - rows * 45 - 30, 16));
}

// A ramp on the left, a small wall to knock over on the right.
// The angled plank is pinned as a static body AND propped at its high
// end by a crate stack, so it holds its angle indefinitely; a ball
// placed at the top rolls down it.
export function buildRamp(world) {
  world.clear();
  const gy = world.groundY;
  const cx = world.width * 0.24;
  const ramp = makePlank(cx, gy - 90, 260, 16, 0.42);
  ramp.pinned = true;
  world.add(ramp);
  // Crate stack propping the high (left) end of the ramp: the high end
  // sits at about (cx - 119, gy - 143), so three crates reach its underside.
  const propX = cx - 112;
  for (let i = 0; i < 3; i++) world.add(makeBox(propX, gy - 22 - i * 45));
  world.add(makePlank(cx, gy - 30, 200, 16, 0));
  // Ball resting just above the ramp's high end: it settles onto the
  // plank and rolls down it.
  world.add(makeBall(cx - 90, gy - 158, 18));
  const bx = world.width * 0.72;
  for (let i = 0; i < 3; i++) world.add(makeBox(bx, gy - 22 - i * 45));
  world.add(makeBox(bx, gy - 22 - 3 * 45));
  world.add(makePlank(bx, gy - 22 - 3 * 45 - 30, 120, 15));
}

// The challenge scene: a tower with exactly three stars riding on it.
export function buildChallengeTower(world) {
  buildTower(world, { stars: true });
}
