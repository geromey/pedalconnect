# Changelog

## Unreleased

The site now shows how to install the package from npm. The README lists the public calls it left out (`explore`, `slope`, `controllable`, `gear`, `virtual`, `shift`, `settings`) and what each event gives. The library itself does not change.

The site is also in French. It follows the language of the browser, a link in the header changes it, and `?lang=fr` or `?lang=en` in the address chooses it. The library, the examples, the documentation and the recordings stay in English. Numbers keep a point in French too: 32.5 km/h. Tested on December 26, 2026 with automated tests, and in a browser with simulated devices at desktop and mobile widths.

The page of the smart bikes can also simulate Zwift Play controllers, and no longer asks which bike they are. It is no longer in the menu: a link in the section for developers leads to it.

On a phone, the compatibility page shows one block per device instead of three narrow columns. For smart bikes, it only keeps the notes that matter before connecting. A search finds a device by its name, and the devices not integrated yet are folded.

The site has a new design on every page: racing green and white, Hanken Grotesk and Geist Mono, a new icon (a chainring, its crank and its pedal) and an image for shared links. On the home page, a rider pedals alone until a device is connected, and a button stops it; nothing of this preview is recorded. With reduced motion, the preview only starts on request. The page also shows the values of `ride.read()` live, and how a sudden slope reaches the trainer. An address that does not exist now gets a page of the site. The library itself does not change. Tested on December 30, 2026 with automated tests, and in Chrome on Linux with simulated devices at desktop and mobile widths; not with a real device.

The Pain Cave now starts with the buttons, before the power tests, and its texts are much shorter: what is sent is in a few words at the start, with the details folded. If the rider agreed, the recording is sent after each step instead of after each finished test: once connected, during the buttons, after a stopped test, and when the page is hidden. What is typed on the last step still waits for its button. A button that does not answer is noted at once. The page no longer offers to delete what was sent; the server still accepts it, with the key kept in the browser. The box “Test only the buttons” is gone, `cave.html#buttons` still works. Tested on January 1, 2027 with automated tests, and in Chrome on Linux with simulated devices; not with a real device.

The link to the documentation now says that it leads to GitHub, and opens in a new tab. `npm run test:dist` tests the single file, `dist/pedalconnect.js`, with simulated devices, after each build on GitHub. The library itself does not change.

`pedalconnect/overlay` shows the rider's figures along the top of a game, as e-cycling platforms do: heart rate, cadence, watts, speed, distance, time and gear, and the slope if the game gives it. `createOverlay(ride, element)` adds it, and `figures()` gives its texts to a game that draws its own. It comes from Boris Bikes, with metric units by default. Heart rate, watts and cadence have an icon instead of a unit, on a white plate always centred and as wide as what it shows, with the gear at its end. Speed, time, distance and slope are on a strip below. Every background lets the game show through. The smallest game uses it, and its page is wider. On the home page it replaces the boxes of figures, and the rider of the preview feeds it. Tested on January 2, 2027 with its automated tests, and in Chromium on Linux with simulated devices at desktop and phone widths; not with a real device.

Zwift Click: the library reads both versions, ten buttons on the second one and two on the first. The arrows steer, + and − shift, and the letters have the same place as on Zwift Play. The second version is two devices, and Zwift locks the left one: the rider opens it in the Zwift app about once a day, and the library says so when the controller mentions its lock. It does not get around the lock. The page of the smart bikes simulates a pair. Tested on January 1, 2027 with automated tests, on frames that another project recorded on a real pair; nobody has used one with PedalConnect yet.

## 0.2.0 — December 25, 2026

If your page always shows the menu of `createPanel()`, pass it `{ pause: false }`: a visible menu now keeps the buttons from the game. The default buttons also changed. Both are explained below.

The Pain Cave can test only the buttons: tick the box at the start, or open `cave.html#buttons`. It can also add a button that is not listed. It listens to every channel for 6 s while nothing is pressed, then notices the messages that differ, and the rider says where the button is. A button that sends nothing can be noted too. All of it is kept in the recording, and `npm run captures` lists these buttons with their bytes.

`ride.explore(device)` listens to every channel of a device already connected, without choosing it again.

Tested on December 25, 2026: automated tests, and Chrome on Linux with simulated devices. The detection was also replayed on the recordings of a Tacx Neo Bike Smart, a Kickr Bike Shift and Zwift Play controllers, to count false alarms.

A Tacx Neo Bike Smart (T8000) was ridden with version 0.1.0 in the Pain Cave, with Chrome on Android: power, cadence and its two inner buttons work. The resistance follows the slope, for a bike and rider of about 67 to 72 kg, to be confirmed at a steadier pace.

On that bike, the search for extra buttons showed that the four shift buttons only send the new gear, in teeth. `ride.read().gear` now gives it: `{ virtual: false, frontTeeth, rearTeeth }`. The display was tested with a simulated bike and recorded frames only. The search also took the power vectors (`2a64`) for a button: it now ignores every channel of the Bluetooth standard.

The menu of `createPanel()` now starts with the game's actions. The player adds a button by pressing it on the device; holding it sets a long press. Below, every button of the device is listed, including the reserved ones: brakes, paddles, and the levers that shift a bike's own gears. `examples/settings.html` shows it with simulated devices.

