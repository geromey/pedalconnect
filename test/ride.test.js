import { pass, during } from './clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide } from '../src/index.js';
import { createSimulator } from '../src/simulator.js';
import { LAYOUTS, layoutsOf, everyButton } from '../src/buttons.js';

const memory = (start) => { const kept = new Map(start ? [['pedalconnect', JSON.stringify(start)]] : []); return { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) }; };
/** A ride with some simulated devices already connected */
async function setup(names, options = {}, settings) {
  let pick; const sim = createSimulator({ choose: () => pick }), log = [];
  const ride = createRide({ bluetooth: sim.bluetooth, storage: memory(settings), ...options });
  for (const type of ['action', 'hold', 'lost', 'gear']) ride.on(type, (...args) => log.push([type, ...args.map((a) => a?.name ?? a)]));
  const add = async (name) => { pick = sim.devices[name]; return during(ride.add()); };
  for (const name of names) assert(await add(name), ride.message);
  return { sim, ride, log, add };
}
const slopes = (sim) => sim.commands.filter((c) => c[0] === 0x11).map((c) => new DataView(Uint8Array.from(c).buffer).getInt16(3, true) / 100);

test('a trainer: watts, cadence, and silence', async () => {
  const { sim, ride } = await setup(['trainer']);
  sim.rider.watts = 200; sim.rider.cadence = 85; await pass(500);
  const now = ride.read();
  assert.deepEqual([now.pedals, now.watts, now.cadence, now.heartRate, now.steer, now.brake, now.gear], [true, 200, 85, null, 0, 0, null]);
  assert.deepEqual(sim.commands.slice(0, 3).map((c) => c[0]), [0, 7, 0x11], 'takes control, starts, sets a flat road');
  clearInterval(sim.devices.trainer.timer); await pass(5000);
  assert.deepEqual([ride.read().watts, ride.read().cadence], [0, null], 'an old reading no longer counts');
});

test('the slope moves gradually, stays bounded, and goes back to zero', async () => {
  const { sim, ride } = await setup(['trainer']);
  ride.setSlope(6); await pass(6000);
  const seen = slopes(sim), steps = seen.slice(1).map((s, i) => Math.abs(s - seen[i]));
  assert.equal(sim.slope, 6); assert(Math.max(...steps) <= 3.01, `${seen}`);
  ride.setSlope(500); await pass(30000); assert.equal(sim.slope, 20);
  ride.setSlope(-500); await pass(30000); assert.equal(sim.slope, -10);
  assert.throws(() => ride.setSlope(NaN)); assert.throws(() => ride.setSlope(undefined));
  ride.set({ slopeScale: 0.5 }); ride.setSlope(8); await pass(10000); assert.equal(sim.slope, 4);
  const count = sim.commands.length; await pass(10000); assert.equal(sim.commands.length, count, 'no commands without a change');
  await during(ride.close()); assert.equal(sim.slope, 0, 'flat road before leaving'); assert(!sim.devices.trainer.gatt.connected);
  await pass(5000); assert.equal(ride.devices.length, 0);
});

test('a trainer that refuses the slope is said to have no resistance', async () => {
  const { sim, ride, add } = await setup([]);
  sim.refuse(0x11); await add('trainer');
  assert(!ride.controllable); assert.match(ride.devices[0].notes.join(), /No resistance: command 17 refused/);
  sim.rider.watts = 150; await pass(500); assert.equal(ride.read().watts, 150, 'its watts still count');
});

test('the pedals come before the trainer, which takes over if they go silent', async () => {
  const { sim, ride } = await setup(['bike', 'pedals', 'strap']);
  sim.rider.watts = 200; sim.rider.cadence = 90; await pass(5000);
  assert.equal(ride.read().watts, 204); assert(Math.abs(ride.read().cadence - 90) < 1, `${ride.read().cadence}`); assert.equal(ride.read().heartRate, 120);
  sim.devices.pedals.drop(); await pass(500);
  assert.equal(ride.read().watts, 200); assert.equal(ride.read().cadence, 90);
});

