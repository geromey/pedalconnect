# Zwift Click

**Nobody has used one with PedalConnect yet.** The frames below were recorded by others; the rest comes from projects that read the Click, as of January 1, 2027.

Both versions are named `Zwift Click`, and a web page cannot tell them apart before connecting. The second version, or Click v2, is two devices, one per hand: the rider adds both.

| Item | Identifier |
|---|---|
| Service | `fc82`, or `00000001-19ca-4651-86e5-fa29dcdd09d1` on older firmware |
| Buttons, sending, answers | `00000002-19ca-…`, `00000003-19ca-…`, `00000004-19ca-…` |

As the [Zwift Play](zwift-play.md), it speaks once it has received the text `RideOn`.

## Second version

Type `23`, then field 1: a mask of 32 bits where 0 means pressed. Recorded on a real pair on October 18, 2026 by the author of [clickbridge](https://github.com/semidark/clickbridge), or of the project it comes from:

| Left | Bytes | Right | Bytes |
|---|---|---|---|
| Left arrow | `23 08 fe ff ff ff 0f` | A | `23 08 ef ff ff ff 0f` |
| Up arrow | `23 08 fd ff ff ff 0f` | B | `23 08 df ff ff ff 0f` |
| Right arrow | `23 08 fb ff ff ff 0f` | Y | `23 08 bf ff ff ff 0f` |
| Down arrow | `23 08 f7 ff ff ff 0f` | Z | `23 08 ff fe ff ff 0f` |
| − | `23 08 ff fd ff ff 0f` | + | `23 08 ff df ff ff 0f` |

The left one also repeats what is pressed on the right one, says zwiftboard. A press heard twice only acts once, as long as the two overlap.

### The lock

Zwift locks the left one. Connecting it in the Zwift app opens it, for about a day according to several projects. Otherwise its buttons stop after about a minute. The right one is not locked.

PedalConnect does not open this lock and does not try to get around it. Some projects do, by restarting the controller or by signing in to Zwift in the rider's place: we left that out. Without the left one, a rider has A, B, Y, Z and +, and no button steers by default: they can choose some in the menu.

- `ff 03 …`: the controller asks Zwift to unlock it. It may also send this when it is unlocked, so it proves nothing.
- `ff 05 00 ea 05` and `ff 05 00 fa 05`: it stops.

On either one, `device.notes` tells the rider what to do if the buttons stop. The lock can also close without any message. A locked controller may hide its service: the connection then fails, and the message says why.

## First version

Type `37`, then field 1 for + and field 2 for −, where 0 means pressed. Described by [qdomyos-zwift](https://github.com/cagnulein/qdomyos-zwift) and BikeControl; we have no recorded frame.

## Unknown

- Whether the plain `RideOn` is enough on every firmware. BikeControl sends it alone; clickbridge and zwiftboard add `02 03`, then other messages.
- How long it stays awake. Zwiftboard saw the right one, used alone on Windows, leave about 65 s after its last press. PedalConnect then tries to connect again every 3 to 15 s, and a press should wake it.

## Sources

Facts only; no code was copied from them.

- [clickbridge](https://github.com/semidark/clickbridge) (GPL-3.0): the frames, the lock
- [zwiftboard](https://github.com/thomaschampagne/zwiftboard) (MIT): the repeated presses, the lock, the sleep
- [BikeControl](https://github.com/OpenBikeControl/bikecontrol): the names, the messages of the lock, both versions
