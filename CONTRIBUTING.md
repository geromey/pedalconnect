# Contributing

## Your hardware

The most useful contribution is a capture of a device that is not listed as ridden in [devices/](devices/README.md).

1. Close Zwift and the maker's app. Wake the device up.
2. Run `npm start` and open `http://localhost:8080/cave.html` in Chrome or Edge.
3. Follow the steps. If your device is not in the list, click **My device is not in the list**.
4. On the last step, fill in the model. For an unknown device, add a note before each action: "left button", "100 W on the display".
5. Check the content with **Read it here**, then **Save it as a file** and attach the file to an issue. It becomes public.

On your own computer, **Send my results** only sends them to the server you started yourself.

A capture holds no heart rate, and serial numbers are removed from device names. An unknown device may still send something that identifies it: check before you share.

## Code

- `npm test` runs every test without a browser, in a few seconds. `npm run build` makes the single file and the site.
- A new device needs its bytes in a test, marked "recorded" if they come from a real one. Do not guess a signal.
- Do not copy code under an incompatible license, in particular from BikeControl.
- See [AGENTS.md](AGENTS.md) for the rules of the project.
