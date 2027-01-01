// What the Bluetooth messages say. Every function takes a DataView. The recorded frames behind them are in devices/.

const SUFFIX = '-0000-1000-8000-00805f9b34fb';
/** Any Bluetooth identifier, in one form: 0x2ad2 and '00002ad2-0000-1000-…' both give '2ad2'. */
export const short = (id) => {
  const text = typeof id === 'number' ? id.toString(16).padStart(4, '0') : id.toLowerCase();
  return text.startsWith('0000') && text.endsWith(SUFFIX) ? text.slice(4, 8) : text;
};
const wahoo = (n) => `a026${n}-0a7d-4ab3-97fa-f1500f9feb8b`;
const zwift = (n) => `0000000${n}-19ca-4651-86e5-fa29dcdd09d1`;

export const SERVICE = {
  trainer: 0x1826, power: 0x1818, csc: 0x1816, heart: 0x180d, wahoo: wahoo('ee0d'), zwift: 0xfc82, zwiftOld: zwift(1),
  stages: '0c46be5f-9c22-48ff-ae0e-c6eae1a2f4e5', elite: '347b0001-7635-408b-8918-8ff3949ce592', tacx: 'fe031000-17d0-470a-8798-4ad3e1c1f35b', open: 'd273f680-d548-419d-b9d1-fa0472345229',
  serial: '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
};
export const CHANNEL = {
  bikeData: 0x2ad2, control: 0x2ad9, power: 0x2a63, csc: 0x2a5b, heart: 0x2a37,
  wahooButtons: wahoo('e03c'), wahooGears: wahoo('e03a'),
  zwiftButtons: zwift(2), zwiftSend: zwift(3), zwiftAnswers: zwift(4),
  stagesButtons: '0c46be60-9c22-48ff-ae0e-c6eae1a2f4e5', eliteButtons: '347b0043-7635-408b-8918-8ff3949ce592', eliteAngle: '347b0030-7635-408b-8918-8ff3949ce592', eliteSend: '347b0031-7635-408b-8918-8ff3949ce592', eliteAnswers: '347b0032-7635-408b-8918-8ff3949ce592', tacxButtons: 'fe031004-17d0-470a-8798-4ad3e1c1f35b', tacxGears: 'fe031003-17d0-470a-8798-4ad3e1c1f35b', openButtons: 'd273f681-d548-419d-b9d1-fa0472345229',
  serial: '6e400003-b5a3-f393-e0a9-e50e24dcca9e',
};

/** Trainer, 2ad2 -> { speed (m/s), cadence (rpm), watts }, each missing if not sent. Two bytes of flags say which fields follow. */
export function readBike(view) {
  const flags = view.getUint16(0, true), out = {};
  let i = 2;
  if (!(flags & 1)) { out.speed = view.getUint16(i, true) / 360; i += 2; } // sent in 1/100 km/h
  if (flags & 2) i += 2; // average speed
  if (flags & 4) { out.cadence = view.getUint16(i, true) / 2; i += 2; }
  if (flags & 8) i += 2; // average cadence
  if (flags & 16) i += 3; // distance
  if (flags & 32) i += 2; // resistance level
  if (flags & 64) out.watts = view.getInt16(i, true);
  return out;
}

/** Power meter, 2a63 -> { watts, crank: { turns, time in 1/1024 s } }, the crank only if it is sent. */
export function readPower(view) {
  const flags = view.getUint16(0, true), out = { watts: view.getInt16(2, true) };
  let i = 4;
  if (flags & 1) i += 1; // left/right balance
  if (flags & 4) i += 2; // torque
  if (flags & 16) i += 6; // wheel turns
  if (flags & 32) out.crank = { turns: view.getUint16(i, true), time: view.getUint16(i + 2, true) };
  return out;
}

/** Cycling Speed and Cadence, 2a5b. Wheel turns alone say nothing about the pedals. */
export function readCsc(view) {
  const flags = view.getUint8(0), i = flags & 1 ? 7 : 1;
  return flags & 2 ? { turns: view.getUint16(i, true), time: view.getUint16(i + 2, true) } : null;
}

