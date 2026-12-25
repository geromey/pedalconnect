// Records a ride and writes it as a FIT file, which Strava and Garmin Connect accept. Nothing leaves the browser.
import { Motion } from './motion.js';

const EPOCH = 631065600; // FIT time starts on December 31, 1989
const DEVELOPMENT = 255; // manufacturer for projects without an official number
const CYCLING = 2, VIRTUAL = 58;
const PAUSE = 2; // s: a longer gap between two points is a pause
const STALE = 6 * 3600; // s: after a stop this long, a new ride starts
const SAVE = 15; // s between two saves in the browser

// FIT types: code, size, writer, "missing" value
const TYPES = {
  enum: [0x00, 1, 'setUint8', 0xff], u8: [0x02, 1, 'setUint8', 0xff], u16: [0x84, 2, 'setUint16', 0xffff],
  s32: [0x85, 4, 'setInt32', 0x7fffffff], u32: [0x86, 4, 'setUint32', 0xffffffff],
};
const START = { time: [253, 'u32'], event: [0, 'enum'], type: [1, 'enum'], start: [2, 'u32'], lat: [3, 's32'], lon: [4, 's32'], elapsed: [7, 'u32'], timer: [8, 'u32'], distance: [9, 'u32'] }; // same in a lap and a session
// Message: its FIT number, then its fields
const MESSAGES = {
  file: [0, { type: [0, 'enum'], manufacturer: [1, 'u16'], product: [2, 'u16'], created: [4, 'u32'] }],
  event: [21, { time: [253, 'u32'], event: [0, 'enum'], type: [1, 'enum'] }],
  record: [20, { time: [253, 'u32'], lat: [0, 's32'], lon: [1, 's32'], altitude: [2, 'u16'], heartRate: [3, 'u8'], cadence: [4, 'u8'], distance: [5, 'u32'], speed: [6, 'u16'], watts: [7, 'u16'] }],
  lap: [19, { ...START, avgSpeed: [13, 'u16'], maxSpeed: [14, 'u16'], avgHeart: [15, 'u8'], maxHeart: [16, 'u8'], avgCadence: [17, 'u8'], avgPower: [19, 'u16'], maxPower: [20, 'u16'], ascent: [21, 'u16'], descent: [22, 'u16'], trigger: [24, 'enum'], sport: [25, 'enum'], subSport: [39, 'enum'] }],
  session: [18, { ...START, sport: [5, 'enum'], subSport: [6, 'enum'], avgSpeed: [14, 'u16'], maxSpeed: [15, 'u16'], avgHeart: [16, 'u8'], maxHeart: [17, 'u8'], avgCadence: [18, 'u8'], avgPower: [20, 'u16'], maxPower: [21, 'u16'], ascent: [22, 'u16'], descent: [23, 'u16'], firstLap: [25, 'u16'], laps: [26, 'u16'], trigger: [28, 'enum'] }],
  activity: [34, { time: [253, 'u32'], timer: [0, 'u32'], sessions: [1, 'u16'], kind: [2, 'enum'], event: [3, 'enum'], type: [4, 'enum'], local: [5, 'u32'] }],
};
const NAMES = Object.keys(MESSAGES);

function crc(bytes) {
  let c = 0;
  for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xa001 : c >> 1; }
  return c;
}
/** Metres up and down. Changes under 1 m are ignored. */
function climbs(heights) {
  if (!heights.length) return {};
  let from = heights[0], ascent = 0, descent = 0;
  for (const h of heights) if (Math.abs(h - from) >= 1) { if (h > from) ascent += h - from; else descent += from - h; from = h; }
  return { ascent, descent };
}
const known = (points, key) => points.map((p) => p[key]).filter(Number.isFinite);
const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const most = (list) => (list.length ? list.reduce((a, b) => Math.max(a, b)) : null);

/** Bytes of a FIT file. points, one per second at most: { time (s, Unix), distance (m), speed (m/s), and if known
 *  lat, lon (degrees), altitude (m), watts, cadence (rpm), heartRate (bpm) }. What no point knows is left out of the file. */