test('after a dropout the device comes back, with its resistance', async () => {
  const { sim, ride, log } = await setup(['trainer']);
  ride.setSlope(3); await pass(5000);
  sim.devices.trainer.drop(); await pass(20000);
  assert.deepEqual(log, [['lost', 'Simulated trainer']]); assert(!ride.devices[0].connected); assert.equal(ride.read().watts, 0);
  const before = sim.commands.length;
  sim.devices.trainer.wake(); sim.rider.watts = 180; await pass(25000);
  assert(ride.devices[0].connected && ride.controllable); assert.equal(ride.read().watts, 180);
  assert.deepEqual(sim.commands.slice(before, before + 3).map((c) => c[0]), [0, 7, 0x11]); assert.equal(sim.slope, 3);
});

test('a device removed while lost does not come back', async () => {
  const { sim, ride } = await setup(['trainer']);
  sim.devices.trainer.drop(); await pass(1000); await during(ride.remove(ride.devices[0]));
  sim.devices.trainer.wake(); await pass(60000);
  assert.equal(ride.devices.length, 0); assert(!sim.devices.trainer.gatt.connected);
});

test('adding: list closed, same device twice, no Bluetooth', async () => {
  const { ride, add } = await setup(['trainer']);
  assert.equal(await add('trainer'), null); assert.match(ride.message, /already connected/); assert(ride.devices[0].connected);
  assert.equal(await add('nothing'), null); assert.equal(ride.message, '');
  const none = createRide({ bluetooth: undefined, storage: null });
  assert(!none.supported); assert.equal(await none.add(), null); assert.match(none.message, /Chrome or Edge/);
});

test('the game names its actions; every device gets them', async () => {
  const { sim, ride, log } = await setup(['bike', 'controllers'], { actions: { hop: 'Hop', bell: 'Bell', horn: { name: 'Horn', hold: true, buttons: ['play.L.side'] } } });
  const tap = async (id, ms = 100) => { sim.press(id, true); await pass(ms); sim.press(id, false); await pass(50); };
  await tap('play.R.A'); await tap('kickr.1'); await tap('kickr.2'); await tap('play.L.side');
  assert.deepEqual(log, [['action', 'hop'], ['action', 'hop'], ['action', 'bell'], ['hold', 'horn', true], ['hold', 'horn', false]]);
  sim.press('kickr.5', true); await pass(1000); assert.equal(ride.read().steer, -1); assert(ride.holding('left')); sim.press('kickr.5', false);
  sim.press('kickr.0', true); await pass(1000); assert.equal(ride.read().brake, 1); sim.press('kickr.0', false); assert.equal(ride.read().brake, 0);
  sim.paddle('R', 100); assert.equal(ride.read().steer, 1); sim.paddle('R', -100); assert.equal(ride.read().brake, 1);
  assert.throws(() => createRide({ actions: { brake: 'Mine' }, storage: null }));
});

test('long presses, and the player’s own choices', async () => {
  const actions = { a: 'A', b: 'B', c: 'C', d: 'D', e: 'E' }, { sim, ride, log } = await setup(['bike'], { actions });
  assert.deepEqual(ride.buttons.does('kickr.1'), ['a', 'none'], 'the main action is never delayed if another can be');
  assert.deepEqual(ride.buttons.does('kickr.7'), ['d', 'e'], 'the fifth action goes on the long press of the last one');
  sim.press('kickr.7', true); await pass(100); assert.deepEqual(log, []); sim.press('kickr.7', false);
  sim.press('kickr.7', true); await pass(700); sim.press('kickr.7', false);
  assert.deepEqual(log, [['action', 'd'], ['action', 'e']]);
  ride.bind('kickr.7', 'c'); log.length = 0; sim.press('kickr.7', true); assert.deepEqual(log, [['action', 'c']]); sim.press('kickr.7', false);
  assert.deepEqual(createRide({ actions, storage: ride.storage }).buttons.does('kickr.7'), ['c', 'none'], 'kept');
  ride.bind('kickr.7'); assert.deepEqual(ride.buttons.does('kickr.7'), ['d', 'e']);
  sim.press('kickr.7', true); log.length = 0; sim.devices.bike.drop(); assert.deepEqual(log.filter(([t]) => t === 'action'), [], 'a dropout does not act');
});

