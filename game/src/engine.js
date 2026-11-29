// engine.js — a small hand-written rigid-body engine.
// Semi-implicit Euler integration, spring forces, then contact solving:
// circle/circle, circle/box and box/box (SAT) pairs plus ground contacts,
// resolved with normal + friction impulses and positional correction.

import { boxCorners } from './bodies.js';

export class World {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.groundY = height - 46;
    this.bodies = [];
    this.springs = []; // {a, b, rest, k, damp}
    this.gravity = { x: 0, y: 1500 }; // px / s^2
    this.onImpact = null; // (x, y, impulse) => void
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.groundY = height - 46;
  }

  add(body) {
    this.bodies.push(body);
    return body;
  }

  remove(body) {
    this.bodies = this.bodies.filter((b) => b !== body);
    this.springs = this.springs.filter((s) => s.a !== body && s.b !== body);
  }

  clear() {
    this.bodies = [];
    this.springs = [];
  }

  step(dt) {
    const sub = 4;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) this.substep(h);
  }

  substep(h) {
    // Springs pull their two bodies toward the rest length.
    for (const sp of this.springs) {
      const dx = sp.b.x - sp.a.x, dy = sp.b.y - sp.a.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      const nx = dx / dist, ny = dy / dist;
      const stretch = dist - sp.rest;
      const relVel = (sp.b.vx - sp.a.vx) * nx + (sp.b.vy - sp.a.vy) * ny;
      const f = stretch * sp.k + relVel * sp.damp;
      sp.a.vx += nx * f * sp.a.invMass * h;
      sp.a.vy += ny * f * sp.a.invMass * h;
      sp.b.vx -= nx * f * sp.b.invMass * h;
      sp.b.vy -= ny * f * sp.b.invMass * h;
    }
    // Integrate. Bodies that stay slow for a while fall asleep and stop
    // integrating entirely — that is what lets tall stacks sit still
    // instead of jittering themselves apart.
    for (const b of this.bodies) {
      if (b.held || b.pinned) { b.sleeping = false; b.sleepy = 0; continue; }
      if (b.sleeping) {
        if (Math.abs(b.vx) > 30 || Math.abs(b.vy) > 30 || Math.abs(b.va) > 0.4) {
          b.sleeping = false;
          b.sleepy = 0;
        } else {
          b.vx = 0; b.vy = 0; b.va = 0;
          continue;
        }
      }
      b.vx += this.gravity.x * h;
      b.vy += this.gravity.y * h;
      b.vx *= 0.999;
      b.vy *= 0.999;
      b.va *= 0.98;
      // Extra "rest friction": slow bodies bleed off the little drift
      // that contact solving leaves behind, so stacks truly settle.
      const speed0 = Math.hypot(b.vx, b.vy);
      if (speed0 < 34) { b.vx *= 0.985; b.vy *= 0.985; b.va *= 0.96; }
      b.x += b.vx * h;
      b.y += b.vy * h;
      b.angle += b.va * h;
      const speed = Math.hypot(b.vx, b.vy);
      if (speed < 22 && Math.abs(b.va) < 0.3) {
        b.sleepy = (b.sleepy ?? 0) + h;
        if (b.sleepy > 0.3) b.sleeping = true;
      } else {
        b.sleepy = 0;
      }
    }
    // Collide: a few relaxation passes settle stacks.
    for (let i = 0; i < 3; i++) {
      for (const b of this.bodies) this.collideGround(b);
      const bs = this.bodies;
      for (let i2 = 0; i2 < bs.length; i2++) {
        for (let j = i2 + 1; j < bs.length; j++) this.collidePair(bs[i2], bs[j]);
      }
      // Walls keep the play inside the lab.
      for (const b of this.bodies) this.collideWalls(b);
    }
  }

  collideWalls(b) {
    const r = b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2;
    if (b.x - r < 4) { b.x = 4 + r; if (b.vx < 0) b.vx = -b.vx * 0.4; }
    if (b.x + r > this.width - 4) { b.x = this.width - 4 - r; if (b.vx > 0) b.vx = -b.vx * 0.4; }
    if (b.y - r < 4) { b.y = 4 + r; if (b.vy < 0) b.vy = -b.vy * 0.4; }
  }

  collideGround(b) {
    // The pair normal points from the body toward the other party — for
    // the ground that is straight down, (0, 1).
    if (b.shape === 'circle') {
      const pen = b.y + b.r - this.groundY;
      if (pen > 0) this.resolve(b, null, 0, 1, b.x, this.groundY, pen);
      return;
    }
    const sunk = boxCorners(b).filter((p) => p.y > this.groundY);
    if (sunk.length === 0) return;
    // Single contact at the centroid of the sunk corners, deepest pen —
    // the same anti-ratchet rule as pair contacts.
    let x = 0, y = 0, pen = 0;
    for (const p of sunk) {
      x += p.x;
      y += p.y;
      pen = Math.max(pen, p.y - this.groundY);
    }
    this.resolve(b, null, 0, 1, x / sunk.length, y / sunk.length, pen);
  }

  collidePair(a, b) {
    const hits = contactsBetween(a, b);
    if (hits.length === 0) return;
    // One contact per pair, at the centroid of the contact points.
    // Solving corner-by-corner in sequence ratchets rotation into
    // resting stacks (each corner's impulse torques the body before the
    // opposite corner gets its turn); a flat face's centroid sits right
    // under the centre of mass, so a settled stack feels no torque.
    let x = 0, y = 0;
    for (const hit of hits) { x += hit.x; y += hit.y; }
    const first = hits[0];
    this.resolve(a, b, first.nx, first.ny, x / hits.length, y / hits.length, first.pen);
  }

  // Impulse solver. `other` is null for the ground (infinite mass).
  // Held and sleeping bodies also count as infinite mass here; a hard
  // enough impact (vn below the wake threshold) wakes a sleeper first.
  resolve(a, b, nx, ny, px, py, pen) {
    const rax = px - a.x, ray = py - a.y;
    const rbx = b ? px - b.x : 0, rby = b ? py - b.y : 0;
    const vax = a.vx - a.va * ray, vay = a.vy + a.va * rax;
    const vbx = b ? b.vx - b.va * rby : 0, vby = b ? b.vy + b.va * rbx : 0;
    const rvx = vbx - vax, rvy = vby - vay;
    const vn = rvx * nx + rvy * ny;
    if (vn < -70) {
      if (a.sleeping) { a.sleeping = false; a.sleepy = 0; }
      if (b && b.sleeping) { b.sleeping = false; b.sleepy = 0; }
    }
    const invA = a.held || a.pinned || a.sleeping ? 0 : a.invMass;
    const invIA = a.held || a.pinned || a.sleeping ? 0 : a.invInertia;
    const invB = b ? (b.held || b.pinned || b.sleeping ? 0 : b.invMass) : 0;
    const invIB = b ? (b.held || b.pinned || b.sleeping ? 0 : b.invInertia) : 0;
    const crossA = (rax * ny - ray * nx) ** 2 * invIA;
    const crossB = b ? (rbx * ny - rby * nx) ** 2 * invIB : 0;
    const massSum = invA + invB + crossA + crossB;
    if (massSum <= 0) return;

    const apply = (ix, iy) => {
      a.vx -= ix * invA;
      a.vy -= iy * invA;
      a.va -= invIA * (rax * iy - ray * ix);
      if (b) {
        b.vx += ix * invB;
        b.vy += iy * invB;
        b.va += invIB * (rbx * iy - rby * ix);
      }
    };

    if (vn < 0) {
      const rest = vn < -120 ? Math.max(a.restitution, b ? b.restitution : 0.1) : 0;
      const j = (-(1 + rest) * vn) / massSum;
      apply(nx * j, ny * j);
      // Friction along the tangent.
      const tx = -ny, ty = nx;
      const vt = rvx * tx + rvy * ty;
      const crossTA = (rax * ty - ray * tx) ** 2 * invIA;
      const crossTB = b ? (rbx * ty - rby * tx) ** 2 * invIB : 0;
      let jt = -vt / (invA + invB + crossTA + crossTB);
      const mu = Math.min(a.friction, b ? b.friction : 0.8);
      jt = Math.max(-j * mu, Math.min(j * mu, jt));
      apply(tx * jt, ty * jt);
      if (this.onImpact && j > 260) this.onImpact(px, py, j / 60);
    }
    // Positional correction, split by inverse mass (ground takes none).
    const corr = Math.max(pen - 0.8, 0) * 0.25 / (invA + invB);
    a.x -= nx * corr * invA;
    a.y -= ny * corr * invA;
    if (b) {
      b.x += nx * corr * invB;
      b.y += ny * corr * invB;
    }
  }
}

