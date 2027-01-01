# Contributing

## Your hardware

The most useful contribution is a capture of a device that is not listed as ridden in [devices/](devices/README.md).

1. Close Zwift and the maker's app. Wake the device up.
2. Open [pedalconnect.org/cave.html](https://pedalconnect.org/cave.html) in Chrome or Edge.
3. Follow the steps. If your device is not in the list, click **My device is not in the list**.
   Does it have a button that is not listed? Click **Add an extra button** on the Buttons step. To test nothing but the buttons, open [cave.html#buttons](https://pedalconnect.org/cave.html#buttons).
4. On the last step, fill in the model. For an unknown device, add a note before each action: "left button", "100 W on the display".
5. Click **Send these details**. If you chose to send your results at the start, the recording itself already left after each step. Otherwise, check the content with **Read it here**, then click **Send my results**. The recording reaches the project and is not public.

For a cadence sensor or heart rate strap, check the live readings and go straight to **Finish**. Use **Email (optional)** if you want to hear when your device is supported. The address stays out of the recording. Never put contact details in notes or remarks.

To discuss it, **Save it as a file** and attach the file to an [issue](https://github.com/geromey/pedalconnect/issues). It then becomes public.

A capture holds no heart rate, and serial numbers are removed from device names. An unknown device may still send something that identifies it: check before you share.

## Code

- `npm test` runs every test without a browser, in a few seconds. `npm run build` makes the single file and the site. After it, `npm run test:dist` tests the single file.
- A new device needs its bytes in a test, marked "recorded" if they come from a real one. Do not guess a signal.
- Do not copy code under an incompatible license, in particular from BikeControl.
- See [AGENTS.md](AGENTS.md) for the rules of the project.
