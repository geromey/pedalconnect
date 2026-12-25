# Zwift Play

Each controller is a separate device named `Zwift Play`. It speaks once it has received the text `RideOn`.

| Item | Identifier |
|---|---|
| Service, older firmware (recorded) | `00000001-19ca-4651-86e5-fa29dcdd09d1` |
| Service, recent firmware (not tried on a real one) | `fc82` |
| Buttons, sending, answers | `00000002-19ca-…`, `00000003-19ca-…`, `00000004-19ca-…` |

Older format: type `07`, then protobuf fields where 0 means pressed. Field 1: side (0 right). Fields 2 to 5: Y, Z, A, B or up, left, right, down. Field 6: side button. Field 8: paddle, zigzag, -100 to 100.
Recorded: `07 08 01 10 01 18 01 20 01 28 01 30 01 38 01 40 c8 01 48 00`, left paddle at +100.

Recent format: type `23`. Field 1: button mask, a bit at 0 means pressed. Field 3, repeated: paddle. The field names come from the [zwiftplay](https://github.com/ajchellew/zwiftplay) project.

Used for real on December 25, 2026, version 0.1.0, older format: every button and both paddles answered.