function cross(ax, ay, bx, by) { return ax * by - ay * bx; }

// Returns a list of {nx, ny, x, y, pen} contacts, the normal pointing
// from a to b. Box/box pairs can produce several points (both corners of
// a resting face), which is what keeps stacked faces from rocking.
function contactsBetween(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const hit = circleCircle(a, b);
    return hit ? [hit] : [];
  }
  // circleBox reports the normal pointing from the box toward the circle;
  // the pair normal must point from a to b, so flip exactly when a is the
  // circle and b is the box.
  if (a.shape === 'circle' && b.shape === 'box') {
    const hit = circleBox(a, b, true);
    return hit ? [hit] : [];
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    const hit = circleBox(b, a, false);
    return hit ? [hit] : [];
  }
  return boxBox(a, b);
}

function circleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const pen = a.r + b.r - dist;
  if (pen <= 0) return null;
  const nx = dist > 0.001 ? dx / dist : 1, ny = dist > 0.001 ? dy / dist : 0;
  return { nx, ny, x: a.x + nx * (a.r - pen / 2), y: a.y + ny * (a.r - pen / 2), pen };
}

function circleBox(circle, box, flip) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const hw = box.w / 2, hh = box.h / 2;
  const qx = Math.max(-hw, Math.min(hw, lx));
  const qy = Math.max(-hh, Math.min(hh, ly));
  let nlx, nly, pen, px, py;
  if (qx === lx && qy === ly) {
    // Centre inside the box: push out through the nearest face.
    const left = lx + hw, right = hw - lx, top = ly + hh, bottom = hh - ly;
    const m = Math.min(left, right, top, bottom);
    if (m === left) { nlx = -1; nly = 0; pen = left + circle.r; px = -hw; py = ly; }
    else if (m === right) { nlx = 1; nly = 0; pen = right + circle.r; px = hw; py = ly; }
    else if (m === top) { nlx = 0; nly = -1; pen = top + circle.r; px = lx; py = -hh; }
    else { nlx = 0; nly = 1; pen = bottom + circle.r; px = lx; py = hh; }
  } else {
    const ddx = lx - qx, ddy = ly - qy;
    const dist = Math.hypot(ddx, ddy);
    pen = circle.r - dist;
    if (pen <= 0) return null;
    nlx = ddx / (dist || 1); nly = ddy / (dist || 1);
    px = qx; py = qy;
  }
  // Back to world space.
  const wc = Math.cos(box.angle), ws = Math.sin(box.angle);
  let nx = nlx * wc - nly * ws, ny = nlx * ws + nly * wc;
  const wx = box.x + px * wc - py * ws, wy = box.y + px * ws + py * wc;
  if (flip) { nx = -nx; ny = -ny; }
  return { nx, ny, x: wx, y: wy, pen };
}