test('common actions have the places they have in WattHattan', () => {
  const look = (name) => ({ name, hold: true }), { buttons } = createRide({ storage: null, actions: { hop: 'Hop', view: 'View', bell: 'Bell', map: 'Map', lookUp: look('Up'), lookDown: look('Down') } });
  const EXPECTED = {
    kickr: { 0: ['brake', 'none'], 6: ['brake', 'none'], 1: ['hop', 'map'], 2: ['bell', 'view'], 5: ['left', 'none'], 8: ['lookUp', 'none'], 7: ['lookDown', 'none'], 11: ['right', 'none'] },
    click: { 'L.up': ['lookUp', 'none'], 'L.down': ['lookDown', 'none'], 'L.left': ['left', 'none'], 'L.right': ['right', 'none'], 'L.side': ['gearDown', 'none'], 'R.Y': ['view', 'none'], 'R.Z': ['bell', 'none'], 'R.A': ['hop', 'none'], 'R.B': ['map', 'none'], 'R.side': ['gearUp', 'none'] },
    play: { 'L.up': ['gearUp', 'lookUp'], 'L.down': ['gearDown', 'lookDown'], 'L.left': ['left', 'none'], 'L.right': ['right', 'none'], 'L.side': ['bell', 'none'], 'R.Y': ['view', 'none'], 'R.Z': ['bell', 'none'], 'R.A': ['hop', 'none'], 'R.B': ['map', 'none'], 'R.side': ['hop', 'none'] },
  };
  for (const [key, all] of Object.entries(EXPECTED)) for (const [button, does] of Object.entries(all)) assert.deepEqual(buttons.does(`${key}.${button}`), does, `${key}.${button}`);
});

test('every action gets a button where there are enough, and the others are named', async () => {
  const names = ['fire', 'jump', 'pause', 'map', 'x1', 'x2', 'x3', 'x4'], actions = Object.fromEntries(names.map((n) => [n, n]));
  const { buttons } = createRide({ actions, storage: null });
  for (const layout of LAYOUTS) {
    const missing = names.filter((n) => !buttons.placesOf(n, [layout]).length);
    assert.deepEqual(missing, { kickr: [], stages: names, tacx: names }[layout.key] ?? [], layout.key);
    for (const id of Object.keys(layout.places ?? {})) assert(layout.free.includes(layout.places[id]), `${layout.key} ${id}`);
  }
  const { ride } = await setup(['tacx'], { actions: { jump: 'Jump' } }); assert.deepEqual(ride.unplaced, ['jump']);
  ride.bind('tacx.left', 'jump'); assert.deepEqual(ride.unplaced, []);
  assert.deepEqual(createRide({ actions, storage: null }).unplaced, [], 'nothing connected');
});

test('buttons that belong to the bike are reserved', async () => {
  const { sim, ride, log } = await setup(['bike'], { actions: { jump: 'Jump' } });
  for (const bit of [3, 4, 9, 10]) { ride.bind(`kickr.${bit}`, 'jump'); sim.press(`kickr.${bit}`, true); sim.press(`kickr.${bit}`, false); }
  assert.deepEqual(log, []);
});

test('while a menu is open, buttons and paddles do not play', async () => {
  const { sim, ride, log } = await setup(['controllers', 'bike'], { actions: { jump: 'Jump', bell: 'Bell' } }); let open = true;
  const stop = ride.pauseWhile(() => open);
  sim.press('play.R.A', true); sim.paddle('R', 100); sim.press('kickr.0', true); await pass(1000);
  assert.deepEqual([ride.read().steer, ride.read().brake, log.length], [0, 0, 0]);
  open = false; assert.equal(ride.read().steer, 1); assert.equal(ride.read().brake, 0, 'a button held since the menu does nothing');
  sim.press('play.R.A', false); assert.deepEqual(log, []);
  sim.press('play.R.A', true); assert.deepEqual(log, [['action', 'jump']]); open = true; stop(); assert.equal(ride.paused, false);
});

test('virtual gears change the resistance, but not on a bike that has its own', async () => {
  const { sim, ride, add, log } = await setup(['trainer', 'controllers'], {}, { virtualGears: true });
  ride.setSlope(3, { speed: 6 }); await pass(5000); const middle = sim.slope;
  for (let i = 0; i < 5; i++) { sim.press('play.L.up', true); sim.press('play.L.up', false); }
  await pass(1000);
  assert.deepEqual([ride.gear.number, log.length], [17, 5]); assert(sim.slope > middle + 1, `${middle} ${sim.slope}`);
  assert.equal(sim.commands.at(-1)[6], 0, 'the trainer adds no air drag of its own');
  await during(ride.remove(ride.devices[0])); await add('bike');
  assert.deepEqual(ride.gear, { virtual: false, front: 2, fronts: 2, rear: 3, rears: 13 });
});

