// The rider's Bluetooth devices: choosing them, listening to them, and getting them back after a dropout.
import { SERVICE, CHANNEL, short, readLock } from './signals.js';
import { Reader } from './reader.js';
import { Trainer } from './trainer.js';
import { BIKES, bikeOf, findBike, layoutOf } from './bikes.js';

const NAMES = [...new Set(['KICKR', 'Zwift Play', 'STERZO', 'Sterzo', 'RIZER', 'Rizer', ...BIKES.flatMap((bike) => bike.names)])]; // devices that may not announce a standard service
const FILTERS = [...[SERVICE.trainer, SERVICE.power, SERVICE.csc, SERVICE.heart, SERVICE.open].map((id) => ({ services: [id] })), ...NAMES.map((namePrefix) => ({ namePrefix }))];
// Only listened to when exploring a device: battery, Tacx. Asked for every time, since a page cannot ask later without choosing the device again
const OTHERS = [0x180f, '6e40fec1-b5a3-f393-e0a9-e50e24dcca9e'];
// Services that only serve for buttons, looked for on every device
const BUTTONS = { wahoo: CHANNEL.wahooButtons, stages: CHANNEL.stagesButtons, elite: CHANNEL.eliteButtons, tacx: CHANNEL.tacxButtons, open: CHANNEL.openButtons };
// Zwift's lock is left alone: only its app opens it
const LOCK = 'If its buttons stop answering, Zwift has locked it: remove it here, connect it in the Zwift app, close Zwift, then add it again';
const ZWIFT = new Set([short(CHANNEL.zwiftButtons), short(CHANNEL.zwiftAnswers)]);
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class Device {
  constructor(bluetooth, id) {
    this.bluetooth = bluetooth; // the browser's BluetoothDevice
    this.id = id;
    this.name = bluetooth.name || 'Unnamed device';
    this.kinds = new Set(); // 'trainer', 'power', 'csc', 'heart', 'buttons', 'gear', 'steering'
    this.connected = false;
    this.notes = []; // what did not work
    this.services = null; // when exploring: { service: { channel: [properties] } }
    this.bike = findBike(this.name); // one of BIKES, or null
    this.chosen = false; // the rider said which bike it is
    this.speaks = []; // the layouts of the services with buttons that it has
    this.reader = new Reader(this.bike);
    this.trainer = null;
  }
  /** Whose buttons it has: keys of LAYOUTS. A bike that speaks two languages keeps the one its first press came in. */
  get layouts() { return this.reader.layout ? [this.reader.layout] : this.speaks.slice(0, 1); }
  get controllable() { return this.connected && !!this.trainer && !this.trainer.closed; }
  get hasGears() { return !!this.reader.gear || !!this.bike?.gears; } // the gear arrives a moment after the connection
}

export class Devices {
  /** on: { changed(), lost(device), button(id, down, device), drop(id), heard(device, kind), frame({ device, channel, bytes, out }), ready(device, trainer) } */
  constructor(on) { this.on = on; this.list = []; this.adding = false; this.message = ''; this.count = 0; }

  /** Must be called from a click. The browser shows its list and the rider picks one device. Resolves to it, or to null: `message` then says why. */
  async add(bluetooth, { explore = false, services = [] } = {}) {
    if (this.adding) return null;
    if (!bluetooth) { this.message = 'This browser cannot use Bluetooth. Use Chrome or Edge, on https or localhost.'; this.on.changed(); return null; }
    this.adding = true; this.message = ''; this.on.changed();
    let device = null;
    try {
      const optionalServices = [...Object.values(SERVICE), ...OTHERS, ...services];
      const chosen = await bluetooth.requestDevice(explore ? { acceptAllDevices: true, optionalServices } : { filters: FILTERS, optionalServices });
      if (this.list.some((d) => d.bluetooth === chosen)) throw Object.assign(new Error(`${chosen.name || 'This device'} is already connected.`), { friendly: true });
      device = new Device(chosen, `d${++this.count}`);
      device.explore = explore;
      await this.open(device);
      this.list.push(device);
      chosen.addEventListener('gattserverdisconnected', device.gone = () => this.lost(device));
      if (!chosen.gatt.connected) this.lost(device);
    } catch (error) {
      if (device) { this.quiet(device); device.bluetooth.gatt.disconnect(); device = null; }
      if (error.name !== 'NotFoundError') this.message = error.friendly ? error.message : `Could not connect: ${error.message} Is another app using it?`;
    }
    this.adding = false; this.on.changed();
    return device;
  }

