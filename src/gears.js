// Virtual shifting, for a trainer without gears of its own: changes its resistance as if the chain moved.
import { GRAVITY, ROLLING, roadForce } from './motion.js';

/** Chainring teeth divided by sprocket teeth, from easiest to hardest: the range of a road bike, in small steps. */
export const RATIOS = [0.75, 0.87, 0.99, 1.11, 1.23, 1.38, 1.53, 1.68, 1.86, 2.04, 2.22, 2.4, 2.61, 2.82, 3.03, 3.24, 3.49, 3.74, 3.99, 4.24, 4.54, 4.84, 5.14, 5.49];

/** The gear the chain sits on, written '34x14' -> 2.43. null if it cannot be read. */
export function gearRatio(text) {
  const [ring, cog, more] = (String(text ?? '').match(/\d+/g) ?? []).map(Number);
  return ring >= 20 && ring <= 70 && cog >= 9 && cog <= 60 && more === undefined ? ring / cog : null;
}

/** The rider must feel the road through the virtual gear, but the trainer applies its force through the real one.
 *  Returns the slope to send, with the trainer's own air drag turned off. */
export function virtualSlope(slope, speed, ratio, real, mass) {
  return ((roadForce(slope, speed, { mass }) * ratio) / real / (mass * GRAVITY) - ROLLING) * 100;
}
