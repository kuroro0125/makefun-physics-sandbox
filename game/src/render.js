// render.js — all canvas drawing: a bright day at the lab, shaded
// materials, springs drawn as coils, impact dust and floating score popups.

export class Effects {
  constructor() {
    this.particles = [];
    this.popups = [];
    this.shake = 0;
  }

  burst(x, y, n, color, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.3 + Math.random() * 0.9);
      this.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        size: 2 + Math.random() * 3.5,
        color,
      });
    }
  }

  popup(x, y, text, color = '#ff8c1a') {
    this.popups.push({ x, y, text, color, life: 1.1 });
  }

  addShake(amount) {
    this.shake = Math.min(14, this.shake + amount);
  }

  update(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += 500 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const p of this.popups) {
      p.life -= dt;
      p.y -= 42 * dt;
    }
    this.popups = this.popups.filter((p) => p.life > 0);
    this.shake *= Math.pow(0.001, dt);
    if (this.shake < 0.05) this.shake = 0;
  }
}

export function drawScene(ctx, world, effects, dragInfo, time) {
  const W = world.width, H = world.height;
  ctx.save();
  if (effects.shake > 0) {
    ctx.translate((Math.random() - 0.5) * effects.shake * 2, (Math.random() - 0.5) * effects.shake * 2);
  }
  drawSky(ctx, W, H, time);
  drawGround(ctx, world);
  for (const sp of world.springs) drawSpring(ctx, sp);
  for (const b of world.bodies) drawShadow(ctx, world, b);
  for (const b of world.bodies) drawBody(ctx, b);
  if (dragInfo) drawDragAim(ctx, dragInfo);
  drawParticles(ctx, effects);
  drawPopups(ctx, effects);
  ctx.restore();
}

function drawSky(ctx, W, H, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#7ec8f7');
  grad.addColorStop(0.7, '#cdeffd');
  grad.addColorStop(1, '#eafbe7');
  ctx.fillStyle = grad;
  ctx.fillRect(-20, -20, W + 40, H + 40);
  // Sun with a soft halo.
  const sx = W - 110, sy = 74;
  ctx.fillStyle = 'rgba(255, 236, 150, 0.55)';
  ctx.beginPath(); ctx.arc(sx, sy, 52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#f5b301';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 4; i++) {
    const cx = ((time * (6 + i * 2) + i * 260) % (W + 240)) - 120;
    const cy = 44 + i * 34;
    cloud(ctx, cx, cy, 30 + (i % 3) * 9);
  }
}

function cloud(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(x + r * 0.9, y + 4, r * 0.72, 0, Math.PI * 2);
  ctx.arc(x - r * 0.9, y + 5, r * 0.66, 0, Math.PI * 2);
  ctx.fill();
}

function drawGround(ctx, world) {
  const gy = world.groundY;
  ctx.fillStyle = '#69b44c';
  ctx.fillRect(-20, gy, world.width + 40, world.height - gy + 20);
  ctx.fillStyle = '#4e9338';
  ctx.fillRect(-20, gy, world.width + 40, 7);
  // Grass tufts.
  ctx.strokeStyle = '#4e9338';
  ctx.lineWidth = 2;
  for (let x = 14; x < world.width; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, gy + 4);
    ctx.lineTo(x + 3, gy - 5);
    ctx.moveTo(x + 7, gy + 4);
    ctx.lineTo(x + 11, gy - 4);
    ctx.stroke();
  }
}

