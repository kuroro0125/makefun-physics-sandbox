// input.js — Pointer Events for mouse and touch alike. It converts
// pointer positions to canvas coordinates, tracks a short movement
// history (so a release can fling a body with the pointer's velocity),
// and forwards down/move/up to the game's handlers.

export function attachInput(canvas, handlers) {
  const history = [];
  let pointerId = null;

  function toLocal(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  }

  function velocity() {
    if (history.length < 2) return { vx: 0, vy: 0 };
    const last = history[history.length - 1];
    let first = history[0];
    for (const h of history) {
      if (last.t - h.t >= 60) first = h;
    }
    const dt = Math.max(1, last.t - first.t) / 1000;
    const clamp = (v) => Math.max(-1900, Math.min(1900, v));
    return { vx: clamp((last.x - first.x) / dt), vy: clamp((last.y - first.y) / dt) };
  }

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    pointerId = e.pointerId;
    const p = toLocal(e);
    history.length = 0;
    history.push({ ...p, t: performance.now() });
    handlers.down(p.x, p.y);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (pointerId === null || e.pointerId !== pointerId) return;
    const p = toLocal(e);
    history.push({ ...p, t: performance.now() });
    if (history.length > 14) history.shift();
    handlers.move(p.x, p.y, velocity());
  });

  function end(e) {
    if (pointerId === null || e.pointerId !== pointerId) return;
    const p = toLocal(e);
    const now = performance.now();
    // If the pointer sat still for >150 ms before release, there is no
    // fling at all — the stale motion history must not launch the body.
    const lastT = history.length > 0 ? history[history.length - 1].t : now;
    const stationary = now - lastT > 150;
    // Push the release position into the history before computing the
    // release velocity, so the final segment of the drag counts.
    history.push({ ...p, t: now });
    const vel = stationary ? { vx: 0, vy: 0 } : velocity();
    handlers.up(p.x, p.y, vel);
    pointerId = null;
    history.length = 0;
  }
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
}
