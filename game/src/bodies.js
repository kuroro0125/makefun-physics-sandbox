// bodies.js — factories for every physical thing in Topple Lab.
// A body is a plain object: position, velocity, angle, angular velocity,
// shape data ('circle' with r, or 'box' with w/h), and material flavour
// (colour + label) that the renderer uses to pick a look.

let nextId = 1;

function baseBody(x, y, opts) {
  const density = opts.density ?? 1;
  return {
    id: nextId++,
    x, y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    va: 0,
    density,
    restitution: opts.restitution ?? 0.25,
    friction: opts.friction ?? 0.55,
    color: opts.color ?? '#e8a34c',
    kind: opts.kind ?? 'box',
    label: opts.label ?? '',
    held: false,
    pinned: false,
  };
}

function finishBox(b) {
  const mass = b.w * b.h * b.density * 0.01;
  b.mass = mass;
  b.invMass = 1 / mass;
  const inertia = (mass * (b.w * b.w + b.h * b.h)) / 12;
  b.inertia = inertia;
  b.invInertia = 1 / inertia;
  return b;
}

function finishCircle(b) {
  const mass = Math.PI * b.r * b.r * b.density * 0.01;
  b.mass = mass;
  b.invMass = 1 / mass;
  const inertia = 0.5 * mass * b.r * b.r;
  b.inertia = inertia;
  b.invInertia = 1 / inertia;
  return b;
}

export function makeBall(x, y, r = 18) {
  const b = baseBody(x, y, {
    kind: 'ball',
    color: ['#ef476f', '#ffd166', '#06d6a0', '#4cc9f0', '#f72585'][nextId % 5],
    restitution: 0.62,
    friction: 0.35,
    density: 0.8,
  });
  b.shape = 'circle';
  b.r = r;
  return finishCircle(b);
}

export function makeBox(x, y, w = 44, h = 44) {
  const b = baseBody(x, y, { kind: 'crate', color: '#d99a4e', restitution: 0.18, friction: 0.7 });
  b.shape = 'box';
  b.w = w;
  b.h = h;
  return finishBox(b);
}

export function makePlank(x, y, w = 130, h = 16, angle = 0) {
  const b = baseBody(x, y, { kind: 'plank', color: '#b97e46', restitution: 0.15, friction: 0.65, angle });
  b.shape = 'box';
  b.w = w;
  b.h = h;
  return finishBox(b);
}

export function makeStar(x, y) {
  const b = baseBody(x, y, { kind: 'star', color: '#ffd93b', restitution: 0.3, friction: 0.5, density: 0.7 });
  b.shape = 'circle';
  b.r = 17;
  b.scored = false;
  return finishCircle(b);
}

// The four corners of a box body in world space, in order.
export function boxCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [];
  for (const [lx, ly] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) {
    pts.push({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c });
  }
  return pts;
}

export function radiusOf(b) {
  return b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
}