/** Cadence between two crank readings. Both 16-bit counters start again after 65535. */
export function cadenceBetween(a, b) {
  const turns = (b.turns - a.turns) & 0xffff, time = (b.time - a.time) & 0xffff;
  return turns && time ? (turns * 1024 * 60) / time : 0;
}

/** Heart rate strap, 2a37 -> beats per minute, or null if it lost the skin. */
export function readHeart(view) {
  const flags = view.getUint8(0), bpm = flags & 1 ? view.getUint16(1, true) : view.getUint8(1);
  return !bpm || ((flags >> 1) & 3) === 2 ? null : bpm;
}

/** Kickr Bike, a026e03a -> { front, fronts, rear, rears }, counted from 1 and from the easiest; undefined for another message. */
export function readGear(view) {
  if (view.byteLength < 6 || !(view.getUint8(0) & 1)) return undefined;
  const [front, rear, fronts, rears] = [2, 3, 4, 5].map((i) => view.getUint8(i));
  return front < fronts && rear < rears ? { front: front + 1, fronts, rear: rear + 1, rears } : undefined;
}

/** Tacx Neo Bike, fe031003 -> { frontTeeth, rearTeeth }, only those it says. The first byte says which follow, then one byte each: a number of teeth. */
export function readTacxGear(view) {
  const flags = view.getUint8(0), out = {};
  let i = 1;
  if (flags & 1) out.frontTeeth = view.getUint8(i++);
  if (flags & 2) out.rearTeeth = view.getUint8(i++);
  return out;
}

/** Kickr Bike, a026e03c -> [[bit, pressed]]. Two bytes say which buttons follow, then one byte each: its top bit is set while pressed. */
export function readKickrButtons(view) {
  const mask = view.getUint16(0, true), out = [];
  for (let bit = 0, i = 2; bit < 16 && i < view.byteLength; bit++) if (mask & (1 << bit)) out.push([bit, !!(view.getUint8(i++) & 0x80)]);
  return out;
}

const bitsOf = (mask) => [...Array(32).keys()].filter((bit) => (mask >>> bit) & 1);

/** Stages SB20, 0c46be60 -> [bit] of every button held. Two bytes of flags say which masks follow, two bytes each: 1 held, 2 held for long, 4 and 8 released. */
export const readStagesButtons = (view) => (view.getUint16(0, true) & 1 ? bitsOf(view.getUint16(2, true)) : []);

/** Elite Square, 347b0043 -> [bit] of every button held. The three bytes before the mask are not understood. */
export const readSquareButtons = (view) => bitsOf(view.getUint32(3));

/** Elite Sterzo Smart and Rizer, 347b0030 -> degrees, to the right if positive, or null if it makes no sense. */
export function readAngle(view) { const angle = view.getFloat32(0, true); return Math.abs(angle) <= 180 ? angle : null; }

/** Tacx Neo Bike, fe031004 -> [[button, pressed]]. The first byte says which buttons follow, then one byte each: its top bit is set while pressed, the others count the presses. */
export function readTacxButtons(view) {
  let i = 1;
  return ['left', 'right'].filter((_, bit) => view.getUint8(0) & (1 << bit)).map((name) => [name, !!(view.getUint8(i++) & 0x80)]);
}

/** Cycplus T7 shifter, 6e400003 -> { side, bits: [bit] of every button held }, or null for another message. The last byte is the sum of the others. */
export function readCycplusButtons(view) {
  const [start, more, mask, sum] = [0, 1, 2, 3].map((i) => view.getUint8(i));
  return start === 0xaa && ((start + more + mask) & 255) === sum ? { side: mask & 0x80 ? 'R' : 'L', bits: bitsOf(mask & 0x7f) } : null;
}

