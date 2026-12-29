export const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
export const wrap = (v, n) => v - n * Math.floor(v / n);
export const nearest = (v, n) => wrap(v + n / 2, n) - n / 2;
export const ease = (t) => t * t * (3 - 2 * t);
export const damp = (from, to, rate, dt) =>
  to + (from - to) * Math.exp(-rate * dt);

// The lazy cover renderer reads the same drag springs as the rope.
// No per-frame DOM events or style reads are needed to drive the mesh.
export const noteTracks = new WeakMap();

// Update every position and animation clock, but share the drawing budget
// on slow displays. Give the active rope first choice without starving the
// rest. A constant batch size avoids reallocating the atlas on odd counts.
export function noteBatch(items, now, limit) {
  if (items.length <= limit) return items;
  const rank = (item) => (now - item.painted) * (item.active ? 3 : 1);
  items.sort((a, b) => rank(b) - rank(a));
  return items.slice(0, limit);
}

// Velocity is measured in item intervals per second, independent of screen
// size and pointer event frequency. An exact exponential coast also gives
// a reproducible stopping distance on 60 Hz and 144 Hz displays.
export class Track {
  position = 0;
  velocity = 0;
  target = null;
  rate = 12;
  swing = 0;
  angular = 0;
  curl = 0;
  curlSpeed = 0;
  cruise = 0;
  hold = false;
  idle = 0;
  constructor(friction = 5.1) {
    this.friction = friction;
  }
  grab() {
    this.hold = true;
    this.idle = 0;
    this.target = null;
    this.velocity = this.cruise = 0;
  }
  stop() {
    this.hold = false;
    this.target = null;
    this.velocity = this.angular = this.curlSpeed = this.cruise = 0;
  }
  move(dx, dt) {
    const speed = clamp(dx / dt, -10, 10);
    this.velocity = damp(this.velocity, speed, 29, dt);
    this.idle = 0;
    this.position += dx;
  }
  release(idle, snap, instant = false) {
    this.hold = false;
    this.velocity = instant
      ? 0
      : this.velocity * Math.exp(-Math.max(0, idle - 0.032) * 18);
    if (snap) {
      const end = this.position + this.velocity / this.friction;
      this.seek(Math.round(end), instant, 9.2);
    }
  }
  seek(target, instant = false, rate = 12) {
    this.cruise = 0;
    this.rate = rate;
    this.target = target;
    if (instant) {
      this.position = target;
      this.target = null;
      this.velocity = 0;
      this.angular = this.swing = this.curl = this.curlSpeed = 0;
    }
  }
  tick(dt, pendulum = false, drive = 0) {
    if (this.hold) {
      this.idle += dt;
      if (this.idle > 0.055) this.velocity *= Math.exp(-dt * 22);
    } else {
      if (this.target !== null) {
        // Critical damping, preserving the incoming velocity at release.
        const error = this.position - this.target;
        const c = this.velocity + this.rate * error;
        const decay = Math.exp(-this.rate * dt);
        this.position = this.target + (error + c * dt) * decay;
        this.velocity = (this.velocity - this.rate * c * dt) * decay;
        if (Math.abs(error) < 0.0003 && Math.abs(this.velocity) < 0.003) {
          this.position = this.target;
          this.target = null;
          this.velocity = 0;
        }
      } else if (this.velocity) {
        const decay = Math.exp(-dt * this.friction);
        this.position += (this.velocity * (1 - decay)) / this.friction;
        this.velocity *= decay;
        if (Math.abs(this.velocity) < 0.003) this.velocity = 0;
      } else if (drive || this.cruise) {
        // Integrate a continuous belt independently of the fling. Braking
        // on a link takes just a few pixels, with a gentler return to speed.
        const rate = drive ? 6 : 22;
        const speed = damp(this.cruise, drive, rate, dt);
        this.position += drive * dt + (this.cruise - speed) / rate;
        this.cruise = Math.abs(speed - drive) < 0.0001 ? drive : speed;
      }
    }
    if (pendulum) {
      // Two damped modes. The clip turns first and the free end sweeps
      // past it on braking or reversal. Small substeps also cover slow frames.
      // During automatic travel the cover has its own breeze, as on the home page.
      const deflection = clamp(-this.velocity * 1.1, -5, 5);
      for (let left = dt; left > 0; left -= 1 / 120) {
        const h = Math.min(1 / 120, left);
        this.angular +=
          ((deflection - this.swing) * 100 - this.angular * 10) * h;
        this.swing += this.angular * h;
        this.curlSpeed +=
          ((-this.swing / 5 - this.curl) * 100 - this.curlSpeed * 10) * h;
        this.curl += this.curlSpeed * h;
      }
      if (Math.abs(this.swing) < 0.002 && Math.abs(this.angular) < 0.02)
        this.swing = this.angular = 0;
      if (Math.abs(this.curl) < 0.0005 && Math.abs(this.curlSpeed) < 0.005)
        this.curl = this.curlSpeed = 0;
    }
    return (
      this.hold ||
      this.cruise !== 0 ||
      this.target !== null ||
      this.velocity !== 0 ||
      (pendulum &&
        (this.swing !== 0 ||
          this.angular !== 0 ||
          this.curl !== 0 ||
          this.curlSpeed !== 0))
    );
  }
}

export function lineCount(count) {
  return count <= 5 ? 1 : count <= 10 ? 2 : 3;
}
export function placeOnLine(distance, count, unit, lab) {
  const edge = Math.abs(distance);
  // Non-linear spacing keeps all carriers on the same belt, without gaps
  // as a reduced carrier grows to fill the inspection station.
  const scale = lab ? 0.7 + 0.3 * Math.exp(-1.21 * distance * distance) : 1;
  const x = lab
    ? unit * (0.655 * distance + 0.25 * Math.tanh(distance * 1.28))
    : unit * distance;
  const opacity =
    count === 1
      ? 1
      : ease(clamp((count * 0.5 - edge) / Math.min(0.52, count * 0.22), 0, 1));
  return { x, scale, opacity };
}
