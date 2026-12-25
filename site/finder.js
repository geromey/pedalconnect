// Finds a button that PedalConnect does not know: first it learns what the devices say while nothing is pressed, then it notices what is different.
const AFTER = 3; // seconds after a known press during which its device may still speak of it: the Tacx Neo Bike repeats its state every 2 s

/** The channels of the Bluetooth standard, in the short form of signals.js, such as 2a64: they measure the ride and change all the time. A maker puts its buttons on its own. */
const STANDARD = /^2[ab][0-9a-f]{2}$/;

export class Finder {
  constructor() {
    this.learning = true;
    this.usual = new Map(); // messages of one length on one channel -> the values each byte had
    this.pressed = new Map(); // device -> when one of its known buttons last moved
    this.heard = []; // { t, device, channel } of every message that is different
  }
  listen() { this.learning = false; }

  /** One message, at `t` seconds. Returns true if it is different from those received while nothing was pressed. */
  frame(t, device, channel, bytes) {
    if (STANDARD.test(channel)) return false;
    const key = `${device} ${channel} ${bytes.length}`, usual = this.usual.get(key);
    if (this.learning) {
      if (usual) bytes.forEach((b, i) => usual[i].add(b)); else this.usual.set(key, [...bytes].map((b) => new Set([b])));
      return false;
    }
    if (t - (this.pressed.get(device) ?? -Infinity) < AFTER) { // the trace of a known button becomes usual
      usual?.forEach((values, i) => { if (values.size === 1) usual[i] = new Set([bytes[i]]); });
      return false;
    }
    // A byte that never stood still, such as a clock, says nothing about a button
    const different = !usual || usual.some((values, i) => values.size === 1 && !values.has(bytes[i]));
    if (different) this.heard.push({ t, device, channel });
    return different;
  }

  /** A button that has a name moved: the message just received was about it. */
  known(t, device) {
    this.pressed.set(device, t);
    while (this.heard.length && this.heard.at(-1).device === device && t - this.heard.at(-1).t < 0.05) this.heard.pop();
  }

  /** One message alone can be anything: a press gives two, down and up. */
  get found() { return this.heard.length > 1; }
  /** Where they came from -> [{ device, channel, messages }] */
  get sources() {
    const all = new Map();
    for (const { device, channel } of this.heard) { const key = `${device} ${channel}`, s = all.get(key) ?? { device, channel, messages: 0 }; s.messages++; all.set(key, s); }
    return [...all.values()];
  }
}
