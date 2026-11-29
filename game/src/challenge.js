// challenge.js — "Star Topple": knock all three stars off the tower and
// onto the ground within 60 seconds. Each grounded star is worth 100
// points, and finishing early adds a time bonus. Challenge runs allow
// only 2 bombs, and a star scores only when it touches the ground while
// NOT being held by the Hand tool.

export class Challenge {
  constructor() {
    this.active = false;
    this.score = 0;
    this.timeLeft = 60;
    this.starsDown = 0;
    this.finished = false;
    this.won = false;
    this.bombsLeft = 2;
  }

  start() {
    this.active = true;
    this.score = 0;
    this.timeLeft = 60;
    this.starsDown = 0;
    this.finished = false;
    this.won = false;
    this.bombsLeft = 2;
  }

  stop() {
    this.active = false;
  }

  // Spend one challenge bomb. Returns false when the budget is spent.
  useBomb() {
    if (this.bombsLeft <= 0) return false;
    this.bombsLeft -= 1;
    return true;
  }

  // Called every frame while the challenge runs. `world` is checked for
  // stars resting on the ground. Returns events for the HUD/audio layer.
  update(world, dt) {
    const events = [];
    if (!this.active || this.finished) return events;
    this.timeLeft -= dt;
    for (const b of world.bodies) {
      if (b.kind !== 'star' || b.scored) continue;
      // A star held by the Hand tool never scores, even on the ground;
      // it can still score later once released and grounded unheld.
      if (b.held) continue;
      const restingOnGround = b.y + b.r >= world.groundY - 3 && Math.abs(b.vy) < 260;
      if (restingOnGround) {
        b.scored = true;
        this.starsDown += 1;
        this.score += 100;
        events.push({ type: 'star', x: b.x, y: b.y, score: this.score });
      }
    }
    if (this.starsDown >= 3) {
      this.finished = true;
      this.won = true;
      const bonus = Math.ceil(this.timeLeft) * 10;
      this.score += bonus;
      events.push({ type: 'win', bonus });
    } else if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.finished = true;
      this.won = false;
      events.push({ type: 'timeout' });
    }
    return events;
  }
}
