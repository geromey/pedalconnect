// What recorded samples prove: do two power sources agree, and did the resistance follow the slope?
import { roadForce } from './motion.js';

const mean = (list) => (list.length ? list.reduce((sum, v) => sum + v, 0) / list.length : NaN);
const spread = (list) => { const m = mean(list); return Math.sqrt(mean(list.map((v) => (v - m) ** 2))); };
const HELD = 3; // seconds a reading stays valid without a new one

/** Average watts of each whole second, or null where nothing was received. */
function perSecond(samples, from, to) {
  const out = [];
  let last = null, i = 0;
  for (let second = Math.ceil(from); second + 1 <= to; second++) {
    const inside = [];
    while (i < samples.length && samples[i].t < second + 1) { const s = samples[i++]; if (s.watts === undefined) continue; last = s; if (s.t >= second) inside.push(s.watts); }
    out.push(inside.length ? mean(inside) : last && second + 1 - last.t <= HELD ? last.watts : null);
  }
  return out;
}

/** Compares two power sources recorded together. One often smooths more, so it reacts later: the delay is looked for first, up to 5 s.
 *  -> { seconds, a, b (average watts), difference (percent, b against a), typical (watts apart, second by second), delay (s b comes after a; null: too steady to tell) }
 *  or null if less than ten seconds can be compared. Seconds where both rest are left out. */
export function comparePower(a, b, { from = 0, to = Infinity } = {}) {
  const end = Math.min(to, a.at(-1)?.t ?? 0, b.at(-1)?.t ?? 0), start = Math.max(from, a[0]?.t ?? 0, b[0]?.t ?? 0);
  if (!(end > start)) return null;
  const A = perSecond(a, start, end), B = perSecond(b, start, end);
  const pairs = (delay) => A.flatMap((v, i) => { const w = B[i + delay]; return v == null || w == null || (v <= 0 && w <= 0) ? [] : [[v, w]]; });
  const apart = (list) => { const d = list.map(([v, w]) => w - v); return spread(d); };
  let delay = null;
  if (pairs(0).length >= 10 && spread(pairs(0).map(([v]) => v)) >= 10) {
    delay = 0;
    for (const d of [1, -1, 2, -2, 3, -3, 4, -4, 5, -5]) if (pairs(d).length >= 10 && apart(pairs(d)) < apart(pairs(delay)) - 0.01) delay = d;
  }
  const list = pairs(delay ?? 0);
  if (list.length < 10) return null;
  const [x, y] = [0, 1].map((k) => mean(list.map((p) => p[k])));
  return { seconds: list.length, a: x, b: y, difference: x ? (y / x - 1) * 100 : NaN, typical: mean(list.map(([v, w]) => Math.abs(w - v))), delay };
}

/** Torque at the crank, in N·m. It needs no gear. */
export const crankTorque = (watts, cadence) => watts / ((cadence * 2 * Math.PI) / 60);
/** Force at the wheel, in N, and the distance covered by one pedal turn, in m. Both need the wheel's speed (m/s). */
export const wheelForce = (watts, speed) => watts / speed;
export const development = (speed, cadence) => speed / (cadence / 60);

/** Measures how the resistance answered a slope, from two periods { from, to, slope } in seconds and the moment `at` when the slope changed.
 *  Only the second half of each period counts: speed must have settled, or inertia spoils the result.
 *  -> { flat, climb: { watts, cadence, speed, torque, force, steady }, felt, expected (N), ratio, torqueRatio, delay (s) }, or { problem } */
export function measureSlope(samples, { flat, climb, at = climb.from, mass = 85 }) {
  const settle = ({ from, to }) => {
    const list = samples.filter((s) => s.t >= (from + to) / 2 && s.t <= to && s.watts > 0 && s.speed > 1 && s.cadence > 0);
    if (list.length < 5) return null;
    const [watts, cadence, speed] = ['watts', 'cadence', 'speed'].map((k) => mean(list.map((s) => s[k])));
    return { watts, cadence, speed, torque: crankTorque(watts, cadence), force: wheelForce(watts, speed), steady: spread(list.map((s) => s.speed)) / speed < 0.05 };
  };
  if (!samples.some((s) => s.speed !== undefined)) return { problem: 'This trainer does not send its speed.' };
  const a = settle(flat), b = settle(climb);
  if (!a || !b) return { problem: 'Not enough pedalling was received during the two steps.' };
  const felt = b.force - a.force, expected = roadForce(climb.slope, b.speed, { mass }) - roadForce(flat.slope, a.speed, { mass });
  // The answer has come when the force stays past halfway
  const half = a.force + felt / 2, after = samples.filter((s) => s.t >= at && s.t <= climb.to && s.watts > 0 && s.speed > 1);
  const past = (s) => (wheelForce(s.watts, s.speed) - half) * Math.sign(felt) >= 0;
  const i = after.findIndex((s, k) => past(s) && after.slice(k, k + 4).every(past));
  return { flat: a, climb: b, felt, expected, ratio: felt / expected, torqueRatio: b.torque / a.torque, delay: i < 0 ? null : after[i].t - at, steady: a.steady && b.steady };
}