  /** The rider says which bike it is, when its name did not tell: a key of BIKES, or null. Connects again, to listen to what that bike has. */
  async choose(device, key) {
    this.quiet(device);
    device.bike = device.reader.bike = bikeOf(key); device.chosen = true;
    device.connected = false; this.on.changed();
    try { await this.open(device); } catch (error) { device.connected = true; await this.lost(device); return; }
    this.on.changed();
  }

  async remove(device) {
    this.list = this.list.filter((d) => d !== device);
    device.bluetooth.removeEventListener('gattserverdisconnected', device.gone);
    if (device.connected) await device.trainer?.release();
    device.connected = false; this.quiet(device);
    device.bluetooth.gatt.disconnect();
    this.on.changed();
  }

  /** Forgets what a device last said, and lets go of its buttons. */
  quiet(device) {
    for (const id of device.reader.down) this.on.drop(id);
    device.reader.reset();
    device.trainer?.close(); device.trainer = null;
  }

  /** Out of range, asleep or flat: tries again until it comes back or is removed. */
  async lost(device) {
    if (!device.connected) return;
    device.connected = false; this.quiet(device);
    this.on.lost(device); this.on.changed();
    for (let ms = 3000; ; ms = Math.min(15000, ms * 1.5)) {
      await pause(ms);
      if (!this.list.includes(device)) return;
      try { await this.open(device); break; } catch { this.quiet(device); device.bluetooth.gatt.disconnect(); }
    }
    if (this.list.includes(device)) this.on.changed();
    else { device.connected = false; this.quiet(device); device.bluetooth.gatt.disconnect(); } // removed meanwhile
  }

  /** Connects, then listens to everything of use that the device has. */
  async open(device) {
    const { gatt } = device.bluetooth, server = await gatt.connect();
    device.kinds.clear(); device.notes = []; device.speaks = [];
    const listen = async (service, uuid) => {
      const channel = await service.getCharacteristic(uuid), name = short(uuid);
      if (device.listening?.get(name) !== channel) { // after a dropout, some browsers give the same object back
        (device.listening ??= new Map()).set(name, channel);
        channel.addEventListener('characteristicvaluechanged', ({ target }) => this.hear(device, name, target.value));
      }
      await channel.startNotifications();
      return channel;
    };
    const part = async (kind, uuid, start) => {
      let service;
      try { service = await server.getPrimaryService(uuid); } catch (error) { if (!gatt.connected) throw error; return false; } // it has no such service
      try { await start(service); device.kinds.add(kind); return true; } catch (error) {
        if (!gatt.connected) throw error;
        if (error.name !== 'NotFoundError' || kind === 'trainer') device.notes.push(`No ${kind}: ${error.message}`); // several makers use the same service without the buttons
        return false;
      }
    };
    const buttons = async (name, uuid, start) => { const found = await part('buttons', uuid, start); if (found) { recognise(name); device.speaks.push(layoutOf(name, device.bike)); } return found; };
    const recognise = (service) => { const bike = !device.chosen && BIKES.find((b) => b.service === service); if (bike && (bike.frame || device.kinds.has('trainer'))) device.bike = device.reader.bike = bike; }; // surer than the name

    if (await part('trainer', SERVICE.trainer, (s) => listen(s, CHANNEL.bikeData))) {
      try {
        const service = await server.getPrimaryService(SERVICE.trainer);
        const trainer = new Trainer(await listen(service, CHANNEL.control), (bytes) => this.on.frame({ device, channel: short(CHANNEL.control), bytes, out: true }));
        await trainer.start();
        device.trainer = trainer;
      } catch (error) { if (!gatt.connected) throw error; device.notes.push(`No resistance: ${error.message}`); }
      await part('gear', SERVICE.wahoo, (s) => listen(s, CHANNEL.wahooGears));
      await part('gear', SERVICE.tacx, (s) => listen(s, CHANNEL.tacxGears));
    } else if (!await part('power', SERVICE.power, (s) => listen(s, CHANNEL.power))) {
      // Use one stream per device so duplicate crank counters never mix.
      await part('csc', SERVICE.csc, (s) => listen(s, CHANNEL.csc));
    }
    await part('heart', SERVICE.heart, (s) => listen(s, CHANNEL.heart));
    for (const [name, channel] of Object.entries(BUTTONS)) await buttons(name, SERVICE[name], (s) => listen(s, channel));
    if (!device.bike) await part('steering', SERVICE.elite, (s) => this.unlock(device, s, listen));
    // Other devices have these two services for something else: a trainer with virtual gears has the first, and greeting it could change how it works
    if (!device.kinds.size || device.bike?.speaks.zwift) for (const id of [SERVICE.zwift, SERVICE.zwiftOld]) if (await buttons('zwift', id, (s) => this.greet(s, listen))) break;
    if (device.bike?.speaks.serial) await buttons('serial', SERVICE.serial, (s) => listen(s, CHANNEL.serial));
    if (device.explore) await this.listenToAll(device, server);
    if (!device.kinds.size && !device.explore) throw Object.assign(new Error(device.bike?.speaks.zwift ? `${device.name} does not show its buttons. Zwift may have locked it: connect it in the Zwift app, close Zwift, then try again.` : `${device.name} sends nothing that PedalConnect understands yet.`), { friendly: true });
    if (!gatt.connected) throw new Error('The device went away.');
    device.connected = true;
    if (device.trainer) this.on.ready(device, device.trainer);
  }

