// The rider's Bluetooth devices: choosing them, listening to them, and getting them back after a dropout.
import { SERVICE, CHANNEL, short } from './signals.js';
import { Reader } from './reader.js';
import { Trainer } from './trainer.js';

const NAMES = ['KICKR', 'Zwift Play', 'Zwift Ride']; // devices that may not announce a standard service
const FILTERS = [...[SERVICE.trainer, SERVICE.power, SERVICE.heart].map((id) => ({ services: [id] })), ...NAMES.map((namePrefix) => ({ namePrefix }))];
// Only asked for when exploring an unknown device: battery, speed and cadence, Tacx, a serial link that several makers use
const OTHERS = [0x180f, 0x1816, '6e40fec1-b5a3-f393-e0a9-e50e24dcca9e', '6e400001-b5a3-f393-e0a9-e50e24dcca9e'];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class Device {
  constructor(bluetooth, id) {
    this.bluetooth = bluetooth; // the browser's BluetoothDevice
    this.id = id;
    this.name = bluetooth.name || 'Unnamed device';
    this.kinds = new Set(); // 'trainer', 'power', 'heart', 'buttons', 'gear'
    this.connected = false;
    this.notes = []; // what did not work
    this.services = null; // when exploring: { service: { channel: [properties] } }
    this.reader = new Reader();
    this.trainer = null;
  }
  get controllable() { return this.connected && !!this.trainer && !this.trainer.closed; }
  get hasGears() { return !!this.reader.gear || /^KICKR BIKE/.test(this.name); } // the gear arrives a moment after the connection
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
      const optionalServices = [...Object.values(SERVICE), ...(explore ? [...OTHERS, ...services] : [])];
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
    device.kinds.clear(); device.notes = [];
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
        device.notes.push(`No ${kind}: ${error.message}`);
        return false;
      }
    };

    if (await part('trainer', SERVICE.trainer, (s) => listen(s, CHANNEL.bikeData))) {
      try {
        const service = await server.getPrimaryService(SERVICE.trainer);
        const trainer = new Trainer(await listen(service, CHANNEL.control), (bytes) => this.on.frame({ device, channel: short(CHANNEL.control), bytes, out: true }));
        await trainer.start();
        device.trainer = trainer;
      } catch (error) { if (!gatt.connected) throw error; device.notes.push(`No resistance: ${error.message}`); }
      await part('buttons', SERVICE.wahoo, (s) => listen(s, CHANNEL.wahooButtons));
      await part('gear', SERVICE.wahoo, (s) => listen(s, CHANNEL.wahooGears));
    } else await part('power', SERVICE.power, (s) => listen(s, CHANNEL.power)); // a trainer repeats its watts as a power meter: once is enough
    await part('heart', SERVICE.heart, (s) => listen(s, CHANNEL.heart));
    if (!device.kinds.size) for (const id of [SERVICE.zwift, SERVICE.zwiftOld]) if (await part('buttons', id, (s) => this.greet(s, listen))) break;
    if (device.explore) await this.explore(device, server);
    if (!device.kinds.size && !device.explore) throw Object.assign(new Error(`${device.name} sends nothing that PedalConnect understands yet.`), { friendly: true });
    if (!gatt.connected) throw new Error('The device went away.');
    device.connected = true;
    if (device.trainer) this.on.ready(device, device.trainer);
  }

  /** Zwift controllers only speak once greeted. */
  async greet(service, listen) {
    for (const id of [CHANNEL.zwiftButtons, CHANNEL.zwiftAnswers]) await listen(service, id);
    await (await service.getCharacteristic(CHANNEL.zwiftSend)).writeValueWithoutResponse(new TextEncoder().encode('RideOn'));
  }

  /** Listens to every other channel too, only to record it. Writes nothing. */
  async explore(device, server) {
    device.services = {};
    for (const service of await server.getPrimaryServices()) {
      const channels = device.services[short(service.uuid)] = {};
      for (const channel of await service.getCharacteristics()) {
        const can = channel.properties, name = short(channel.uuid);
        channels[name] = ['read', 'write', 'writeWithoutResponse', 'notify', 'indicate'].filter((p) => can[p]);
        if (device.listening?.has(name) || !(can.notify || can.indicate)) continue;
        channel.addEventListener('characteristicvaluechanged', ({ target: { value } }) => this.on.frame({ device, channel: name, bytes: bytesOf(value) }));
        try { await channel.startNotifications(); } catch (error) { device.notes.push(`${name}: ${error.message}`); }
      }
    }
  }

  hear(device, channel, view) {
    this.on.frame({ device, channel, bytes: bytesOf(view) });
    const { reader } = device, before = new Set(reader.down), kind = reader.read(channel, view, performance.now());
    if (!kind) return;
    for (const id of before) if (!reader.down.has(id)) this.on.button(id, false, device);
    for (const id of reader.down) if (!before.has(id)) this.on.button(id, true, device);
    this.on.heard(device, kind);
  }
}
const bytesOf = (view) => new Uint8Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength));
