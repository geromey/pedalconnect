// Bluetooth devices that do not exist, for tests and for working without a bike. They answer commands, and speak the same bytes as real ones.
import { SERVICE, CHANNEL, ZWIFT_BITS, short } from './signals.js';
import { roadForce } from './motion.js';

const TICK = 250; // ms, as the real Kickr Bike and Assioma pedals
const low = (n) => n & 255, high = (n) => (n >> 8) & 255;
const failure = (name, message) => Object.assign(new Error(message), { name });

class SimChannel extends EventTarget {
  constructor(device, uuid, written) { super(); Object.assign(this, { device, uuid: short(uuid), written, listening: false }); this.properties = { notify: true, write: !!written }; }
  async startNotifications() { this.check(); this.listening = true; this.started?.(); return this; }
  check() { if (!this.device.gatt.connected) throw failure('NetworkError', 'GATT Server is disconnected.'); }
  async writeValueWithResponse(data) { this.check(); this.written(new Uint8Array(data.buffer ? data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) : data)); }
  writeValueWithoutResponse(data) { return this.writeValueWithResponse(data); }
  /** Sends bytes to the page */
  say(bytes) {
    if (!this.listening || !this.device.gatt.connected) return;
    this.value = new DataView(Uint8Array.from(bytes).buffer);
    this.dispatchEvent(new Event('characteristicvaluechanged'));
  }
}

/** One device. parts: { service: { channel: what to do with bytes written to it, or null } } */
export class SimDevice extends EventTarget {
  constructor(name, parts, tick = () => {}) {
    super();
    this.id = this.name = name; this.tick = tick; this.asleep = false; this.channels = {};
    this.parts = Object.entries(parts).map(([uuid, channels]) => ({ uuid, channels: Object.entries(channels).map(([id, written]) => (this.channels[id] = new SimChannel(this, id, written))) }));
    const services = () => this.parts.map(({ uuid, channels }) => ({
      uuid,
      getCharacteristic: async (id) => channels.find((c) => c.uuid === short(id)) ?? Promise.reject(failure('NotFoundError', `No characteristic ${short(id)}`)),
      getCharacteristics: async () => channels,
    }));
    this.gatt = {
      connected: false,
      connect: async () => {
        if (this.asleep) throw failure('NetworkError', 'Connection failed');
        this.gatt.connected = true;
        this.timer ??= setInterval(() => this.tick(TICK / 1000), TICK);
        return { getPrimaryService: async (id) => services().find((s) => s.uuid === short(id)) ?? Promise.reject(failure('NotFoundError', `No service ${short(id)}`)), getPrimaryServices: async () => services() };
      },
      disconnect: () => {
        if (!this.gatt.connected) return;
        this.gatt.connected = false; clearInterval(this.timer); this.timer = undefined;
        for (const channel of Object.values(this.channels)) channel.listening = false;
        this.dispatchEvent(new Event('gattserverdisconnected'));
      },
    };
  }
  offers(uuid) { return this.parts.some((p) => p.uuid === short(uuid)); }
  /** Out of range or flat, until wake() */
  drop() { this.asleep = true; this.gatt.disconnect(); }
  wake() { this.asleep = false; }
}

const ids = Object.fromEntries([...Object.entries(CHANNEL)].map(([name, uuid]) => [name, short(uuid)]));
const service = Object.fromEntries(Object.entries(SERVICE).map(([name, uuid]) => [name, short(uuid)]));

/** { bluetooth, rider, devices, press(button, on), paddle(side, value) }. choose(devices) picks one, as the browser's list would: null closes it.
 *  rider.holds: 'watts' (they stay, the speed follows) or 'cadence' (it stays, the watts follow the road: what a rider does in one gear). */