  /** Zwift controllers only speak once greeted. */
  async greet(service, listen) {
    for (const id of [CHANNEL.zwiftButtons, CHANNEL.zwiftAnswers]) await listen(service, id);
    await (await service.getCharacteristic(CHANNEL.zwiftSend)).writeValueWithoutResponse(new TextEncoder().encode('RideOn'));
  }

  /** Elite plates under the front wheel. The Rizer says its angle at once; the Sterzo Smart asks a question first. */
  async unlock(device, service, listen) {
    await listen(service, CHANNEL.eliteAngle);
    if (/^rizer/i.test(device.name)) return;
    const send = await service.getCharacteristic(CHANNEL.eliteSend), answers = await listen(service, CHANNEL.eliteAnswers);
    const write = async (...list) => { const bytes = Uint8Array.from(list); this.on.frame({ device, channel: short(CHANNEL.eliteSend), bytes, out: true }); await send.writeValueWithResponse(bytes); };
    let hear, timer;
    const asked = new Promise((resolve, reject) => {
      hear = ({ target: { value } }) => { if (value.byteLength >= 4 && value.getUint16(0) === 0x0310) resolve(value.getUint16(2)); };
      answers.addEventListener('characteristicvaluechanged', hear);
      timer = setTimeout(() => reject(new Error('it did not answer.')), 5000);
    });
    try {
      const [question, { answerTo }] = await Promise.all([asked, import('./sterzo-codes.js'), write(3, 0x10)]);
      await write(3, 0x11, ...answerTo(question));
    } finally { clearTimeout(timer); answers.removeEventListener('characteristicvaluechanged', hear); }
    await pause(1000); // as the projects that made it work
    await write(2, 2);
  }

  /** From now on, also listens to the channels of a connected device that the library does not read. */
  async explore(device) {
    if (device.explore) return;
    if (!device.connected) throw new Error(`${device.name} is not connected.`);
    await this.listenToAll(device, await device.bluetooth.gatt.connect()); // already connected: gives its server
    device.explore = true; // and again after a dropout
  }

  /** Listens to every other channel too, only to record it. Writes nothing. */
  async listenToAll(device, server) {
    device.services = {};
    for (const service of await server.getPrimaryServices()) {
      const channels = device.services[short(service.uuid)] = {};
      for (const channel of await service.getCharacteristics()) {
        const can = channel.properties, name = short(channel.uuid);
        channels[name] = ['read', 'write', 'writeWithoutResponse', 'notify', 'indicate'].filter((p) => can[p]);
        if (device.listening?.has(name) || !(can.notify || can.indicate)) continue;
        if ((device.explored ??= new Map()).get(name) !== channel) { // as in open(): the same object can come back after a dropout
          device.explored.set(name, channel);
          channel.addEventListener('characteristicvaluechanged', ({ target: { value } }) => this.on.frame({ device, channel: name, bytes: bytesOf(value) }));
        }
        try { await channel.startNotifications(); } catch (error) { device.notes.push(`${name}: ${error.message}`); }
      }
    }
  }

  hear(device, channel, view) {
    this.on.frame({ device, channel, bytes: bytesOf(view) });
    if (ZWIFT.has(channel) && !device.notes.includes(LOCK) && readLock(view)) { device.notes.push(LOCK); this.on.changed(); }
    const { reader } = device, before = new Set(reader.down), shown = device.layouts[0], kind = reader.read(channel, view, performance.now());
    if (!kind) return;
    for (const id of before) if (!reader.down.has(id)) this.on.button(id, false, device);
    for (const id of reader.down) if (!before.has(id)) this.on.button(id, true, device);
    this.on.heard(device, kind);
    if (device.layouts[0] !== shown) this.on.changed();
  }
}
const bytesOf = (view) => new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