test('a device that sends nothing known is refused, unless exploring', async () => {
  const { sim, ride } = await setup([]);
  const { SimDevice } = await import('../src/simulator.js'), odd = new SimDevice('Odd', { '180f': { '2a19': null } }, () => odd.channels['2a19'].say([99]));
  const bluetooth = { requestDevice: async () => odd }, frames = [];
  assert.equal(await during(ride.add({ bluetooth })), null); assert.match(ride.message, /Odd sends nothing/);
  ride.on('frame', (f) => frames.push(f)); const device = await during(ride.add({ bluetooth, explore: true }));
  assert.deepEqual(device.services, { '180f': { '2a19': ['write', 'notify'].filter((p) => p !== 'write') } });
  assert.deepEqual([frames[0].channel, ...frames[0].bytes], ['2a19', 99]); sim.stop();
});

test('every smart bike that can be read: recognised, each button heard, steering both ways', async () => {
  const STEER = { bike: ['kickr.5', 'kickr.11'], 'kickr-pro': ['kickrpro.5', 'kickrpro.11'], sb20: ['stages.2', 'stages.5'], sb200: ['open.24', 'open.25'], tacx: ['tacx.left', 'tacx.right'], square: ['square.13', 'square.29'], ride: ['paddle.L.-1', 'paddle.R.1'], muov: ['ride.L.left', 'ride.L.right'] };
  for (const [name, [left, right]] of Object.entries(STEER)) {
    const { sim, ride } = await setup([name]), [device] = ride.devices, [layout] = layoutsOf(ride.devices), heard = new Set();
    assert.equal(device.bike.key, name === 'bike' ? 'kickr-shift' : name); assert.deepEqual(device.notes, []);
    ride.on('button', (id, down) => { if (down) heard.add(id); });
    const buttons = everyButton(layout).filter(({ id }) => !id.startsWith('paddle.'));
    for (const { id } of buttons) { sim.press(id, true); sim.press(id, false); }
    assert.deepEqual([...heard].sort(), buttons.map((b) => b.id).sort(), name);
    for (const [id, way] of [[left, -1], [right, 1]]) { sim.press(id, true); await pass(1000); assert.equal(ride.read().steer, way, `${name} ${id}`); sim.press(id, false); assert.equal(ride.read().steer, 0); }
    await during(ride.close());
  }
});

test('buttons are listed in the same order for both hands, and none is left out', () => {
  const names = (side) => everyButton(LAYOUTS.find((l) => l.key === 'kickr')).filter((b) => b.side === side).map((b) => b.name.replace(/left|right/i, '').toLowerCase());
  assert.deepEqual(names('left'), names('right'));
  for (const { order, names: own, others } of LAYOUTS) if (order) assert.deepEqual(order.map(String).sort(), Object.keys({ ...own, ...others }).sort());
});

test('a Cycplus T7 is two devices', async () => {
  const { sim, ride } = await setup(['t7-left', 't7-right']);
  sim.press('t7.L.3', true); await pass(1000); assert.equal(ride.read().steer, -1); sim.press('t7.R.3', true); await pass(1000); assert.equal(ride.read().steer, 0); sim.press('t7.L.3', false); assert.equal(ride.read().steer, 1);
});

test('a Zwift Click is two devices, and a press that both of them say acts once', async () => {
  const { sim, ride, log } = await setup(['click-left', 'click-right'], { actions: { hop: 'Hop' } }), heard = new Set(), [layout] = layoutsOf(ride.devices);
  ride.on('button', (id, down) => { if (down) heard.add(id); });
  sim.press('click.R.A', true); await pass(100); sim.press('click.R.A', false); assert.deepEqual(log, [['action', 'hop']]);
  for (const { id } of everyButton(layout)) { sim.press(id, true); sim.press(id, false); }
  assert.deepEqual([...heard].sort(), everyButton(layout).map((b) => b.id).sort());
  for (const [id, way] of [['click.L.left', -1], ['click.L.right', 1]]) { sim.press(id, true); await pass(1000); assert.equal(ride.read().steer, way); sim.press(id, false); assert.equal(ride.read().steer, 0); }
});

