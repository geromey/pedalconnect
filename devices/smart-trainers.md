# Smart trainers and steering accessories

What we found on December 25, 2026, by reading. **None of these devices has been ridden with PedalConnect.** The list misses models. It feeds [`site/compatible.js`](../site/compatible.js).

A trainer needs Bluetooth FTMS to receive the slope. Without it, PedalConnect can still read power and cadence if the trainer is also a Bluetooth power meter.

## Trainers with FTMS

| Trainer | Source |
|---|---|
| Wahoo Kickr v6, Move | DC Rainmaker, [v6](https://www.dcrainmaker.com/2022/09/wahoo-kickr-trainer-review.html) and [Move](https://www.dcrainmaker.com/2023/09/wahoo-trainer-review.html) |
| Wahoo Kickr Core 2 | [DC Rainmaker](https://www.dcrainmaker.com/2025/11/wahoo-kickr-core-2-in-depth-review.html) |
| Wahoo Kickr Core, from firmware 1.1.1 | [Wahoo](https://support.wahoofitness.com/hc/en-us/articles/360000217839), read in a search extract |
| Wahoo Kickr v5, from firmware 4.2.1 | [Wahoo](https://support.wahoofitness.com/hc/en-us/articles/360016826680), read in a search extract |
| Wahoo Kickr v4 (2018), from firmware 3.5.1 | [Wahoo](https://support.wahoofitness.com/hc/en-us/articles/360000219840), read in a search extract |
| Tacx Neo 2, Neo 2T | DC Rainmaker, [Neo 2](https://www.dcrainmaker.com/2019/08/saris-trainer-review.html) and [Neo 2T](https://www.dcrainmaker.com/2023/09/wahoo-trainer-review.html), in the comparison tables. The table of [Garmin](https://developer.garmin.com/tacx-trainer/overview/) says no; we follow the reviewer, who tests the trainers |
| Tacx Neo 3M, Flux S, Flux 2 | [Garmin](https://developer.garmin.com/tacx-trainer/overview/) |
| Tacx Nera | [DC Rainmaker](https://www.dcrainmaker.com/2026/11/tacx-nera-smart-trainer-in-depth-review.html) |
| Elite Justo | [DC Rainmaker](https://www.dcrainmaker.com/2022/07/elite-trainer-review.html) |
| Elite Justo 2 | [Elite](https://www.elite-it.com/en/home-trainers/smart-trainers/justo-2), read in a search extract |
| Elite Avanti | [DC Rainmaker](https://www.dcrainmaker.com/2025/02/elite-avanti-smart-trainer-review.html) |
| Elite Rivo | [DC Rainmaker](https://www.dcrainmaker.com/2025/06/elite-rivo-499-smart-trainer-wifi-hands-on-details.html) |
| Elite Direto XR, Suito, Tuo | [DC Rainmaker](https://www.dcrainmaker.com/2020/07/direto-trainer-review.html) |
| Elite Zumo | [DC Rainmaker](https://www.dcrainmaker.com/2019/12/elite-suito-trainer-review.html) |
| Saris H3 | [DC Rainmaker](https://www.dcrainmaker.com/2019/08/saris-trainer-review.html) |
| Saris H4 | [DC Rainmaker](https://www.dcrainmaker.com/2022/09/announces-upgraded-trainer.html), which says "Bluetooth Smart Trainer Control" |
| Saris M2 | [Saris](https://saris.com/blogs/saris-blog/the-saris-m2-smart-trainer-review-why-this-wheel-on-trainer-delivers-professional-training-at-half-the-price), read in a search extract |
| Zwift Hub | [DC Rainmaker](https://www.dcrainmaker.com/2022/10/zwift-trainer-review.html) |
| JetBlack Victory | [DC Rainmaker](https://www.dcrainmaker.com/2024/11/jetblack-victory-trainer-review.html) |
| JetBlack Volt V2 | [Manual](https://manualshive.com/en/manual/jetblack/volt-v2/3801196?page=5), read in a search extract |
| Van Rysel D100 | [DC Rainmaker](https://www.dcrainmaker.com/2025/02/decathlon-van-rysel-d100-smart-trainer-review.html) |
| Van Rysel D500 | [Decathlon](https://rental.decathlon.com/ch/en/catalog/detail/offer-0Y0X2BIRWYNE), read in a search extract. [One owner](https://groups.google.com/g/golden-cheetah-users/c/IjJsoBvIm7Q) found no FTMS control in GoldenCheetah |
| Magene T300, T300 Plus, T600 | [Magene](https://magene.com/content/8-bike-trainers), read in a search extract |

## In doubt, or without FTMS

- **Tacx Neo, Flow, Vortex, Bushido, Genius**: the table of [Garmin](https://developer.garmin.com/tacx-trainer/overview/) gives them the power and cadence services, and no FTMS.
- **Wahoo Kickr Snap**: no mention of FTMS in the extracts of its [firmware notes](https://support.wahoofitness.com/hc/en-us/articles/115001523470) that we saw.
- **CycleOps Hammer and H2**: [DC Rainmaker](https://www.dcrainmaker.com/2019/01/cycleops-hammer-trainer.html) says yes. An answer attributed to Saris on the [Xert forum](https://forum.xertonline.com/t/xert-cant-detect-hammer-as-trainer/38508) says no.

## Steering accessories

The Sterzo Smart and the Rizer are read from what other projects published. **Nobody has tried them with PedalConnect**: only simulated ones. Steering also works from the buttons, paddles and levers of the [Zwift controllers](zwift-play.md) and [smart bikes](smart-bikes.md).

| Accessory | What is known |
|---|---|
| Elite Sterzo Smart | Silent until unlocked, see below |
| Elite Rizer | Says its angle at once. It also raises the wheel, which PedalConnect does not do |
| JetBlack Smart Turn Block | [Bluetooth](https://www.jetblackcycling.com/indoor-cycle-trainers-and-accessories/smart-turn-block/), format not found |

Both Elite plates have the service `347b0001-…`, like the Elite Square, which is another device.

| Channel | Content |
|---|---|
| `347b0030-…` | The angle in degrees, a 32-bit float, low byte first, positive to the right |
| `347b0031-…` | What the page sends |
| `347b0032-…` | What the Sterzo answers |

To unlock a Sterzo: send `03 10`. It answers `03 10` and a question of two bytes, high byte first. Send `03 11` and the two bytes of the table in [`src/sterzo-codes.js`](../src/sterzo-codes.js), wait one second, then send `02 02`.

Our choices: nothing within 2 degrees of the middle, full steering at 30 degrees.

Unknown: how a plate that is not straight at the start behaves, and the exact Bluetooth names. We look for names that start with `STERZO` and `RIZER`.

Sources: [pycycling](https://github.com/zacharyedwardbull/pycycling) (MIT) for the exchange, and for the table, which is copied. [BikeControl](https://github.com/OpenBikeControl/bikecontrol) for the names and the direction, which [STERZStick](https://github.com/Felixrising/STERZStick) confirms.
