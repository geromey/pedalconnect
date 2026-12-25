// PedalConnect: connects smart trainers, power meters, cadence sensors, heart rate straps and controllers to a web game. Start with createRide().
import { Devices } from './devices.js';
import { Buttons, LAYOUTS, layoutsOf } from './buttons.js';
import { BIKES, PROOF, findBike } from './bikes.js';
import { RATIOS, gearRatio, virtualSlope } from './gears.js';
import { AIR, Motion } from './motion.js';

export { Motion, LAYOUTS, BIKES, PROOF, findBike };
export const VERSION = '0.2.0';

const REAL_RATIO = 34 / 14; // if the player does not say which gear the chain is on
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
const travel = (v) => clamp((v / 100 - 0.1) / 0.9, 0, 1); // the first tenth of a paddle does nothing
const SETTINGS = { buttons: {}, slopeScale: 1, virtualGears: false, realGear: '34x14' };

export class Ride {
  constructor({
    actions = {}, controls, mass = 85, // kg, rider and bike
    minSlope = -10, maxSlope = 20, slopeRate = 3, // percent, and percent per second
    bluetooth = globalThis.navigator?.bluetooth, storage = defaultStorage(), storageKey = 'pedalconnect',
  } = {}) {
    Object.assign(this, { mass, minSlope, maxSlope, slopeRate, bluetooth, storage, storageKey });
    this.listeners = new Map();
    this.settings = { ...SETTINGS, ...this.load() };
    this.pauses = new Set(); // functions that say whether the player is in a menu
    this.wanted = 0; this.speed = null; this.gearIndex = 11;
    this.buttons = new Buttons({
      actions, controls, choices: () => this.settings.buttons, paused: () => this.paused,
      hold: (name, on) => this.emit('hold', name, on),
      tap: (name) => { if (name === 'gearUp') this.shift(1); else if (name === 'gearDown') this.shift(-1); else this.emit('action', name); },
    });
    this.hub = new Devices({
      changed: () => this.emit('change'),
      lost: (device) => this.emit('lost', device),
      button: (id, down, device) => { this.emit('button', id, down, device); this.buttons.set(id, down); },
      drop: (id) => { this.emit('button', id, false); this.buttons.drop(id); },
      heard: (device, kind) => this.emit('data', device, kind),
      frame: (frame) => this.emit('frame', frame),
      ready: (device, trainer) => this.lead(device, trainer),
    });
    globalThis.addEventListener?.('pagehide', () => { for (const d of this.devices) d.trainer?.release(); }); // best effort: the page may close first
  }

  // --- Events: change, action(name), hold(name, on), button(id, on), lost(device), data(device, kind), gear(gear), frame(frame) ---
  /** Returns a function that stops listening. */
  on(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
    return () => this.listeners.get(type).delete(listener);
  }
  emit(type, ...args) { for (const listener of [...(this.listeners.get(type) ?? [])]) listener(...args); }

  // --- Devices ---
  get supported() { return !!this.bluetooth; }
  get devices() { return this.hub.list; }
  get adding() { return this.hub.adding; }
  /** Why the last add() gave nothing; empty if the player simply closed the list. */
  get message() { return this.hub.message; }
  /** Call it from a click. { explore: true } accepts any device and listens to all of it. */
  add({ bluetooth = this.bluetooth, ...options } = {}) { return this.hub.add(bluetooth, options); }
  remove(device) { return this.hub.remove(device); }
  /** Listens to all of a device already connected, as add({ explore: true }) does: its 'frame' events then have the channels the library does not read. */
  explore(device) { return this.hub.explore(device); }
  /** The rider says which bike it is: a key of BIKES, or null. Only needed if `device.bike` is wrong or null. */
  choose(device, key) { return this.hub.choose(device, key); }
  /** Flat road, then lets every device go. */
  async close() { await Promise.all(this.devices.map((d) => this.remove(d))); }