// Soft contact shadow on the ground under each body; it fades and
// shrinks as the body rises above the ground.
function drawShadow(ctx, world, b) {
  const radius = b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2;
  const bottom = b.y + (b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2);
  const height = Math.max(0, world.groundY - bottom);
  const t = Math.min(1, height / 320);
  const alpha = 0.34 * (1 - t) + 0.04;
  const rx = radius * (1.15 - 0.45 * t);
  ctx.save();
  ctx.fillStyle = `rgba(20, 40, 20, ${alpha.toFixed(3)})`;
  ctx.beginPath();
  ctx.ellipse(b.x, world.groundY + 7, rx, Math.max(3, rx * 0.22), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Deterministic per-body shade variation so identical crates/planks do
// not look stamped out. Seeded from the body's id: stable per body.
function bodyTint(b) {
  return ((b.id * 37) % 19) - 9;
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.shape === 'circle') {
    if (b.kind === 'star') drawStar(ctx, b);
    else drawBall(ctx, b);
  } else if (b.kind === 'plank') {
    drawPlank(ctx, b);
  } else {
    drawCrate(ctx, b);
  }
  ctx.restore();
  if (b.held) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(b.x, b.y, (b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2) + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBall(ctx, b) {
  const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.4, b.r * 0.2, 0, 0, b.r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.25, b.color);
  grad.addColorStop(1, shade(b.color, -45));
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = shade(b.color, -70);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.4, b.r * 0.22, 0, Math.PI * 2); ctx.fill();
}

function drawStar(ctx, b) {
  const spikes = 5;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const rad = i % 2 === 0 ? b.r + 4 : b.r * 0.55;
    const a = (i * Math.PI) / spikes - Math.PI / 2;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = b.scored ? '#ffb703' : '#ffd93b';
  ctx.fill();
  ctx.strokeStyle = '#e09f3e';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#7a4d00';
  ctx.beginPath(); ctx.arc(-4, -2, 1.8, 0, Math.PI * 2); ctx.arc(4, -2, 1.8, 0, Math.PI * 2); ctx.fill();
}

function drawCrate(ctx, b) {
  ctx.fillStyle = shade(b.color, bodyTint(b));
  ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(-b.w / 2, -b.h / 2, b.w, 7);
  ctx.strokeStyle = shade(b.color, -60);
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.beginPath();
  ctx.moveTo(-b.w / 2, -b.h / 2); ctx.lineTo(b.w / 2, b.h / 2);
  ctx.moveTo(b.w / 2, -b.h / 2); ctx.lineTo(-b.w / 2, b.h / 2);
  ctx.strokeStyle = 'rgba(120, 72, 20, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawPlank(ctx, b) {
  ctx.fillStyle = shade(b.color, bodyTint(b));
  ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.strokeStyle = shade(b.color, -55);
  ctx.lineWidth = 2;
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.strokeStyle = 'rgba(101, 58, 16, 0.5)';
  ctx.beginPath();
  for (const off of [-b.h / 5, b.h / 5]) {
    ctx.moveTo(-b.w / 2 + 4, off);
    ctx.bezierCurveTo(-b.w / 6, off - 2, b.w / 6, off + 2, b.w / 2 - 4, off);
  }
  ctx.stroke();
}

function drawSpring(ctx, sp) {
  const a = sp.a, b = sp.b;
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist, ny = dy / dist;
  const px = -ny, py = nx;
  const coils = 9;
  ctx.strokeStyle = '#5a6c7d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const off = (i % 2 === 0 ? -1 : 1) * 8;
    ctx.lineTo(a.x + dx * t + px * off, a.y + dy * t + py * off);
  }
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  ctx.fillStyle = '#37474f';
  ctx.beginPath(); ctx.arc(a.x, a.y, 4, 0, Math.PI * 2); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
}

function drawDragAim(ctx, drag) {
  ctx.strokeStyle = 'rgba(30, 90, 160, 0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.moveTo(drag.body.x, drag.body.y);
  ctx.lineTo(drag.body.x - drag.vx * 0.18, drag.body.y - drag.vy * 0.18);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawParticles(ctx, effects) {
  for (const p of effects.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPopups(ctx, effects) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px system-ui, sans-serif';
  for (const p of effects.popups) {
    ctx.globalAlpha = Math.min(1, p.life);
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.strokeText(p.text, p.x, p.y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1;
}

// Darken/lighten a #rrggbb colour by an amount in [-255, 255].
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt), g = clamp(((n >> 8) & 0xff) + amt), bl = clamp((n & 0xff) + amt);
  return `rgb(${r},${g},${bl})`;
}
