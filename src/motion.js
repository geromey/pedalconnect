// The physics of a bike on a road. A game with its own physics does not need this file.
export const GRAVITY = 9.81, ROLLING = 0.005, AIR = 0.24; // AIR: half the air density times a drag area of 0.4 m²

/** Force in newtons that holds the rider back at `speed` (m/s) on a slope in percent. */
export function roadForce(slope, speed, { mass = 85, rolling = ROLLING, air = AIR } = {}) {
  const angle = Math.atan(slope / 100);
  return air * speed * speed + mass * GRAVITY * (rolling * Math.cos(angle) + Math.sin(angle));
}

/** Turns watts into speed. */
export class Motion {
  constructor({ mass = 85, rolling = ROLLING, air = AIR, brakes = 5 } = {}) {
    Object.assign(this, { mass, rolling, air, brakes }); // brakes: m/s² at full braking
    this.speed = this.distance = 0;
  }
  /** Moves on by `seconds`. slope in percent, brake from 0 to 1. Returns the speed in m/s. */
  step(seconds, { watts = 0, slope = 0, brake = 0 } = {}) {
    for (let left = Math.min(1, Math.max(0, seconds)); left > 1e-9; left -= 0.05) { // small steps stay stable at low frame rates
      const dt = Math.min(0.05, left);
      const push = Math.max(0, watts) / Math.max(this.speed, 1.5) - roadForce(slope, this.speed, this);
      this.speed = Math.max(0, this.speed + (push / this.mass - brake * this.brakes) * dt); // never rolls backwards
      this.distance += this.speed * dt;
    }
    return this.speed;
  }
}