function boxBox(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    axes.push({ x: c, y: s }, { x: -s, y: c });
  }
  let best = null;
  for (const axis of axes) {
    const pa = project(a, axis), pb = project(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return [];
    if (!best || overlap < best.pen) best = { nx: axis.x, ny: axis.y, pen: overlap };
  }
  // Normal must point from a to b.
  const dx = b.x - a.x, dy = b.y - a.y;
  if (best.nx * dx + best.ny * dy < 0) { best.nx = -best.nx; best.ny = -best.ny; }
  // Contact points: every corner of one box that lies inside the other.
  // A resting face contributes both of its corners, balancing the torque.
  const points = [];
  for (const p of boxCorners(a)) if (insideBox(p, b, 1.5)) points.push(p);
  for (const p of boxCorners(b)) if (insideBox(p, a, 1.5)) points.push(p);
  if (points.length === 0) {
    const pa = deepestCorner(a, best.nx, best.ny);
    const pb = deepestCorner(b, -best.nx, -best.ny);
    points.push({ x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 });
  }
  return points.map((p) => ({ nx: best.nx, ny: best.ny, pen: best.pen, x: p.x, y: p.y }));
}

export function insideBox(p, box, pad) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = p.x - box.x, dy = p.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  return Math.abs(lx) <= box.w / 2 + pad && Math.abs(ly) <= box.h / 2 + pad;
}

function project(b, axis) {
  let min = Infinity, max = -Infinity;
  for (const p of boxCorners(b)) {
    const v = p.x * axis.x + p.y * axis.y;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return { min, max };
}

function deepestCorner(b, nx, ny) {
  let bestP = null, bestV = -Infinity;
  for (const p of boxCorners(b)) {
    const v = p.x * nx + p.y * ny;
    if (v > bestV) { bestV = v; bestP = p; }
  }
  return bestP;
}

export { cross };