export function encodeFit(points) {
  if (!points.length) throw new Error('A FIT file needs at least one point.');
  const out = [], defined = new Map();
  const message = (name, values, has = (key) => Number.isFinite(values[key])) => {
    const local = NAMES.indexOf(name), [number, all] = MESSAGES[name];
    if (!defined.has(name)) {
      const fields = Object.entries(all).filter(([key]) => has(key));
      defined.set(name, fields);
      out.push(0x40 | local, 0, 0, number, 0, fields.length);
      for (const [, [field, type]] of fields) out.push(field, TYPES[type][1], TYPES[type][0]);
    }
    out.push(local);
    for (const [key, [, type]] of defined.get(name)) {
      const [, size, write, missing] = TYPES[type], view = new DataView(new ArrayBuffer(size)), value = values[key];
      view[write](0, Number.isFinite(value) ? Math.max(type === 's32' ? -missing : 0, Math.min(missing - 1, Math.round(value))) : missing, true);
      out.push(...new Uint8Array(view.buffer));
    }
  };
  const scaled = (value, k) => (Number.isFinite(value) ? value * k : null);
  const place = ({ lat, lon }) => (Number.isFinite(lat) && Number.isFinite(lon) ? { lat: (lat * 2 ** 31) / 180, lon: (lon * 2 ** 31) / 180 } : {});
  const timer = (time, type) => message('event', { time: time - EPOCH, event: 0, type }); // 0 start, 1 pause, 4 end

  const first = points[0], last = points.at(-1), placed = points.some((p) => 'lat' in place(p));
  const inRecords = (key) => (key === 'lat' || key === 'lon' ? placed : points.some((p) => Number.isFinite(p[key])));
  message('file', { type: 4, manufacturer: DEVELOPMENT, product: 1, created: first.time - EPOCH });
  timer(first.time, 0);
  let paused = 0;
  points.forEach((p, i) => {
    const before = points[i - 1];
    if (before && p.time - before.time > PAUSE) { paused += p.time - before.time; timer(before.time, 1); timer(p.time, 0); }
    message('record', { ...place(p), time: p.time - EPOCH, altitude: Number.isFinite(p.altitude) ? (p.altitude + 500) * 5 : null, distance: scaled(p.distance, 100), speed: scaled(p.speed, 1000), watts: p.watts, cadence: p.cadence, heartRate: p.heartRate }, inRecords);
  });
  timer(last.time, 4);

  const elapsed = last.time - first.time, moving = elapsed - paused, fastest = most(known(points, 'speed')) ?? 0;
  const power = known(points, 'watts'), hearts = known(points, 'heartRate');
  const total = {
    ...place(first), time: last.time - EPOCH, type: 1, start: first.time - EPOCH, sport: CYCLING, subSport: VIRTUAL, elapsed: elapsed * 1000, timer: moving * 1000, distance: scaled(last.distance, 100),
    avgSpeed: moving ? Math.min(fastest, last.distance / moving) * 1000 : 0, maxSpeed: fastest * 1000, avgPower: mean(power), maxPower: most(power), avgHeart: mean(hearts), maxHeart: most(hearts),
    avgCadence: mean(known(points, 'cadence').filter((c) => c > 0)), ...climbs(known(points, 'altitude')),
  };
  message('lap', { ...total, event: 9, trigger: 7 });
  message('session', { ...total, event: 8, trigger: 0, firstLap: 0, laps: 1 });
  message('activity', { time: total.time, timer: total.timer, sessions: 1, kind: 0, event: 26, type: 1, local: total.time - new Date(last.time * 1000).getTimezoneOffset() * 60 });

  const file = new Uint8Array(14 + out.length + 2), view = new DataView(file.buffer);
  file.set([14, 0x10]); view.setUint16(2, 2195, true); view.setUint32(4, out.length, true); file.set([0x2e, 0x46, 0x49, 0x54], 8); // .FIT
  view.setUint16(12, crc(file.subarray(0, 12)), true); file.set(out, 14); view.setUint16(file.length - 2, crc(file.subarray(0, -2)), true);
  return file;
}

const round = (value, k) => (Number.isFinite(value) ? Math.round(value * k) / k : null);
const COLUMNS = ['time', 'lat', 'lon', 'altitude', 'distance', 'speed', 'watts', 'cadence', 'heartRate']; // a point is kept as a list, in this order
const asPoint = (row) => Object.fromEntries(COLUMNS.map((key, i) => [key, row[i]]));

