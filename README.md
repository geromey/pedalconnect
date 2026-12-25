# PedalConnect

Connects smart trainers, power meters, cadence sensors, heart rate straps and controllers to web games. Plain JavaScript, no dependency, MIT license. Try it on [pedalconnect.org](https://pedalconnect.org).

> Version 0.1.0 is a beta. On real devices, it has only been tested with a Wahoo Kickr Bike Shift, Favero Assioma pedals and Zwift Play controllers. It is not on npm yet.

## Run it

```bash
npm start      # http://localhost:8080
```

- `/`: the presentation, with a small game to ride with a trainer, power meter or Bluetooth cadence sensor. The simulator works without hardware. With cadence alone the demo uses a fixed virtual gear (5.9 m per crank turn). The power display stays blank. A heart rate strap adds a live reading in bpm.
- `/cave.html`: the Pain Cave. It tests your hardware step by step, compares two power sources and measures the resistance. If the rider agrees, the recording is sent to the server.
- `/bikes.html`: the smart bikes and their buttons. Press them all, see which answer, and steer.
- `/compatible.html`: what is tested on a real device, what should work, and what is missing.
- `/examples/minimal.html`: the smallest game.

Recordings received are kept in `local/captures/`, or in the folder named by `CAPTURES`. `npm run captures` lists them. They cannot be read from outside.

Riders can ask for one email when their device is supported. The server keeps the address in a private `<recording id>.email` file next to the JSON. `npm run captures` marks these requests without printing addresses. Contact the rider manually when support is ready, then remove that file. Cancelling the request or deleting the recording also removes the address.

It needs Chrome or Edge, on https or localhost. Safari and Firefox do not give web pages access to Bluetooth.

## In a game

```js
import { createRide } from 'pedalconnect';

const ride = createRide({ actions: { hop: 'Hop', bell: 'Bell' } });

button.onclick = () => ride.add();              // opens the browser's list: it must come from a click
ride.on('action', (name) => play(name));        // 'hop' or 'bell'

function frame() {
  const { watts, cadence, steer, brake } = ride.read();
  ride.setSlope(road.slope);                    // in percent
}
```

A page without modules can load `dist/pedalconnect.js` (made by `npm run build`) and use `PedalConnect.createRide`.

### Options of `createRide`

| Option | Default | Meaning |
|---|---|---|
| `actions` | none | The game's actions: `{ hop: 'Hop' }`, or `{ horn: { name: 'Horn', hold: true, buttons: ['play.L.side'] } }`. `hold`: acts for as long as the button is down |
| `controls` | `['steer', 'brake', 'gears']` | What the library handles itself. Leave one out to free its buttons |
| `mass` | 85 | Rider and bike, in kg |
| `minSlope`, `maxSlope` | -10, 20 | Bounds of the slope sent to the trainer, in percent |
| `slopeRate` | 3 | Fastest change of slope, in percent per second |
| `storage`, `storageKey` | `localStorage`, `'pedalconnect'` | Where the player's choices are kept. `null` keeps nothing |
| `bluetooth` | `navigator.bluetooth` | A simulator, for tests |

### What a ride offers

| | |
|---|---|
| `add()`, `remove(device)`, `close()` | Devices. `add()` resolves to the device, or to `null`: `message` then says why |
| `choose(device, key)` | The rider says which bike it is, if `device.bike` is wrong or `null`. `key` comes from `BIKES` |
| `devices`, `supported`, `adding`, `message` | State. A device has `name`, `kinds`, `connected`, `controllable`, `bike`, `notes` |
| `read()` | `{ pedals, watts, cadence, heartRate, steer, brake, gear }`. `cadence` and `heartRate` are `null` if nothing measures them |
| `source` | Current power meter or trainer, or `null` when no watts are available. A measured 0 W still has a source |
| `holding(action)` | Whether a held action is on |
| `setSlope(percent, { speed })` | Slope under the rider. `speed`, in m/s, makes virtual gears more accurate |
| `set({ slopeScale, virtualGears, realGear })` | The player's settings |
| `bind(button, press, longPress)` | What a button does. `bind(button)` goes back to the default |
| `on(event, listener)` | `change`, `action`, `hold`, `button`, `lost`, `gear`, `data`, `frame`. Returns a function that stops listening |

A standalone Cycling Speed and Cadence (CSC) sensor supplies cadence from crank turns. Wheel turns alone give no cadence. The ride uses the power source’s cadence first, then another live sensor. Without a fresh reading, cadence returns to `null` after four seconds and heart rate after five.

The demo, Smart bikes and Pain Cave show chainring and sprocket positions when a bike or trainer reports them on the [KICKR gear channel](devices/wahoo-kickr-bike-shift.md#gear). For example, `Chainring 2/2 · Sprocket 3/13` means the second of two chainrings and the third of thirteen sprockets, counting from the easiest. The message gives no tooth counts. In this case `ride.read().gear` returns `{ virtual: false, front: 2, fronts: 2, rear: 3, rears: 13 }`. Virtual gears and devices that send only power, speed or cadence provide no positions.

### Other modules

| Module | Content |
|---|---|
| `Motion`, from `pedalconnect` | Turns watts into speed, for a game without its own physics |
| `BIKES`, `PROOF`, `findBike(name)`, from `pedalconnect` | The smart bikes, how many buttons each has, and what their reading rests on |
| `pedalconnect/panel` | A ready-made menu: `createPanel(ride, element)` |
| `pedalconnect/simulator` | Devices that do not exist: `createSimulator()` |
| `pedalconnect/capture` | Records what devices send, and reads it back |
| `pedalconnect/analysis` | Compares two power sources, measures the resistance |

## Which bike is it?

The library recognises a smart bike by its Bluetooth name, then by the services only that bike has. The answer is in `device.bike`, or `null`. The browser always makes the rider pick the device in its list first.

Ask the rider when `device.bike` is `null`, and let them correct it: some names are not known for sure. See [devices/smart-bikes.md](devices/smart-bikes.md).

## Safety

A slope acts on a real machine. The library bounds it, changes it gradually, and goes back to zero when a device is removed or the ride closed. If the page is closed abruptly, going back to zero is only attempted. The library has no fixed-power (ERG) mode.

## Devices

See [devices/](devices/README.md). To add yours, see [CONTRIBUTING.md](CONTRIBUTING.md).

PedalConnect is not affiliated with the brands it names. It grew out of WattHattan and of a contribution to Boris Bikes.
