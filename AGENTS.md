# AGENTS.md: PedalConnect

Library in plain JavaScript modules, without dependency or build step for its users. The whole project is in English: code, comments, documentation, interface, commit messages. The site is also in French: `site/fr.js` translates what appears on screen.

## Where things are

| Folder | Content |
|---|---|
| `src/` | The library, the only part published on npm. `signals.js` decodes, `reader.js` remembers, `bikes.js` lists the smart bikes, `devices.js` connects, `trainer.js` sends the slope, `buttons.js` maps, `fit.js` records the ride and writes its file, `panel.js` is the ready-made menu, `overlay.js` shows the rider's figures over the game, `index.js` is what games use |
| `site/` | Presentation and demo (`game.js`), hardware tests (`cave.js`), buttons of smart bikes (`bikes.js`), compatibility (`compatible.js`: a device ridden for real goes in its `TESTED`, and in `devices/README.md`). Uses the library through its public modules only |
| `server/` | Serves the site and keeps the recordings visitors send. No dependency |
| `devices/` | One sheet per device, and its captures |
| `test/` | `clock.js` replaces time: minutes of riding take milliseconds |
| `examples/` | Small games |

## Rules

- Nothing about one particular game in `src/`.
- Do not guess what a device sends. Say in its sheet what was recorded, what comes from the standard and what is unknown.
- "Ridden for real" means: with this library, by a person, on that device. Reading code or replaying bytes does not count.
- A slope acts on a real bike. Keep the bounds and the gradual change. For a test on a real one, stay between 0 and 2% and go back to 0%.
- Live decoding and capture reading go through the same `Reader`: keep it so, or replays prove nothing.
- Metric units everywhere: watts, rpm, m/s, percent, kg. Convert only for display.
- A text added or changed on the site, or shown by the library, also changes in `site/fr.js`. Recordings stay in English.
- Text that comes from a device or a file is never put in the page as HTML.
- Keep addresses, serial numbers and personal data in `local/`, which Git ignores. Heart rate is health data.
- Recordings are only sent if the rider agreed, and what `drawStart` in `site/cave.js` promises must stay true. The server cleans them again.
- Do not publish (npm, GitHub, site) without an explicit request.
- Record each version and what was tested in [CHANGELOG.md](CHANGELOG.md).
