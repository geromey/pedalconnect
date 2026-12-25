# Capture format, version 1

A JSON file, one event per line, made by `Recorder` and read by `readCapture`.

| Field | Content |
|---|---|
| `format`, `version` | `"pedalconnect-capture"`, `1` |
| `library`, `date`, `browser`, `model`, `firmware`, `remarks` | Context, filled in by the Pain Cave |
| `simulated` | `true` if a simulated device took part |
| `devices` | `{ id, name, kinds, bike, services }`. `bike`: a key of `BIKES`, if the bike was recognised or chosen by the rider. Serial numbers are removed from names. `services` only for an unknown device |
| `notes` | `{ t, text, … }`: what the rider was asked to do, and the results |
| `events` | `[seconds, device, channel, bytes in hexadecimal]`, with a fifth element `"sent"` for a command to the device |

Times are in seconds since the start. Standalone cadence samples come from crank turns in CSC Measurement (`2a5b`). They have no watts. Heart rate notifications (`2a37`) and the heart rate field in Indoor Bike Data (`2ad2`) are left out by default, and always by the Pain Cave. The optional notification email is never part of a recording.
