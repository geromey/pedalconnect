# PedalConnect

Connects smart trainers, power meters, heart rate straps and controllers to web games. Plain JavaScript, no dependency, MIT license. Try it on [pedalconnect.org](https://pedalconnect.org).

> Version 0.1.0 has only been tested with simulated devices and with bytes recorded on real ones. Nobody has ridden with it yet. It is not on npm yet.

## Run it

```bash
npm start      # http://localhost:8080
```

- `/`: the presentation, with a small game to ride with a real or a simulated trainer.
- `/cave.html`: the Pain Cave. It tests your hardware step by step, compares two power sources and measures the resistance. If the rider agrees, the recording is sent to the server.
- `/examples/minimal.html`: the smallest game.

Recordings received are kept in `local/captures/`, or in the folder named by `CAPTURES`. `npm run captures` lists them. They cannot be read from outside.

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
| `devices`, `supported`, `adding`, `message` | State. A device has `name`, `kinds`, `connected`, `controllable`, `notes` |
| `read()` | `{ pedals, watts, cadence, heartRate, steer, brake, gear }`. `cadence` and `heartRate` are `null` if nothing measures them |
| `holding(action)` | Whether a held action is on |
| `setSlope(percent, { speed })` | Slope under the rider. `speed`, in m/s, makes virtual gears more accurate |
| `set({ slopeScale, virtualGears, realGear })` | The player's settings |
| `bind(button, press, longPress)` | What a button does. `bind(button)` goes back to the default |
| `on(event, listener)` | `change`, `action`, `hold`, `button`, `lost`, `gear`, `data`, `frame`. Returns a function that stops listening |

### Other modules

| Module | Content |
|---|---|
| `Motion`, from `pedalconnect` | Turns watts into speed, for a game without its own physics |
| `pedalconnect/panel` | A ready-made menu: `createPanel(ride, element)` |
| `pedalconnect/simulator` | Devices that do not exist: `createSimulator()` |
| `pedalconnect/capture` | Records what devices send, and reads it back |
| `pedalconnect/analysis` | Compares two power sources, measures the resistance |

## Safety

A slope acts on a real machine. The library bounds it, changes it gradually, and goes back to zero when a device is removed or the ride closed. If the page is closed abruptly, going back to zero is only attempted. The library has no fixed-power (ERG) mode.

## Devices

See [devices/](devices/README.md). To add yours, see [CONTRIBUTING.md](CONTRIBUTING.md).

PedalConnect is not affiliated with the brands it names. It grew out of WattHattan and of a contribution to Boris Bikes.