export function createSimulator({ choose = (devices) => devices[0] } = {}) {
  const rider = { holds: 'watts', watts: 0, cadence: 0, heartRate: 120, mass: 85, development: 5.9 }; // development: meters per pedal turn
  const road = { slope: 0, felt: 0, speed: 0 }, commands = [], pads = { play: { down: new Set(), L: 0, R: 0 } };
  let refuses = null; // command the trainer refuses

  function ride(seconds) {
    road.felt += (road.slope - road.felt) * Math.min(1, seconds / 1.2); // a real one takes a moment
    if (rider.holds === 'cadence') {
      road.speed = (rider.cadence / 60) * rider.development;
      rider.watts = Math.max(0, roadForce(road.felt, road.speed, rider) * road.speed);
    } else road.speed = Math.max(0, road.speed + ((rider.watts / Math.max(1.5, road.speed) - roadForce(road.felt, road.speed, rider)) / rider.mass) * seconds);
  }

  const makeTrainer = (name, more = {}, start = () => {}) => {
    const device = new SimDevice(name, {
      [service.trainer]: {
        [ids.bikeData]: null,
        [ids.control]: (bytes) => {
          commands.push([...bytes]);
          const result = bytes[0] === refuses ? 2 : 1;
          if (bytes[0] === 0x11 && result === 1) road.slope = new DataView(bytes.buffer).getInt16(3, true) / 100;
          setTimeout(() => device.channels[ids.control].say([0x80, bytes[0], result]), 20);
        },
      }, ...more,
    }, (seconds) => {
      ride(seconds);
      const speed = Math.round(road.speed * 360), cadence = Math.round(rider.cadence * 2), watts = Math.round(rider.watts);
      device.channels[ids.bikeData].say([0x44, 0, low(speed), high(speed), low(cadence), high(cadence), low(watts), high(watts)]); // the flags of the real Kickr Bike
    });
    start(device);
    return device;
  };

  const trainer = makeTrainer('Simulated trainer');
  const bike = makeTrainer('KICKR BIKE SHIFT (simulated)', { [service.wahoo]: { [ids.wahooButtons]: null, [ids.wahooGears]: null } }, (d) => {
    d.channels[ids.wahooGears].started = () => setTimeout(() => d.channels[ids.wahooGears].say([7, 0, 1, 2, 2, 13]), 5); // a recorded gear
  });

  function crank() {
    let turns = 0, sent = { turns: 0, time: 0 }, clock = 0;
    return (seconds) => {
      const before = turns;
      turns += (rider.cadence / 60) * seconds; clock += seconds;
      if (Math.floor(turns) > Math.floor(before)) sent = { turns: Math.floor(turns) & 0xffff, time: Math.round((clock - ((turns % 1) * 60) / rider.cadence) * 1024) & 0xffff };
      return [low(sent.turns), high(sent.turns), low(sent.time), high(sent.time)];
    };
  }
  const pedalTurns = crank(), sensorTurns = crank();
  const pedals = new SimDevice('Simulated pedals', { [service.power]: { [ids.power]: null } }, (seconds) => {
    const watts = Math.round(rider.watts * 1.02); // before the losses of the chain
    pedals.channels[ids.power].say([0x23, 0, low(watts), high(watts), 0x64, ...pedalTurns(seconds)]);
  });
  const cadence = new SimDevice('Simulated cadence sensor', { [service.csc]: { [ids.csc]: null } }, (seconds) => cadence.channels[ids.csc].say([2, ...sensorTurns(seconds)]));
  const strap = new SimDevice('Simulated heart rate strap', { [service.heart]: { [ids.heart]: null } }, () => strap.channels[ids.heart].say([0x06, Math.round(rider.heartRate)]));

  let greeted = false;
  const ORDER = { L: ['up', 'left', 'right', 'down', 'side'], R: ['Y', 'Z', 'A', 'B', 'side'] };
  const controllers = new SimDevice('Zwift Play (simulated)', { [service.zwiftOld]: { [ids.zwiftButtons]: null, [ids.zwiftSend]: (bytes) => { greeted = new TextDecoder().decode(bytes) === 'RideOn'; }, [ids.zwiftAnswers]: null } });
  const zigzag = (n) => { let v = n < 0 ? -2 * n - 1 : 2 * n; const out = []; do { out.push((v & 127) | (v > 127 ? 128 : 0)); v >>= 7; } while (v); return out; };
  /** The recorded, older format speaks for one side at a time; the page adds nothing from the other side, so only one is used at once. */
  const sayPad = (side) => { if (greeted) controllers.channels[ids.zwiftButtons].say([7, 8, side === 'R' ? 0 : 1, ...ORDER[side].flatMap((name, i) => [16 + 8 * i, pads.play.down.has(`${side}.${name}`) ? 0 : 1]), 0x38, 1, 0x40, ...zigzag(pads.play[side]), 0x48, 0]); };

  // One of each other smart bike whose buttons can be read, named by its key in BIKES. "Cycplus T7" is two shifters.
  const zwiftParts = (bike) => ({ [service.zwift]: { [ids.zwiftButtons]: null, [ids.zwiftSend]: (bytes) => { bike().greeted = new TextDecoder().decode(bytes) === 'RideOn'; }, [ids.zwiftAnswers]: null } });
  const frame = new SimDevice('Zwift Ride (simulated)', zwiftParts(() => frame)), muov = makeTrainer('MUOV (simulated)', zwiftParts(() => muov));
  const pro = makeTrainer('KICKR BIKE PRO (simulated)', { [service.wahoo]: { [ids.wahooButtons]: null } }), sb20 = makeTrainer('Stages Bike (simulated)', { [service.stages]: { [ids.stagesButtons]: null } });
  const sb200 = makeTrainer('SB200 (simulated)', { [service.open]: { [ids.openButtons]: null } }), tacx = makeTrainer('Tacx Neo Bike (simulated)', { [service.tacx]: { [ids.tacxButtons]: null, [ids.tacxGears]: null } }, (d) => {
    d.channels[ids.tacxGears].started = () => setTimeout(() => d.channels[ids.tacxGears].say([3, 44, 16]), 5); // a recorded gear
  });
  const square = new SimDevice('SQUARE (simulated)', { [service.elite]: { [ids.eliteButtons]: null } });
  const [t7left, t7right] = ['L', 'R'].map((side) => new SimDevice(`T7H-${side} (simulated)`, { [service.serial]: { [ids.serial]: null } }));

  // Zwift Click: what is pressed on the right one also comes from the left one, as on a real pair
  const [clickLeft, clickRight] = ['L', 'R'].map(() => { const pod = new SimDevice('Zwift Click (simulated)', zwiftParts(() => pod)); return pod; });

  // The plates under the front wheel. The Sterzo stays silent until it gets the right answer to its question, always the same one here.
  let unlocked = false;
  const sterzo = new SimDevice('STERZO (simulated)', { [service.elite]: { [ids.eliteAngle]: null, [ids.eliteAnswers]: null, [ids.eliteSend]: (bytes) => {
    const [a, b, c, d] = bytes, say = (...answer) => setTimeout(() => sterzo.channels[ids.eliteAnswers].say(answer), 20);
    if (a === 3 && b === 0x10) { unlocked = false; say(3, 0x10, 0, 1); }
    if (a === 3 && b === 0x11) { unlocked = c === 0x96 && d === 0x9f; say(3, 0x11, 0xff, 0xff); }
  } } });
  const rizer = new SimDevice('RIZER (simulated)', { [service.elite]: { [ids.eliteAngle]: null } });

  const devices = { trainer, bike, pedals, cadence, strap, controllers, ride: frame, muov, 'kickr-pro': pro, sb20, sb200, tacx, square, 't7-left': t7left, 't7-right': t7right, 'click-left': clickLeft, 'click-right': clickRight, sterzo, rizer };
  const held = {}, mask = (names) => [...names].reduce((sum, bit) => sum + 2 ** bit, 0);
  const varint = (n) => { const out = []; do { out.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return out; };
  const sayRide = () => { for (const d of [frame, muov]) if (d.greeted) d.channels[ids.zwiftButtons].say([0x23, 8, ...varint(2 ** 32 - 1 - mask([...(held.ride ?? [])].map((name) => ZWIFT_BITS[name]))), ...['L', 'R'].flatMap((side, i) => { const value = zigzag(pads.play[side]); return [0x1a, 3 + value.length, 8, i, 0x10, ...value]; })]); };
  /** What each bike sends when a button changes: see devices/smart-bikes.md */
  const SAYS = {
    kickr: (bit, on) => bike.channels[ids.wahooButtons].say([low(1 << bit), high(1 << bit), on ? 0x81 : 1]),
    kickrpro: (bit, on) => pro.channels[ids.wahooButtons].say([low(1 << bit), high(1 << bit), on ? 0x81 : 1]),
    stages: (bit, on, all) => { const now = mask(all), gone = 1 << bit; sb20.channels[ids.stagesButtons].say([(now ? 1 : 0) | (on ? 0 : 8), 0, ...(now ? [low(now), high(now)] : []), ...(on ? [] : [low(gone), high(gone)])]); },
    square: (bit, on, all) => { const now = mask(all); square.channels[ids.eliteButtons].say([0, 0, 0, now / 2 ** 24, (now / 2 ** 16) & 255, (now / 256) & 255, now & 255, 0, 0, 0, 0]); },
    tacx: (name, on) => tacx.channels[ids.tacxButtons].say([name === 'left' ? 1 : 2, on ? 0x80 : 0]),
    open: (button, on) => sb200.channels[ids.openButtons].say([1, button, on ? 1 : 0]),
    t7: (name, on, all) => { const [side] = name, now = mask([...all].filter((n) => n[0] === side).map((n) => n.slice(2))) + (side === 'R' ? 128 : 0); (side === 'L' ? t7left : t7right).channels[ids.serial].say([0xaa, 0, now, (0xaa + now) & 255]); },
    ride: sayRide,
    click: (name, on, all) => { for (const pod of name[0] === 'L' ? [clickLeft] : [clickLeft, clickRight]) if (pod.greeted) pod.channels[ids.zwiftButtons].say([0x23, 8, ...varint(2 ** 32 - 1 - mask([...all].filter((n) => pod === clickLeft || n[0] === 'R').map((n) => ZWIFT_BITS[n])))]); },
  };
  const matches = (device, { filters, acceptAllDevices }) => acceptAllDevices || filters.some((f) => (f.services ?? []).every((s) => device.offers(s)) && (!f.namePrefix || device.name.startsWith(f.namePrefix)));
  return {
    rider, devices, commands,
    get slope() { return road.slope; }, // the last one received
    get speed() { return road.speed; },
    refuse(command) { refuses = command; },
    press(id, on) {
      const [kind, ...rest] = id.split('.'), name = rest.join('.');
      if (kind === 'paddle') { this.paddle(rest[0], on ? 100 * rest[1] : 0); return; }
      if (kind === 'play') { pads.play.down[on ? 'add' : 'delete'](name); sayPad(name[0]); return; }
      (held[kind] ??= new Set())[on ? 'add' : 'delete'](name); SAYS[kind](name, on, held[kind]);
    },
    paddle(side, value) { pads.play[side] = value; sayPad(side); sayRide(); }, // -100 to 100
    /** Turns the front wheel on its plate, in degrees, to the right if positive */
    turn(degrees) {
      const bytes = new Uint8Array(new Float32Array([degrees]).buffer); // little-endian on every machine that runs a browser
      if (unlocked) sterzo.channels[ids.eliteAngle].say(bytes);
      rizer.channels[ids.eliteAngle].say(bytes);
    },
    /** Stops the timers of every device */
    stop() { for (const device of Object.values(devices)) device.gatt.disconnect(); },
    bluetooth: {
      async requestDevice(request) {
        const picked = await choose(Object.values(devices).filter((d) => matches(d, request)));
        if (!picked) throw failure('NotFoundError', 'User cancelled the requestDevice() chooser.');
        return picked;
      },
    },
  };
}