/** One point per second, kept in the browser if the page reloads. */
export class FitRecorder {
  constructor(ride, { name = 'pedalconnect', heartRate = true, storage = ride.storage, storageKey = `${ride.storageKey}-fit` } = {}) {
    Object.assign(this, { ride, name, heartRate, storage, storageKey });
    this.motion = new Motion({ mass: ride.mass });
    this.points = this.load(''); this.last = this.load('-last');
    this.distance = this.points.at(-1)?.[4] ?? 0; this.savedAt = 0; this.empty();
    this.archiveIfOld();
    globalThis.addEventListener?.('pagehide', () => this.save());
  }

  /** Call it on every frame. `seconds` since the last call. speed in m/s, altitude in m, lat and lon in degrees: what the game knows.
   *  Without a speed, it is worked out from the watts and the slope given to ride.setSlope(). */
  update(seconds, { speed, altitude, lat, lon } = {}) {
    const dt = Math.min(1, Math.max(0, seconds)) || 0, { ride } = this, { pedals, watts, cadence, heartRate } = ride.read(), powered = !!ride.source;
    const pace = Math.max(0, Number.isFinite(speed) ? speed : this.motion.step(dt, { watts, slope: ride.wanted }));
    const pedalling = watts > 0 || cadence > 0;
    if (!pedals || (!pedalling && (!this.points.length || pace < 0.3))) return; // waits for the first pedal stroke, pauses when stopped
    this.archiveIfOld();
    this.distance += pace * dt;
    if (powered) { this.joules += watts * dt; this.powered += dt; }
    const time = Math.floor(Date.now() / 1000);
    if (time <= (this.points.at(-1)?.[0] ?? 0)) return;
    const placed = Number.isFinite(lat) && Number.isFinite(lon);
    this.points.push([time, placed ? round(lat, 1e6) : null, placed ? round(lon, 1e6) : null, round(altitude, 10), round(this.distance, 10), round(pace, 100),
      this.powered ? Math.round(this.joules / this.powered) : powered ? watts : null, round(cadence, 1), this.heartRate ? heartRate : null]);
    this.empty();
    if (time - this.savedAt >= SAVE) { this.savedAt = time; this.save(); }
  }
  empty() { this.joules = this.powered = 0; } // the watts since the last point

  /** Seconds ridden, without the pauses */
  get duration() { return this.points.length; }
  /** Ends the ride. Returns its file, or null if there is nothing to save. The file stays available from lastFile(). */
  finish() { return this.archive() ? this.lastFile() : null; }
  /** The file of the last finished ride, or null */
  lastFile() {
    if (this.last.length < 2) return null;
    const d = new Date(this.last[0][0] * 1000), two = (n) => String(n).padStart(2, '0');
    const when = [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()].map(two).join('-');
    return new File([encodeFit(this.last.map(asPoint))], `${this.name}-${when}.fit`, { type: 'application/vnd.ant.fit' });
  }

  archive() {
    if (this.points.length < 2) return false;
    this.last = this.points; this.write('-last', this.last);
    this.points = []; this.distance = 0; this.empty(); this.save();
    return true;
  }
  archiveIfOld() {
    if (!this.points.length || Date.now() / 1000 - this.points.at(-1)[0] <= STALE) return;
    if (!this.archive()) { this.points = []; this.distance = 0; } // a single point is not a ride
  }
  save() { this.write('', this.points); }
  write(end, points) { try { this.storage?.setItem(this.storageKey + end, JSON.stringify(points)); } catch {} } // private browsing or full: the ride stays in memory
  load(end) {
    try {
      const rows = JSON.parse(this.storage?.getItem(this.storageKey + end) ?? '[]');
      return Array.isArray(rows) && rows.every((row) => Array.isArray(row) && [0, 4, 5].every((i) => Number.isFinite(row[i]))) ? rows : [];
    } catch { return []; }
  }
}
/** See FitRecorder for the options. */
export const createFitRecorder = (ride, options) => new FitRecorder(ride, options);

/** Puts a file in the player's downloads. Call it from a click. */
export function download(file) {
  const url = URL.createObjectURL(file), link = Object.assign(document.createElement('a'), { href: url, download: file.name });
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
