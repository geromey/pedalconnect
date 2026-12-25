# Wahoo Kickr Bike Shift

Smart bike. Bluetooth name: `KICKR BIKE SHIFT` and four characters. Firmware not recorded.

## Power, cadence, slope

Standard FTMS, service `1826`. Data on `2ad2` with the flags `44 00` (speed, cadence, power), four times per second. Commands on `2ad9`: `00`, `07` and `11 00 00 64 00 32 18` (1% slope) were accepted with `80 <command> 01`.

Unknown: whether the speed it sends is measured or worked out from the slope.

## Buttons

Service `a026ee0d-0a7d-4ab3-97fa-f1500f9feb8b`, characteristic `a026e03c-…`. A 16-bit little-endian mask, then one byte per button named in it; bit 7 set means pressed. `20 00 81`: inner left pressed. `20 00 01`: released.

| Bit | Button | Bit | Button |
|---|---|---|---|
| 0 | Left brake | 6 | Right brake |
| 1 | Top left, front | 7 | Top right, rear |
| 2 | Top left, rear | 8 | Top right, front |
| 3 | Left lever, shift down | 9 | Right lever, shift down |
| 4 | Left lever, shift up | 10 | Right lever, shift up |
| 5 | Inner left | 11 | Inner right |

Bits 3, 4, 9 and 10 come from the frames recorded by [KickrShiftKey](https://github.com/MattW2/KickrShiftKey), not from ours. The library lists them for tests only: they already change the bike's own gears.

## Gear

Same service, `a026e03a-…`. If bit 0 of the first byte is set, bytes 2 to 5 give chainring, sprocket (from 0, easiest first), number of chainrings, number of sprockets. `07 00 01 02 02 0d 00`: large chainring of 2, third sprocket of 13. The brakes also send a message there (`02 00 5a 05`), of unknown meaning.