test('the rider is told about the lock of a Zwift Click, once', async () => {
  const { SimDevice } = await import('../src/simulator.js'), { CHANNEL } = await import('../src/signals.js'), { sim, ride } = await setup(['click-left']), [device] = ride.devices;
  let changes = 0; ride.on('change', () => changes++);
  for (let i = 0; i < 2; i++) sim.devices['click-left'].channels[CHANNEL.zwiftAnswers].say([0xff, 3, 0, 1]);
  assert.equal(changes, 1); assert.equal(device.notes.length, 1); assert.match(device.notes[0], /Zwift app/); assert(device.connected);
  const hidden = new SimDevice('Zwift Click', {}), { ride: other } = await setup([]);
  assert.equal(await during(other.add({ bluetooth: { requestDevice: async () => hidden } })), null); assert.match(other.message, /^Zwift Click does not show its buttons/);
});

test('the rider can say which bike it is, and a plain trainer is never greeted as a controller', async () => {
  const { SimDevice } = await import('../src/simulator.js'), { short, SERVICE, CHANNEL } = await import('../src/signals.js'), written = [];
  const unknown = new SimDevice('Some bike', { [short(SERVICE.power)]: { [short(CHANNEL.power)]: null }, fc82: { [CHANNEL.zwiftButtons]: null, [CHANNEL.zwiftSend]: (bytes) => written.push(bytes), [CHANNEL.zwiftAnswers]: null } });
  const { ride } = await setup([]), device = await during(ride.add({ bluetooth: { requestDevice: async () => unknown } }));
  assert.deepEqual([device.bike, device.layouts, written.length], [null, [], 0]);
  await during(ride.choose(device, 'muov')); assert.deepEqual([device.bike.key, device.layouts, written.length, device.connected], ['muov', ['ride'], 1, true]);
  await during(ride.choose(device, null)); assert.deepEqual([device.bike, device.layouts], [null, []]);
});

test('a bike that says each press twice is only heard once', async () => {
  const { Reader } = await import('../src/reader.js'), { findBike } = await import('../src/bikes.js'), { CHANNEL } = await import('../src/signals.js');
  const reader = new Reader(findBike('KICKR BIKE PRO')), say = (channel, ...bytes) => reader.read(channel, new DataView(Uint8Array.from(bytes).buffer), 0);
  say(CHANNEL.zwiftButtons, 0x23, 8, 255, 255, 255, 255, 15); assert.equal(reader.layout, null, 'nothing pressed yet');
  say(CHANNEL.wahooButtons, 0, 0x80, 0x81); assert.equal(say(CHANNEL.zwiftButtons, 0x23, 8, 0xef, 255, 255, 255, 15), null); assert.deepEqual([...reader.down], ['kickrpro.15']);
});

test('Elite plates steer: the Rizer at once, the Sterzo once its question is answered', async () => {
  for (const name of ['sterzo', 'rizer']) {
    let pick; const sim = createSimulator({ choose: () => pick }), ride = createRide({ bluetooth: sim.bluetooth, storage: memory() }), sent = [];
    ride.on('frame', ({ bytes, out }) => { if (out) sent.push([...bytes]); });
    pick = sim.devices[name]; assert(await during(ride.add(), 3000), ride.message);
    assert.deepEqual([...ride.devices[0].kinds], ['steering']); assert.equal(ride.devices[0].bike, null, 'not taken for a Square'); assert.deepEqual(ride.devices[0].notes, []);
    assert.deepEqual(sent, name === 'sterzo' ? [[3, 0x10], [3, 0x11, 0x96, 0x9f], [2, 2]] : []);
    const at = (degrees) => { sim.turn(degrees); return ride.read().steer; };
    assert.deepEqual([at(0), at(1.5), at(16), at(-16), at(50), at(-50), at(NaN)].map((n) => n + 0), [0, 0, 0.5, -0.5, 1, -1, -1]);
    sim.devices[name].drop(); await pass(100); assert.equal(ride.read().steer + 0, 0, 'straight once lost');
    sim.devices[name].wake(); await pass(20000); assert(ride.devices[0].connected); assert.equal(at(16), 0.5, 'unlocked again after a dropout');
    await during(ride.close());
  }
});

test('a Sterzo that never answers does not block the page', async () => {
  const sim = createSimulator({ choose: () => sim.devices.sterzo }), ride = createRide({ bluetooth: sim.bluetooth, storage: memory() });
  sim.devices.sterzo.channels['347b0032-7635-408b-8918-8ff3949ce592'].say = () => {};
  assert.equal(await during(ride.add(), 6000), null); assert(!ride.adding); assert.match(ride.message, /STERZO/);
});
