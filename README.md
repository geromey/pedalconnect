# PedalConnect

Connects smart trainers, power meters, cadence sensors, heart rate straps and controllers to web games. Plain JavaScript, no dependency, MIT license. Try it on [pedalconnect.org](https://pedalconnect.org).

> Version 0.2.0 is a beta. Real hardware tests so far, made with version 0.1.0, cover a Wahoo Kickr Bike Shift, a Tacx Neo Bike Smart, Favero Assioma pedals and Zwift Play controllers with older firmware.

## Install

```bash
npm install pedalconnect
```

For Bluetooth, serve your game over HTTPS or on localhost and use a browser with Web Bluetooth, such as Chrome or Edge.

## In a game

Add `<div id="devices"></div>` and `<output id="power"></output>` to your page. In a JavaScript project that resolves npm imports, such as one made with Vite, run this code after those elements exist.

```js
import { createRide } from 'pedalconnect';
import { createPanel } from 'pedalconnect/panel';

const ride = createRide();
const power = document.getElementById('power');
createPanel(ride, document.getElementById('devices'), { pause: false }); // this menu is always visible

function frame() {
  const { watts } = ride.read();
  power.textContent = ride.source ? `${watts} W` : 'No power reading';
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
```

The panel lets the player connect devices and configure buttons and resistance. For your own menu, call `ride.add()` directly from a click handler to open the browser’s device picker.

In your game loop, read `steer` and `brake` from `ride.read()`. To control resistance, call `ride.setSlope(percent, { speed })` with the road gradient in percent and speed in m/s. When the session ends, stop the loop and call `await ride.close()`.

For a page without modules, copy `node_modules/pedalconnect/dist/pedalconnect.js` into your site and load it with a script tag. Copy `sterzo-codes.js` next to it if your players may steer with an Elite Sterzo Smart. Use `PedalConnect.createRide()` and `PedalConnect.createPanel()`.

To let the player assign buttons to game actions, replace the `createRide()` line above with the following code. Your game supplies the `play` function.

```js
const ride = createRide({ actions: { hop: 'Hop', bell: 'Bell' } });
ride.on('action', (name) => play(name)); // 'hop' or 'bell'
```

The [settings page](https://github.com/geromey/pedalconnect/blob/main/examples/settings.html) shows the result with simulated controllers. See the [minimal game](https://github.com/geromey/pedalconnect/blob/main/examples/minimal.html) for a working example with steering, braking, resistance, the settings menu and a simulated trainer.

### Buttons and the settings menu

> Changed in version 0.2.0.

Name your actions, the most important one first. On each device, the buttons are shared in this order:

1. The buttons you ask for with `buttons`.
2. Steering, braking and gears, on their usual buttons.
3. Common actions, which have the same place in every game: `jump` or `hop`, `bell` or `horn`, `view`, `map`, `lookUp`, `lookDown`. On Zwift Play, and on Zwift Click after version 0.2.0, A jumps, Z rings, Y changes the view and B opens the map.
4. Your other actions, on the buttons left.
5. If there are not enough buttons, long presses. A long press delays the normal press of its button until the release, so `jump`, or your first action without it, is the last to get one.

Some buttons are reserved: brake levers, paddles, and the levers that shift a bike’s own gears, as on the Kickr Bike Shift. The menu lists them, but they cannot be changed.

A bike may have too few buttons. A Tacx Neo Bike only gives two, which steer. `ride.unplaced` then names the actions without a button, and the menu shows them. Keep another way to do them.

`createPanel(ride, element)` puts the menu in an element of your page, such as an empty `<div>`. The player adds a button to an action by pressing it on the device, or picks from the list of every button. While the menu is visible, buttons, steering and braking do not reach the game. Pass `{ pause: false }` if your menu is always visible. For your own menu, use `ride.pauseWhile(() => menuIsOpen)`.

### The rider's figures over the game

> Added after version 0.2.0: not on npm yet.

`pedalconnect/overlay` shows heart rate, watts, cadence and gear along the top of the game, as e-cycling platforms do, with speed, time, distance and slope below.

```js
import { createOverlay } from 'pedalconnect/overlay';

const overlay = createOverlay(ride, document.getElementById('game')); // the element around your canvas

overlay.update({ speed, slope, distance, time }); // on every frame: m/s, percent, metres, seconds
```

- It appears when a device is connected, and only shows what a device measures. The gear appears if the bike reports it, or with virtual gears. The white plate is always centred, and as wide as what it shows: without a heart rate strap, the watts come first. A strap that is connected but silent shows a pale `--`.
- `speed`, `slope`, `distance` and `time` come from your game. Leave out those it does not have, or does not want to show. `slope` is the number you give to `setSlope()`: the little road next to it tilts, and goes from blue downhill to red on a steep climb.
- Its backgrounds let the game show through. `--pc-light`, `--pc-dark` and `--pc-ink` on `.pc-board` change the white, the dark and the figures on the white. On a phone, it is smaller. Clicks go through it to the game.
- `{ units: 'imperial' }`, as a third argument, shows mph and miles. `{ labels: { slope: 'pente', gear: 'rapport' } }` changes the names of the figures, which screen readers say. The one of the gear is also written when the bike gives its teeth.
- `overlay.show(false)` hides it, for a setting of the player. `overlay.remove()` takes it away.
- To draw your own, `figures(ride, { speed, slope, distance, time })` gives the same texts, and `gearBars(ride.gear)` the bars of the gears.

### A file for Strava

> Added in version 0.2.0.

`pedalconnect/fit` records the ride and writes a FIT file, which the player downloads and uploads to [Strava](https://www.strava.com/upload/select).

```js
import { createFitRecorder, download } from 'pedalconnect/fit';

const recorder = createFitRecorder(ride, { name: 'my-game' });
createPanel(ride, element, { recorder });               // adds the download button to the menu

recorder.update(seconds, { speed, altitude, lat, lon }); // on every frame

const file = recorder.finish();                         // or with your own button, from a click
if (file) download(file);
```

- `seconds` is the time since the last call. `speed` is in m/s and `altitude` in metres. Everything after `seconds` is optional.
- Without `speed`, the recorder works it out from the watts and the slope given to `setSlope()`.
- Give `lat` and `lon` only if your road exists in the real world. Without them, the file has no map.
- Recording starts with the first pedal stroke and pauses when the bike stops.
- The ride is kept in `localStorage` and survives a reload. After six hours without riding, a new one starts. `lastFile()` gives the last finished ride again.
- Heart rate is included if a sensor gives it. It is health data: `{ heartRate: false }` leaves it out. Nothing is sent anywhere.
- Do not call `update()` for a simulated device, so that nobody uploads a ride that did not happen.

The file is marked as virtual cycling. `encodeFit(points)` writes a file from your own points.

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
| `explore(device)` | Listens to every channel of a connected device, to record what the library does not read. `add({ explore: true })` does the same while connecting, and accepts any device |
| `devices`, `supported`, `adding`, `message` | State. A device has `name`, `kinds`, `connected`, `controllable`, `bike`, `notes` |
| `read()` | `{ pedals, watts, cadence, heartRate, steer, brake, gear }`. `cadence` and `heartRate` are `null` if nothing measures them. `steer` goes from -1 (left) to 1 (right), `brake` from 0 to 1 |
| `source` | Current power meter or trainer, or `null` when no watts are available. A measured 0 W still has a source |
| `holding(action)` | Whether a held action is on |
| `unplaced` | The game's actions that no button of the connected devices does |
| `paused`, `pauseWhile(says)` | Buttons, steering and braking do not reach the game while `says()` is true. Returns a function that ends it |
| `setSlope(percent, { speed })` | Slope under the rider. `speed`, in m/s, makes virtual gears more accurate |
| `slope`, `controllable` | The slope asked of the trainer, after the player's setting and the bounds. Whether a connected trainer accepts it |
| `gear`, `virtual`, `shift(step)` | The gear, or `null`. Virtual gears give `{ virtual: true, number: 12, count: 24, ratio: 2.4 }`; a bike's own are described below. `virtual` says whether virtual gears are on, and `shift(1)` or `shift(-1)` changes them |
| `settings`, `set({ slopeScale, virtualGears, realGear })` | The player's settings: `slopeScale` from 0 to 1, `virtualGears` on or off, `realGear` the gear the chain stays on, such as `'34x14'` |
| `bind(button, press, longPress)` | What a button does. `bind(button)` goes back to the default |
| `on(event, listener)` | See the events below. Returns a function that stops listening |

| Event | Listener receives | When |
|---|---|---|
| `change` | nothing | Devices, messages or settings changed |
| `action` | `name` | An action was pressed |
| `hold` | `name, on` | A held action, steering or brake button starts or ends |
| `button` | `id, down, device` | Any button, such as `'play.R.A'`. Without `device` when it is released because the device is gone |
| `lost` | `device` | The connection dropped. The library tries again by itself |
| `gear` | `gear` | A virtual gear changed |
| `data` | `device, kind` | A device sent something the library reads |
| `frame` | `{ device, channel, bytes, out }` | Raw bytes. `out` is `true` for a command sent to the device |

A standalone Cycling Speed and Cadence (CSC) sensor supplies cadence from crank turns. Wheel turns alone give no cadence. The ride uses the power source’s cadence first, then another live sensor. Without a fresh reading, cadence returns to `null` after four seconds and heart rate after five.

The Elite Sterzo Smart and Elite Rizer steer through `steer`, as the buttons and paddles do. They follow [published formats](https://github.com/geromey/pedalconnect/blob/main/devices/smart-trainers.md#steering-accessories) and have not been tried for real yet.

Smart bikes and the Pain Cave show chainring and sprocket positions when a bike or trainer reports them on the [KICKR gear channel](https://github.com/geromey/pedalconnect/blob/main/devices/wahoo-kickr-bike-shift.md#gear). For example, `Chainring 2/2 · Sprocket 3/13` means the second of two chainrings and the third of thirteen sprockets, counting from the easiest. The message gives no tooth counts. In this case `ride.read().gear` returns `{ virtual: false, front: 2, fronts: 2, rear: 3, rears: 13 }`. A Tacx Neo Bike sends teeth instead, such as `Chainring 53 teeth · Sprocket 16 teeth`: `gear` is then `{ virtual: false, frontTeeth: 53, rearTeeth: 16 }`. Virtual gears and devices that send only power, speed or cadence provide no positions.

### Other modules

| Module | Content |
|---|---|
| `Motion`, from `pedalconnect` | Turns watts into speed, for a game without its own physics |
| `BIKES`, `PROOF`, `findBike(name)`, from `pedalconnect` | The smart bikes, how many buttons each has, and what their reading rests on |
| `LAYOUTS`, from `pedalconnect`; `everyButton(layout)`, `layoutsOf(devices)`, from `pedalconnect/buttons` | The buttons of each controller and their identifiers, for `bind()` and the `buttons` of an action |
| `VERSION`, from `pedalconnect` | The version of the library |
| `pedalconnect/panel` | A ready-made menu: `createPanel(ride, element, { recorder, pause })`, both optional |
| `pedalconnect/overlay` | The rider's figures over the game: `createOverlay(ride, element, { units, labels })`. Not on npm yet |
| `pedalconnect/fit` | Records the ride and writes a FIT file: `createFitRecorder(ride)` |
| `pedalconnect/simulator` | Devices that do not exist: `createSimulator()` |
| `pedalconnect/capture` | Records what devices send, and reads it back |
| `pedalconnect/analysis` | Compares two power sources, measures the resistance |

## Which bike is it?

The library recognises a smart bike by its Bluetooth name, then by the services only that bike has. The answer is in `device.bike`, or `null`. The browser always makes the rider pick the device in its list first.

Ask the rider when `device.bike` is `null`, and let them correct it: some names are not known for sure. See [devices/smart-bikes.md](https://github.com/geromey/pedalconnect/blob/main/devices/smart-bikes.md).

## Safety

A slope acts on a real machine. The library bounds it, changes it gradually, and goes back to zero when a device is removed or the ride closed. If the page is closed abruptly, going back to zero is only attempted. The library has no fixed-power (ERG) mode.

## Run the demo from the repository

From the root of the [source repository](https://github.com/geromey/pedalconnect), run

```bash
npm start      # http://localhost:8080
```

- `/`: the presentation, with a small game to ride with a trainer, power meter or Bluetooth cadence sensor. The simulator works without hardware. With cadence alone the demo uses a fixed virtual gear (5.9 m per crank turn). The overlay then shows no power. A heart rate strap adds a live reading in bpm.
- `/cave.html`: the Pain Cave. It tests your hardware step by step, the buttons first, then compares two power sources and measures the resistance. `/cave.html#buttons` tests only the buttons. A button that PedalConnect does not know can be added there: the page notices its messages and the rider says where it is. If the rider agrees, the recording is sent to the server after each step.
- `/bikes.html`: the smart bikes and their buttons. Press them all, see which answer, and steer.
- `/compatible.html`: what is tested on a real device, what should work, and what is missing.
- `/examples/minimal.html`: the smallest game. `?fake=bike,strap` starts it with these simulated devices, `&gears` adds virtual gears, and `&noslope` takes the slope off the overlay.
- `/examples/settings.html`: the settings menu, with simulated controllers and bikes.

Recordings received are kept in `local/captures/`, or in the folder named by `CAPTURES`. `npm run captures` lists them. They cannot be read from outside.

Riders can ask for one email when their device is supported. The server keeps the address in a private `<recording id>.email` file next to the JSON. `npm run captures` marks these requests without printing addresses. Contact the rider manually when support is ready, then remove that file. Cancelling the request or deleting the recording also removes the address.

## Devices

See [devices/](https://github.com/geromey/pedalconnect/blob/main/devices/README.md). To add yours, see [CONTRIBUTING.md](https://github.com/geromey/pedalconnect/blob/main/CONTRIBUTING.md).

PedalConnect is not affiliated with the brands it names. It grew out of WattHattan and of a contribution to Boris Bikes.