/** OpenBikeControl, d273f681 -> [[button, value]], only those that changed, or null for another message. 0: released, 1: pressed, more: how far. */
export function readOpenButtons(view) {
  if (view.getUint8(0) !== 1) return null;
  const out = [];
  for (let i = 1; i + 1 < view.byteLength; i += 2) out.push([view.getUint8(i), view.getUint8(i + 1)]);
  return out;
}

// Protobuf, as far as needed here: [field number, a number or a run of bytes]
function* fields(bytes) {
  let i = 0;
  const number = () => {
    let value = 0, scale = 1, byte;
    do { byte = bytes[i++]; value += (byte & 127) * scale; scale *= 128; } while (byte & 128 && i < bytes.length);
    return value;
  };
  while (i < bytes.length) {
    const key = number(), kind = key & 7;
    if (kind === 0) yield [key >> 3, number()];
    else if (kind === 2) { const size = number(); yield [key >> 3, bytes.subarray(i, (i += size))]; } else return;
  }
}
const signed = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
const SIDES = { L: ['up', 'left', 'right', 'down'], R: ['Y', 'Z', 'A', 'B'] };
export const ZWIFT_BITS = { 'L.left': 0, 'L.up': 1, 'L.right': 2, 'L.down': 3, 'R.A': 4, 'R.B': 5, 'R.Y': 6, 'R.Z': 7, 'L.side': 8, 'L.side2': 9, 'L.side3': 10, 'L.power': 11, 'R.side': 12, 'R.side2': 13, 'R.side3': 14, 'R.power': 15 };

/** Zwift controllers -> { down: Set of buttons, L, R: paddles from -100 to 100 }, or null for another message. A 0 means pressed.
 *  Older controllers speak for one side at a time (07); newer ones for both (23). */
export function readPad(view) {
  const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength), body = bytes.subarray(1);
  const out = { down: new Set(), L: 0, R: 0 };
  if (bytes[0] === 0x07) {
    const f = new Map(fields(body)), side = f.get(1) === 0 ? 'R' : 'L';
    SIDES[side].forEach((name, i) => { if (f.get(i + 2) === 0) out.down.add(`${side}.${name}`); });
    if (f.get(6) === 0) out.down.add(`${side}.side`);
    out[side] = signed(f.get(8) ?? 0);
    return out;
  }
  if (bytes[0] === 0x37) { // first Zwift Click: + then −
    const f = new Map(fields(body));
    if (f.get(1) === 0) out.down.add('R.side');
    if (f.get(2) === 0) out.down.add('L.side');
    return out;
  }
  if (bytes[0] !== 0x23) return null;
  const paddle = (group) => { const f = new Map(fields(group)), side = 'LR'[f.get(1) ?? 0]; if (side) out[side] = signed(f.get(2) ?? 0); };
  for (const [number, value] of fields(body)) {
    if (number === 1) for (const [name, bit] of Object.entries(ZWIFT_BITS)) if (!(Math.floor(value / 2 ** bit) % 2)) out.down.add(name);
    if (number === 2) for (const [, group] of fields(value)) paddle(group); // first firmware of the Zwift Ride
    if (number === 3) paddle(value);
  }
  return out;
}

/** Zwift controllers -> true for a message about their lock: ff 03 asks Zwift to unlock them, ff 05 00 ea 05 or fa 05 says they stop. The first may also come from one that is unlocked. */
export function readLock(view) {
  const [a, b, c, d, e] = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
  return a === 0xff && (b === 3 || (b === 5 && c === 0 && (d === 0xea || d === 0xfa) && e === 5));
}

/** Command that makes a trainer feel a road: slope in percent, rolling resistance, air drag in kg/m. No wind. */
export function slopeCommand(percent, { rolling = 0.005, air = 0.24 } = {}) {
  const view = new DataView(new ArrayBuffer(7));
  view.setUint8(0, 0x11);
  view.setInt16(3, Math.round(percent * 100), true);
  view.setUint8(5, Math.round(rolling * 10000));
  view.setUint8(6, Math.round(air * 100));
  return new Uint8Array(view.buffer);
}