The default buttons change. Common actions (`jump`, `bell`, `view`, `map`, `lookUp`, `lookDown`) have the same place in every game, taken from WattHattan for the Kickr Bike Shift and Zwift Play, and chosen by analogy for the others. Long presses go to the least important actions first, so that a jump is not delayed. `ride.unplaced` names the actions left without a button. Choices the player already made are kept, except on reserved buttons.

While the menu is visible, buttons, steering and braking no longer reach the game. A page where it is always visible must pass `{ pause: false }`.

Tested in December 2026 with simulated devices only: automated tests, and the settings page in a browser at desktop and mobile widths. Not tried on a real controller yet.

`pedalconnect/fit` records a ride and writes a FIT file for Strava, with power, cadence, heart rate, speed, distance, and the altitude and position if the game knows them. The ready-made menu offers the download when it is given a recorder. The demo records real rides, not the simulator. The encoder comes from WattHattan. It now leaves out what was never measured, where it used to write a position of 0°, 0°.

Tested on December 25, 2026 with simulated devices only: pauses, missing values, reload, long stop. A file downloaded from the demo in a browser was read without errors by the Garmin FIT SDK. No real ride has been recorded with it, and no file has been uploaded to Strava yet.

The Elite Sterzo Smart and the Elite Rizer now steer, through `steer` in `ride.read()`. The Sterzo needs an answer from a table of 128 KB: `sterzo-codes.js` is loaded only when one connects. Keep it next to `pedalconnect.js` if you use the single file. Tested with simulated plates only.

The compatibility page now names the common smart trainers, says which ones need a firmware update for Bluetooth FTMS, and lists the steering accessories. The sources are in `devices/smart-trainers.md`. None of these devices has been tried with PedalConnect.

The Pain Cave no longer opens a saved recording. It still saves one as a file.

The smallest game is now about steering: seen from above, the rider steers to the stars and brakes to reach the far ones. The arrow keys do the same, and a button opens the settings menu. Its slope goes from -4 to 4%. Tested with simulated devices only.

## 0.1.0 — December 25, 2026

First public release on [npm](https://www.npmjs.com/package/pedalconnect/v/0.1.0). The package includes the JavaScript modules and a standalone browser script. The README shows how to install the package, connect a device and display power.

All 41 automated tests passed on Node.js 24.22.2. In a clean project, `npm install pedalconnect` retrieved version 0.1.0 from the public registry. Its integrity matched the tested archive. Both installations loaded the public modules and the standalone script. A simulated trainer reported 180 W at 85 rpm, accepted a 1% slope and returned to 0% on disconnect.

The server now discards the rest of an oversized recording after rejecting it so that later requests on the same connection can finish. The regression test requires an HTTP 413 response and checks that deletion still works. Reproduced the connection reset on Node 24.24.0 with an 8.2 MB upload. The fixed server tests passed 32 consecutive runs.

The demo, Smart bikes and Pain Cave show the chainring and sprocket selected on a bike or trainer that reports both positions on the KICKR gear channel. They disappear on disconnect. The display never infers positions from virtual gears or the rider’s settings.

Tested in December 2026 with recorded KICKR Bike Shift messages and simulated devices. Automated tests cover shifts, brake messages, reconnection and virtual gears. Chrome on Linux covered all three pages at desktop and mobile widths. No new ride on real hardware.

Standalone Bluetooth CSC sensors now supply cadence to games and replays. The demo uses virtual speed when only cadence is available and shows live heart rate. The Pain Cave shows both readings without a timed test. It removes heart rate from trainer frames as well as strap notifications. Riders can request an email when support is ready. Addresses are kept separately and deleted with the recording.

Tested for this change in December 2026 with simulated devices only. Automated tests cover crank and wheel fields, stopped and silent sensors, replay, heart rate filtering, private email storage, cancellation and deletion. Chrome on Linux at desktop and mobile widths covered virtual speed, the return to measured power, heart rate timeout and the final form. No real cadence sensor or heart rate strap has been tried.

First version: trainers with Bluetooth FTMS, Kickr Bike buttons and gear, power meters, heart rate straps, Zwift controllers, virtual gears, simulator, captures, comparison of two power sources, measure of the resistance, ready-made menu, demo site, hardware tests step by step, recordings sent to the server if the rider agrees.

Smart bikes: a list of 15 models, recognised by name or by service, or chosen by the rider with `ride.choose`. Buttons and steering of the Kickr Bikes, Stages SB20 and SB200, Tacx Neo Bike, Zwift Ride, Elite Square and Cycplus T7. A page to test them, `/bikes.html`. The buttons of the Zwift Ride are now named `ride.…`, no longer `play.…`.

A page of what is tested on a real device, what should work and what is missing, `/compatible.html`.

The resistance test waits for a steady speed, asks for the same cadence on both steps, and finds the weight the trainer simulates instead of asking for it.

The buttons of the Kickr Bikes and of the Elite Square are listed in the same order for both hands.

The button asked for stays on screen in the Pain Cave: the rider no longer has to scroll.

Tested: unit tests with simulated devices and recorded frames; the site in Chrome on Linux with simulated devices; button frames of a Stages SB20 published by its owner, replayed. In the Pain Cave with Chrome on Windows, December 25, 2026: a Kickr Bike Shift (power, cadence, 12 buttons), Favero Assioma pedals, and Zwift Play controllers with the older firmware. The resistance of the Kickr followed the slope; the test of the resistance was then rewritten, and its new version has not been ridden yet. Not tested: any other real device, a game on a real device, macOS, Android.
