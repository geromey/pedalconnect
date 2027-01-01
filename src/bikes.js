// The smart bikes there are, how each is recognised, and what is known of its buttons. The sources are in devices/smart-bikes.md.

/** What stands behind the reading of a bike's buttons, from the surest to nothing at all. */
export const PROOF = {
  recorded: 'Bytes recorded on a real one',
  published: 'Format published by its maker or by an owner',
  described: 'Format described by another project, not checked',
  channel: 'Channel seen, never a press',
  none: 'No known way to read them',
};

/** name: how the Bluetooth name starts, null if unknown. buttons: on the handlebar, brakes included, null if unknown; read: those a page can read, null if they may be.
 *  service: only this bike has these buttons, which tells it even if its name does not. speaks: { service: layout of its buttons }, where the usual one does not apply.
 *  gears: it shifts by itself. frame: a frame to put on a trainer, which is another device. */
export const BIKES = [
  { key: 'kickr-shift', title: 'Wahoo Kickr Bike Shift', name: 'KICKR BIKE SHIFT', buttons: 12, read: 12, steers: 'Inner buttons', proof: 'recorded', gears: true },
  { key: 'kickr-pro', title: 'Wahoo Kickr Bike Pro', name: 'KICKR BIKE PRO', buttons: 16, read: 16, steers: 'Inner buttons', proof: 'published', gears: true, speaks: { wahoo: 'kickrpro', zwift: 'ride' } },
  { key: 'kickr', title: 'Wahoo Kickr Bike, first and second versions', name: 'KICKR BIKE', buttons: 12, read: 12, steers: 'Inner buttons', proof: 'published', gears: true },
  { key: 'sb20', title: 'Stages SB20', name: 'Stages Bike', service: 'stages', buttons: 12, read: 6, steers: 'Third button of each side', proof: 'recorded', gears: true, note: 'Two hidden buttons per side repeat the first two. The brakes send nothing.' },
  { key: 'sb200', title: 'Stages SB200', name: null, service: 'open', buttons: 16, read: 16, steers: 'Buttons set to steer in the Stages app', proof: 'published', gears: true, note: 'It sends actions, not buttons: the rider sets each one in the Stages app.' },
  { key: 'tacx', title: 'Tacx Neo Bike Smart and Plus', name: ['Tacx Neo Bike', 'TACX NEO BIKE', 'Tacx NEO Bike', 'NEO Bike', 'Neo Bike'], service: 'tacx', buttons: 8, read: 2, steers: 'Inner buttons', proof: 'recorded', gears: true, note: 'Firmware 4.5.0 or later on the Smart. The shift buttons only show as a change of gear. The brakes send nothing.' },
  { key: 'ride', title: 'Zwift Ride', name: ['Zwift Ride', 'Zwift SF2'], buttons: 18, read: 18, steers: 'Paddles', proof: 'published', frame: true, speaks: { zwift: 'ride' }, note: 'A frame: connect its trainer too. The second version stays silent until Zwift has unlocked it.' },
  { key: 'square', title: 'Elite Square', name: 'SQUARE', service: 'elite', frame: true, buttons: 20, read: 20, steers: 'X and circle', proof: 'published', speaks: { elite: 'square', zwift: 'ride' }, note: 'A frame: connect its trainer too.' },
  { key: 'muov', title: 'Muov', name: 'MUOV', buttons: 16, read: null, steers: 'By leaning, format unknown', proof: 'channel', gears: true, speaks: { zwift: 'ride' }, note: 'It has the channel of the Zwift controllers, so its buttons are read like theirs. This is an assumption: which button sends what is unknown.' },
  { key: 't7', title: 'Cycplus T7', name: ['T7H-L', 'T7H-R'], buttons: null, read: 8, steers: 'Arrows', proof: 'published', speaks: { serial: 't7' }, note: 'Each shifter is a device of its own, and must first be unpaired from the bike in the Cycplus app.' },
  { key: 'click', title: 'Zwift Click v2', name: 'Zwift Click', buttons: 10, read: 10, steers: 'Left and right arrows', proof: 'recorded', speaks: { zwift: 'click' }, note: 'These are two devices: add both. Zwift locks the left one: connect it in the Zwift app about once a day, then close Zwift. The first Click has the same name, and only + and −: its format comes from another project.' },
  { key: 'wattbike', title: 'Wattbike Atom, AtomX and Proton', name: 'Wattbike', buttons: 6, read: 0, steers: null, proof: 'none', gears: true, note: 'Only the gear is known to be sent, by the first Atom.' },
  { key: 'zbike', title: 'Zycle ZBike', name: ['ZycleZBike', 'ZBike'], buttons: null, read: 0, steers: null, proof: 'none', gears: true },
  { key: 'technogym', title: 'Technogym Ride', name: null, buttons: null, read: 0, steers: null, proof: 'none', gears: true, note: 'It does not steer in any app.' },
  { key: 'truebike', title: 'TrueKinetix TrueBike', name: null, buttons: null, read: 0, steers: null, proof: 'none', gears: true, note: 'Four shift buttons, two brake levers and a keypad. The levers steer in Zwift; the format is not published.' },
  { key: 'bkool', title: 'Bkool Smart Bike', name: null, buttons: null, read: 0, steers: null, proof: 'none', gears: true },
].map((bike) => ({ note: '', speaks: {}, gears: false, frame: false, ...bike, names: [bike.name ?? []].flat() }));

/** The bike with this key, or null */
export const bikeOf = (key) => BIKES.find((bike) => bike.key === key) ?? null;

/** Recognises a bike by its Bluetooth name, or gives null. The longest match wins: "KICKR BIKE SHIFT" before "KICKR BIKE". */
export function findBike(name) {
  const text = name.toLowerCase();
  let best = null, length = 0;
  for (const bike of BIKES) for (const start of bike.names) if (start.length > length && text.startsWith(start.toLowerCase())) { best = bike; length = start.length; }
  return best;
}

const USUAL = { wahoo: 'kickr', zwift: 'play', stages: 'stages', elite: 'square', tacx: 'tacx', open: 'open', serial: 't7' };
/** Which buttons a service speaks of, on this bike or on an unknown device */
export const layoutOf = (service, bike) => bike?.speaks[service] ?? USUAL[service];
