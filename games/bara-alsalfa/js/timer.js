/* Reusable countdown timer */
Party.Timer = class {
  constructor(seconds, onTick, onEnd) { this.total = seconds; this.left = seconds; this.onTick = onTick; this.onEnd = onEnd; this.id = null; }
  start() {
    this.stop(); this.onTick(this.left, this.total);
    this.id = setInterval(() => {
      this.left--; this.onTick(this.left, this.total);
      if (this.left <= 0) { this.stop(); this.onEnd(); }
    }, 1000);
  }
  add(s) { this.left += s; this.total = Math.max(this.total, this.left); this.onTick(this.left, this.total); }
  stop() { clearInterval(this.id); this.id = null; }
};
