# Smart bikes and their buttons

What we found in December 2026. **Only the Kickr Bike Shift and the Tacx Neo Bike Smart have been ridden with PedalConnect.** The list may miss a model: nothing proves it complete. Exercise bikes with a screen (Peloton, Bowflex…) are left out. The data used by the code is in [`src/bikes.js`](../src/bikes.js).

| Bike | Buttons, brakes included | Readable | Steers with | Reading based on |
|---|---|---|---|---|
| Wahoo Kickr Bike Shift | 12 | 12 | Inner buttons | Recorded frames |
| Wahoo Kickr Bike, first and second versions | 12 | 12 | Inner buttons | Published format, same channel as the Shift |
| Wahoo Kickr Bike Pro | 16 | 16 | Inner buttons | Table published by an owner |
| Stages SB20 | 12: 5 per side, 2 brakes | 6 | Third button of each side | Recorded frames |
| Stages SB200 | 16: 10, 4 shifters, 2 brakes | As actions | Buttons set to steer | Open specification |
| Tacx Neo Bike Smart, Plus | 8 (counted on the Smart) | 2 | Inner buttons | Recorded frames on the Smart; the Plus is assumed to be the same |
| Zwift Ride | 18: 16, 2 paddles | 18 | Paddles | Published format |
| Elite Square | 20 | 20 | X and circle | Published format |
| Muov | 16 | Unknown | Leaning, format unknown | Zwift service seen in a scan, never a press |
| Cycplus T7 | Unknown | 8 | Arrows | Frames published by one project |
| [Zwift Click v2](zwift-click.md), which is not a bike | 10 | 10 | Left and right arrows | Recorded frames |
| Wattbike Atom, AtomX, Proton | 6 | 0 | No known way | Nothing |
| Zycle ZBike | Unknown | 0 | No known way | Nothing |
| Technogym Ride | Unknown | 0 | In no app | Nothing |
| TrueKinetix TrueBike | 4 shifters, 2 brakes and a keypad | 0 | Brake levers, format not published | Nothing |
| Bkool Smart Bike | Unknown | 0 | No known way | Nothing |

## How a bike is recognised

1. By its Bluetooth name, longest match first. Only `KICKR BIKE SHIFT`, `Stages Bike` and `NEO Bike` come from recordings; the others come from other projects.
2. By a service only that bike has: Stages SB20, Tacx, Elite. A trainer with the OpenBikeControl service is taken for a Stages SB200, whose name is unknown: another maker may adopt that service.
3. Otherwise the rider says it, with `ride.choose()`.

The first and second Kickr Bikes are not told apart: their buttons are read the same way.

## Formats

| Bike | Service, characteristic | Content |
|---|---|---|
| Kickr Bikes | `a026ee0d-…`, `a026e03c-…` | See the [Kickr Bike Shift](wahoo-kickr-bike-shift.md). The Pro adds bits 12 to 15. It may speak the Zwift format instead: sources disagree, so both are read |
| Stages SB20 | `0c46be5f-…`, `0c46be60-…` | A mask of the buttons held. Buttons 4 and 5 of a side repeat 1 and 2 |
| Tacx Neo Bike | `fe031000-…`, `fe031004-…` and `fe031003-…` | The two inner buttons, and the gear in teeth. Firmware 4.5.0 or later on the Smart |
| Stages SB200 | OpenBikeControl | Pairs of action and state. The rider sets which button sends which action in the Stages app |
| Zwift Ride | `fc82` | See the [Zwift controllers](zwift-play.md). A 32-bit mask, then the paddles |
| Elite Square | See `src/signals.js` | A 32-bit mask. Another project describes a second characteristic, in another format, which is not read |
| Cycplus T7 | Nordic serial port | One device per shifter, `T7H-L` and `T7H-R`, to be unpaired from the bike in the Cycplus app |

## Unknown, or in doubt

- **Zwift Ride**: sources disagree on the bits from Z onwards. We use `0x80` for Z, as three projects do; another says `0x100`. The second version stays silent until Zwift has unlocked it.
- **Muov**: its buttons are read as those of a Zwift Ride. That is an assumption. How it sends the leaning is unknown.
- **Wattbike**: only the gear is known to be sent, by the first Atom. It is not read.

A recording made in the Pain Cave settles any of these.

## Tacx Neo Bike Smart

One rider, twice, on December 25, 2026, model T8000, version 0.1.0 then commit `f5481c5`, Chrome on Android, in the Pain Cave. Firmware not noted.

Power and cadence follow the rider. The two inner buttons answered under their own names. The four shift buttons never send a press: they only show as a change of gear.

| Channel | Bytes recorded | When |
|---|---|---|
| `fe031004` | `01 81`, then `01 01` | Inner left, first press: down, up |
| | `01 82`, then `01 02` | The same, second press |
| | `02 81`, then `02 01` | Inner right, first press |
| | `03 02 01` | Every 2 s: both buttons, up, after two presses on the left and one on the right |
| `fe031003` | `03 2c 10` | Every 2 s: 44 teeth in front, 16 at the back |
| | `01 35`, then `01 2c` | Left shift buttons: 53 teeth, then 44 |
| | `02 12`, then `02 10` | Right shift buttons: 18 teeth, then 16 |
| `fe031002` | `01 00 00` | Every 2 s, never anything else. Meaning unknown |

- **Deduced**: the low bits of `fe031004` count the presses. `fe031003` holds teeth: in the three gears used, the speed divided by the cadence and by that ratio always gives a wheel of 2.14 m.
- **Resistance**: it follows the slope. In the same gear, 2% took the force at the wheel from 11.3 to 24.6 N, and 0% brought it back to 11.4 N. That is a bike and rider of about 67 to 72 kg. The Pain Cave refused this result because the rider slowed down on the slope, so it is to be confirmed.
- **Brakes**: they send nothing over Bluetooth, says the rider, who tried them. The recording agrees: apart from the inner buttons and the gear, no press showed on the channels of Tacx.
- **Unknown**: what the bike sends when it cannot shift any further.

## Sources

Facts only; no code was copied from them.

- [OpenBikeControl](https://github.com/OpenBikeControl/openbikecontrol-protocol) (MIT) and [BikeControl](https://github.com/OpenBikeControl/bikecontrol): SB200, Tacx, Cycplus, Muov
- [SB20-power-proxy](https://github.com/cauldnz/SB20-power-proxy) (MIT) and [openstage](https://github.com/azimuthdeveloper/openstage) (MIT): SB20
- [KickrShiftKey](https://github.com/MattW2/KickrShiftKey) (MIT): Kickr Bike Shift. [ridecontrol](https://github.com/Tejs/ridecontrol): Kickr Bike Pro
- [ControlSquare](https://github.com/indoor-cycling-lab/ControlSquare): Elite Square
- [Makinolo](https://www.makinolo.com/blog/2024/07/26/zwift-ride-protocol/): Zwift Ride
- [qdomyos-zwift](https://github.com/cagnulein/qdomyos-zwift): Wattbike, names of several bikes
- [DC Rainmaker](https://www.dcrainmaker.com): reviews, for most button counts
