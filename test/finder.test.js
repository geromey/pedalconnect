import { during, pass } from './clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRide } from '../src/index.js';
import { createSimulator } from '../src/simulator.js';
import { fromHex } from '../src/capture.js';
import { Finder } from '../site/finder.js';

const TACX = 'fe031004', TEETH = 'fe031003', GEAR = 'e03a';
const learnt = (...frames) => { const f = new Finder(); for (const [channel, hex] of frames) f.frame(0, 'd1', channel, fromHex(hex)); f.listen(); return f; };

test('an unknown button is told from the known ones, the clocks and the power', () => {
  const f = learnt([TACX, '030000'], ['clock', '0100'], ['clock', '0200'], ['2ad2', '4400']), say = (t, channel, hex) => f.frame(t, 'd1', channel, fromHex(hex));
  assert(!say(1, TACX, '030000')); assert(!say(1, 'clock', '0900'), 'it never stood still'); assert(!say(1, '2ad2', '4499'), 'the power');
  // Recorded on a Tacx Neo Bike Smart: the inner left button, down then up, then the state it repeats, with one more press in it
  say(2, TACX, '0181'); f.known(2, 'd1'); say(2.16, TACX, '0101'); f.known(2.16, 'd1'); say(4.2, TACX, '030100'); say(6.2, TACX, '030100');
  assert.deepEqual(f.sources, []); assert(!f.found);
  // Recorded on the same bike: its power vectors, which are not a button, then a shift
  const bike = learnt([TEETH, '032c10'], ['2a64', '187000']); bike.frame(1, 'd1', '2a64', fromHex('1871005c00')); bike.frame(1.1, 'd1', '2a64', fromHex('184200')); assert(!bike.found);
  bike.frame(2, 'd1', TEETH, fromHex('0135')); bike.frame(4, 'd1', TEETH, fromHex('033510')); assert.deepEqual(bike.sources, [{ device: 'd1', channel: TEETH, messages: 2 }]);
  // Made up: another button on the same channel, then one that only shows as a change of gear
  assert(say(8, TACX, '0481')); assert(!f.found, 'one message can be anything'); say(8.1, TACX, '0401'); assert(f.found);
  assert.deepEqual(f.sources, [{ device: 'd1', channel: TACX, messages: 2 }]);
  const gear = learnt([GEAR, '07000102020d']); assert(gear.frame(1, 'd1', GEAR, fromHex('07000103020d'))); gear.frame(2, 'd1', GEAR, fromHex('07000104020d')); assert(gear.found);
});

test('a connected device can be explored without choosing it again, and after a dropout', async () => {
  const sim = createSimulator({ choose: () => sim.devices.bike }), ride = createRide({ bluetooth: sim.bluetooth, storage: null }), frames = [];
  const device = await during(ride.add()), battery = '2a19'; ride.on('frame', (f) => frames.push(f.channel));
  assert.equal(device.services, null);
  await during(ride.explore(device)); assert(device.services['1826']['2ad2'].includes('notify')); assert(device.explore);
  frames.length = 0; await pass(1000); assert.equal(frames.filter((c) => c === '2ad2').length, 4, 'each message is heard once');
  assert(!frames.includes(battery));
  sim.devices.bike.drop(); sim.devices.bike.wake(); device.services = null; await pass(6000);
  assert(device.connected && device.services['1826'], 'explored again');
  const other = createRide({ bluetooth: sim.bluetooth, storage: null }), asleep = await during(other.add()); asleep.connected = false;
  await assert.rejects(other.explore(asleep), /not connected/);
  await during(ride.remove(device));
});
