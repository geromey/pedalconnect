// The single file, as a page without modules loads it. Not part of `npm test`, because it needs dist/: npm run build, then npm run test:dist.
import { during, pass } from './clock.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

const filename = join(import.meta.dirname, '../dist/pedalconnect.js');
vm.runInThisContext(readFileSync(filename, 'utf8'), { filename, importModuleDynamically: vm.constants.USE_MAIN_CONTEXT_DEFAULT_LOADER }); // like a script tag
const { PedalConnect } = globalThis;

async function connect(name) {
  const sim = PedalConnect.createSimulator({ choose: () => sim.devices[name] });
  const ride = PedalConnect.createRide({ bluetooth: sim.bluetooth, storage: null });
  assert(await during(ride.add(), 3000), ride.message);
  return { sim, ride };
}

test('the single file gives everything the modules give', async () => {
  for (const name of ['index', 'panel', 'overlay', 'simulator', 'capture', 'analysis', 'fit'])
    for (const key of Object.keys(await import(`../src/${name}.js`))) assert(key in PedalConnect, `${key}, from ${name}.js`);
});

test('the single file connects a trainer and reads its watts', async () => {
  const { sim, ride } = await connect('trainer');
  Object.assign(sim.rider, { watts: 200, cadence: 90 }); await pass(3000);
  const { watts, cadence } = ride.read();
  assert(Math.abs(watts - 200) <= 10, `${watts} W`); assert(Math.abs(cadence - 90) <= 3, `${cadence} rpm`);
  await during(ride.close());
});

test('the single file finds the codes of the Sterzo next to it', async () => {
  await import('../dist/sterzo-codes.js'); // read from the disk now: the clock of the tests does not wait for it
  const { sim, ride } = await connect('sterzo');
  sim.turn(16); assert.equal(ride.read().steer, 0.5);
  await during(ride.close());
});
