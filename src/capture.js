// Records what the devices send, byte for byte, and reads it back: to add a device, to test the decoding, to compare two power sources.
import { CHANNEL, short } from './signals.js';
import { Reader } from './reader.js';
import { bikeOf, findBike } from './bikes.js';

export const FORMAT = 'pedalconnect-capture', FORMAT_VERSION = 1;
const HEART = short(CHANNEL.heart), CONTROL = short(CHANNEL.control), BIKE = short(CHANNEL.bikeData), POWER = short(CHANNEL.power), CSC = short(CHANNEL.csc);

export const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
export const fromHex = (text) => Uint8Array.from(text.match(/../g) ?? [], (pair) => parseInt(pair, 16));
const viewOf = (hex) => new DataView(fromHex(hex).buffer);

/** Device names often end with a serial number, which identifies the owner's device. */
export const anonymous = (name) => name.replace(/(\b[0-9A-F]{4,}|\d[0-9A-F]{3,})[LR]?$/i, '…');

/** A trainer can include heart rate in Indoor Bike Data, even without a separate strap. */
export function withoutHeart(channel, hex) {
  const id = short(channel);
  if (id === HEART) return null;
  if (id !== BIKE || !(parseInt(hex.slice(2, 4), 16) & 2)) return hex;
  const bytes = fromHex(hex), flags = bytes[0] | (bytes[1] << 8);
  let i = flags & 1 ? 2 : 4; // flags and optional speed
  for (const [bit, size] of [2, 2, 2, 3, 2, 2, 2, 5].entries()) if (flags & (2 << bit)) i += size;
  if (i >= bytes.length) return null; // truncated
  bytes[1] &= ~2;
  return toHex(bytes.subarray(0, i)) + hex.slice((i + 1) * 2);
}

/** Starts at once. Heart rate is health data: it is left out unless asked for. */
export class Recorder {
  constructor(ride, { heartRate = false } = {}) {
    this.ride = ride; this.start = performance.now();
    this.events = []; this.notes = []; this.seen = new Map();
    this.stopListening = ride.on('frame', ({ device, channel, bytes, out }) => {
      const hex = heartRate ? toHex(bytes) : withoutHeart(channel, toHex(bytes));
      if (hex === null) return;
      this.seen.set(device.id, device);
      this.events.push([this.now(), device.id, channel, hex, ...(out ? ['sent'] : [])]);
    });
  }
  /** Seconds since the start */
  now() { return Math.round(performance.now() - this.start) / 1000; }
  /** Says what the rider is doing or sees: without it, nobody knows what the bytes should mean. */
  note(text, details = {}) { const note = { t: this.now(), text, ...details }; this.notes.push(note); return note; }
  stop() { this.stopListening(); return this.capture(); }
  capture(more = {}) {
    return {
      format: FORMAT, version: FORMAT_VERSION, ...more,
      devices: [...this.seen.values()].map((d) => ({ id: d.id, name: anonymous(d.name), kinds: [...d.kinds], ...(d.bike ? { bike: d.bike.key } : {}), ...(d.services ? { services: d.services } : {}) })),
      notes: this.notes, events: this.events, // [seconds, device, channel, bytes, 'sent' if it went to the device]
    };
  }
}

/** Text of a capture: one event per line, easy to read and to compare. */
export function writeCapture({ events, notes, ...head }) {
  const lines = (list) => (list.length ? `[\n${list.map((v) => `    ${JSON.stringify(v)}`).join(',\n')}\n  ]` : '[]');
  return `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "notes": ${lines(notes)},\n  "events": ${lines(events)}\n}\n`;
}

/** Checks a file made by someone else before using it. */
export function readCapture(text) {
  let capture;
  try { capture = JSON.parse(text); } catch { throw new Error('This file is not a capture.'); }
  if (capture?.format !== FORMAT) throw new Error('This file is not a PedalConnect capture.');
  if (capture.version !== FORMAT_VERSION) throw new Error(`This capture uses version ${capture.version} of the format; this page reads version ${FORMAT_VERSION}.`);
  const { devices, notes, events } = capture;
  const good = Array.isArray(devices) && devices.every((d) => typeof d?.id === 'string' && typeof d.name === 'string' && Array.isArray(d.kinds))
    && Array.isArray(notes) && notes.every((n) => Number.isFinite(n?.t) && typeof n.text === 'string')
    && Array.isArray(events) && events.every((e) => Array.isArray(e) && Number.isFinite(e[0]) && typeof e[1] === 'string' && typeof e[2] === 'string' && /^([0-9a-f]{2})*$/.test(e[3]));
  if (!good) throw new Error('This capture is damaged.');
  return capture;
}

/** Runs a capture through the live decoder.
 *  -> { devices: { id: { name, kinds, samples: [{ t, watts, cadence, speed }], heart: [{ t, heartRate }], buttons: [{ t, id, down }] } }, slopes: [{ t, slope }] } */
export function decodeCapture({ devices, events }) {
  const out = { devices: {}, slopes: [] }, readers = {};
  const trainers = new Set(events.filter((e) => e[2] === BIKE).map((e) => e[1]));
  const powered = new Set(events.filter((e) => e[2] === POWER || e[2] === BIKE).map((e) => e[1]));
  for (const { id, name, kinds, bike } of devices) { out.devices[id] = { name, kinds, samples: [], heart: [], buttons: [] }; readers[id] = new Reader(bikeOf(bike) ?? findBike(name)); }
  for (const [t, id, channel, hex, sent] of events) {
    const reader = readers[id], device = out.devices[id];
    if (!reader) continue;
    const view = viewOf(hex);
    if (sent) { if (channel === CONTROL && view.byteLength >= 5 && view.getUint8(0) === 0x11) out.slopes.push({ t, device: id, slope: view.getInt16(3, true) / 100 }); continue; }
    if (channel === POWER && trainers.has(id)) continue; // a trainer repeats its watts there
    if (channel === CSC && powered.has(id)) continue;
    const before = new Set(reader.down), kind = reader.read(channel, view, t * 1000);
    if (kind === 'trainer' || kind === 'power' || kind === 'cadence') device.samples.push({ t, watts: reader.watts, cadence: reader.cadence, speed: reader.speed });
    if (kind === 'heart') device.heart.push({ t, heartRate: reader.heartRate });
    for (const b of before) if (!reader.down.has(b)) device.buttons.push({ t, id: b, down: false });
    for (const b of reader.down) if (!before.has(b)) device.buttons.push({ t, id: b, down: true });
  }
  return out;
}