  // --- Reading ---
  /** The device whose watts count: a power meter before the trainer, for as long as it speaks. */
  get source() {
    const now = performance.now(), live = this.devices.filter((d) => d.reader.pedalling(now) && d.reader.watts !== undefined);
    return live.find((d) => d.kinds.has('power')) ?? live[0] ?? null;
  }
  /** Everything a game needs, at this instant:
   *  { pedals: something measures the pedalling, watts, cadence (null: not measured), heartRate (or null), steer -1..1, brake 0..1, gear (or null) } */
  read() {
    const now = performance.now(), { source } = this;
    const fresh = this.devices.map((d) => d.reader).filter((r) => r.pedalling(now));
    const pull = (pick) => Math.max(0, ...this.devices.map((d) => travel(pick(d.reader.paddles))));
    const { buttons, paused } = this, amount = (key) => this.devices.reduce((sum, d) => sum + d.reader[key], 0);
    return {
      pedals: this.devices.some((d) => d.kinds.has('trainer') || d.kinds.has('power') || d.reader.cadence !== undefined),
      watts: Math.max(0, source?.reader.watts ?? 0),
      cadence: source?.reader.cadence ?? fresh.find((r) => r.cadence !== undefined)?.cadence ?? null,
      heartRate: this.devices.find((d) => d.reader.pulse(now))?.reader.heartRate ?? null,
      steer: paused ? 0 : clamp(pull((p) => p.R) - pull((p) => -p.L) + amount('steer') + buttons.level('right', 0.4, 0.5) - buttons.level('left', 0.4, 0.5), -1, 1),
      brake: paused ? 0 : Math.min(1, Math.max(pull((p) => p.L), pull((p) => -p.R), amount('brake'), buttons.level('brake', 0.2, 0.6))),
      gear: this.gear,
    };
  }
  /** True while a held action is on. */
  holding(action) { return !this.paused && this.buttons.doing(action); }
  /** True while a menu is open that sets the buttons: they do not play. */
  get paused() { return [...this.pauses].some((says) => says()); }
  /** The buttons do not play for as long as `says()` is true, for your own menu. Returns a function that ends it. */
  pauseWhile(says) { this.pauses.add(says); return () => this.pauses.delete(says); }
  /** The game's actions that no button of the connected devices does. Empty if none has buttons. */
  get unplaced() { const layouts = layoutsOf(this.devices); return layouts.length ? this.buttons.own.filter((action) => !this.buttons.placesOf(action, layouts).length) : []; }

  // --- Resistance ---
  get controllable() { return this.devices.some((d) => d.controllable); }
  /** Slope of the road under the rider, in percent. Call it as often as you like. `speed` in m/s: the game's, only used by virtual gears. */
  setSlope(percent, { speed = null } = {}) {
    if (!Number.isFinite(percent)) throw new TypeError('setSlope() needs a number, in percent');
    this.wanted = percent; this.speed = speed;
  }
  get slope() { return clamp(this.wanted * this.settings.slopeScale, this.minSlope, this.maxSlope); }

  lead(device, trainer) {
    const through = (slope) => {
      if (!this.virtual) return { slope, air: AIR };
      const real = gearRatio(this.settings.realGear) ?? REAL_RATIO, ratio = RATIOS[this.gearIndex];
      const speed = this.speed ?? ((device.reader.speed ?? 0) * ratio) / real; // without the game's speed: the wheel's, as if in the virtual gear
      return { slope: clamp(virtualSlope(slope, speed, ratio, real, this.mass), this.minSlope, this.maxSlope), air: 0 };
    };
    trainer.follow(() => this.slope, through, this.slopeRate).catch((error) => {
      trainer.close(); device.notes.push(`No resistance: ${error.message}`); this.emit('change');
    });
  }

  // --- Gears ---
  /** Virtual gears are on: the player asked for them, and the trainer has none of its own. */
  get virtual() { return this.settings.virtualGears && this.controllable && !this.devices.some((d) => d.kinds.has('trainer') && d.hasGears); }
  /** { virtual: true, number, count, ratio }, or the bike's own, or null.
   *  Its own is { virtual: false, front, fronts, rear, rears } in positions, or { virtual: false, frontTeeth, rearTeeth } on a Tacx Neo Bike. */
  get gear() {
    if (this.virtual) return { virtual: true, number: this.gearIndex + 1, count: RATIOS.length, ratio: RATIOS[this.gearIndex] };
    const own = this.devices.find((d) => d.reader.gear)?.reader.gear;
    return own ? { virtual: false, ...own } : null;
  }
  shift(step) {
    if (!this.virtual) return;
    this.gearIndex = clamp(this.gearIndex + step, 0, RATIOS.length - 1);
    for (const d of this.devices) d.trainer?.wake(); // do not wait for the next command
    this.emit('gear', this.gear);
  }

  // --- The player's settings, kept in this browser ---
  load() { try { return JSON.parse(this.storage?.getItem(this.storageKey) ?? '{}'); } catch { return {}; } }
  /** set({ slopeScale: 0.5 }), set({ virtualGears: true, realGear: '34x14' }) */
  set(changes) {
    Object.assign(this.settings, changes);
    try { this.storage?.setItem(this.storageKey, JSON.stringify(this.settings)); } catch {} // private browsing or full
    for (const d of this.devices) d.trainer?.wake();
    this.emit('change');
  }
  /** What a button does: bind('play.R.A', 'hop', 'bell'). bind('play.R.A') goes back to the default. */
  bind(id, press, long = 'none') {
    const buttons = { ...this.settings.buttons };
    if (press) buttons[id] = [press, long]; else delete buttons[id];
    this.set({ buttons });
  }
}

function defaultStorage() { try { return globalThis.localStorage ?? null; } catch { return null; } }

/** See Ride for the options. */
export const createRide = (options) => new Ride(options);
