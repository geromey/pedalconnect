// What the buttons of the devices do: a press, a long press, and the player's own choices.
export const LONG = 600; // ms

/** Actions the library knows; a game adds its own. hold: acts for as long as the button is down. */
export const BUILT_IN = {
  none: { name: 'Nothing' },
  left: { name: 'Steer left', hold: true, control: 'steer' }, right: { name: 'Steer right', hold: true, control: 'steer' },
  brake: { name: 'Brake', hold: true, control: 'brake' },
  gearUp: { name: 'Gear up', control: 'gears' }, gearDown: { name: 'Gear down', control: 'gears' },
};

/** Actions many games have, by the name the game gives them. They have the same place in every game; the first defaults come from WattHattan. */
export const COMMON = { jump: 'jump', hop: 'jump', bell: 'bell', horn: 'bell', view: 'view', map: 'map', lookUp: 'lookUp', lookDown: 'lookDown' };

/** Devices with buttons. usual: what a button does if the game steers, brakes or shifts. fixed: cannot be changed. free: given to the game's actions, in this order.
 *  places: where the COMMON actions go. again: buttons still without an action do the same as another one, { button: the other }.
 *  others: buttons a game cannot use; a lever that already changes the bike's own gears is one of them. keeps: what these do. paddles: it also has two.
 *  order: from the top of the list down, the same for both hands. Needed where buttons are numbers: an object sorts those by itself. */
const KICKR = { 0: 'Left brake', 6: 'Right brake', 4: 'Left lever, shift up', 3: 'Left lever, shift down', 10: 'Right lever, shift up', 9: 'Right lever, shift down' };
const PAD = { 'L.up': 'Left, up', 'L.down': 'Left, down', 'L.left': 'Left, left', 'L.right': 'Left, right' }, LETTERS = { 'R.Y': 'Right, Y', 'R.Z': 'Right, Z', 'R.A': 'Right, A', 'R.B': 'Right, B' };
export const LAYOUTS = [
  {
    key: 'kickr', title: 'Wahoo Kickr Bike', about: 'The levers always brake.',
    names: { 1: 'Top left, front', 2: 'Top left, rear', 8: 'Top right, front', 7: 'Top right, rear', 5: 'Inner left', 11: 'Inner right' }, others: KICKR, order: [0, 1, 2, 3, 4, 5, 6, 8, 7, 9, 10, 11],
    usual: { 5: 'left', 11: 'right' }, fixed: { 0: 'brake', 6: 'brake' }, free: ['1', '2', '8', '7', '5', '11'],
    places: { jump: '1', bell: '2', lookUp: '8', lookDown: '7' }, keeps: 'Shifts the bike’s own gears',
  },
  {
    key: 'kickrpro', title: 'Wahoo Kickr Bike Pro', about: 'The levers always brake.',
    names: { 1: 'Left, up', 2: 'Left, down', 12: 'Left, left', 13: 'Left, right', 7: 'Right, Y', 14: 'Right, Z', 15: 'Right, A', 8: 'Right, B', 5: 'Inner left', 11: 'Inner right' }, others: KICKR, order: [0, 1, 2, 12, 13, 3, 4, 5, 6, 7, 14, 15, 8, 9, 10, 11],
    usual: { 5: 'left', 11: 'right' }, fixed: { 0: 'brake', 6: 'brake' }, free: ['15', '8', '7', '14', '1', '2', '12', '13', '5', '11'],
    places: { jump: '15', map: '8', view: '7', bell: '14', lookUp: '1', lookDown: '2' }, keeps: 'Shifts the bike’s own gears',
  },
  {
    key: 'stages', title: 'Stages SB20', about: 'The other buttons change the bike’s own gears.',
    names: { 2: 'Left, third button', 5: 'Right, third button' }, others: { 0: 'Left, up', 1: 'Left, down', 3: 'Right, up', 4: 'Right, down' },
    usual: { 2: 'left', 5: 'right' }, fixed: {}, free: ['2', '5'], keeps: 'Shifts the bike’s own gears',
  },
  {
    key: 'tacx', title: 'Tacx Neo Bike', about: 'The shift buttons change the bike’s own gears.',
    names: { left: 'Inner left', right: 'Inner right' }, usual: { left: 'left', right: 'right' }, fixed: {}, free: ['left', 'right'],
  },
  {
    key: 'square', title: 'Elite Square', about: 'The levers always brake.',
    names: { 9: 'Left, up', 11: 'Left, down', 8: 'Left, left', 10: 'Left, right', 13: 'Left, X', 12: 'Left, square', 15: 'Left, inner button', 1: 'Left lever, 1', 0: 'Left lever, 2', 25: 'Right, Y', 26: 'Right, Z', 24: 'Right, A', 27: 'Right, B', 29: 'Right, circle', 28: 'Right, triangle', 31: 'Right, inner button', 17: 'Right lever, 1', 16: 'Right lever, 2' },
    others: { 14: 'Left brake', 30: 'Right brake' }, order: [14, 9, 11, 8, 10, 13, 12, 15, 1, 0, 30, 25, 26, 24, 27, 29, 28, 31, 17, 16],
    usual: { 13: 'left', 29: 'right', 17: 'gearUp', 16: 'gearDown', 1: 'gearUp', 0: 'gearDown' }, fixed: { 14: 'brake', 30: 'brake' },
    free: ['24', '27', '25', '26', '28', '12', '9', '11', '8', '10', '15', '31', '1', '0', '17', '16', '13', '29'],
    places: { jump: '24', map: '27', view: '25', bell: '26', lookUp: '9', lookDown: '11' }, again: { 31: '24', 15: '26' },
  },
  {
    key: 't7', title: 'Cycplus T7', about: 'Its shifters no longer change the bike’s gears while they are connected here.',
    names: { 'L.0': 'Left, shift up', 'L.1': 'Left, shift down', 'L.3': 'Left, rear arrow', 'L.4': 'Left, front arrow', 'R.0': 'Right, shift up', 'R.1': 'Right, shift down', 'R.3': 'Right, rear arrow', 'R.4': 'Right, front arrow' },
    usual: { 'L.3': 'left', 'R.3': 'right', 'R.0': 'gearUp', 'R.1': 'gearDown' }, fixed: {}, free: ['R.4', 'L.4', 'L.0', 'L.1', 'R.3', 'L.3', 'R.0', 'R.1'],
    places: { jump: 'R.4', bell: 'L.4', lookUp: 'L.0', lookDown: 'L.1' },
  },
  {
    key: 'open', title: 'OpenBikeControl, such as the Stages SB200', about: 'The bike sends actions. Set which button sends which in the app of its maker.',
    names: { 24: 'Steer left', 25: 'Steer right', 16: 'Up', 17: 'Down', 18: 'Left', 19: 'Right', 20: 'Select', 21: 'Back', 22: 'Menu', 23: 'Home', 1: 'Shift up', 2: 'Shift down' }, others: { 26: 'Brake' },
    usual: { 24: 'left', 25: 'right', 1: 'gearUp', 2: 'gearDown' }, fixed: {}, free: ['20', '21', '16', '17', '22', '23', '18', '19', '24', '25', '1', '2'],
    places: { jump: '20', lookUp: '16', lookDown: '17' }, keeps: 'Brake',
  },
  {
    key: 'play', title: 'Zwift controllers', about: 'The paddles steer when pushed outwards and brake when pulled inwards.', paddles: true,
    names: { ...PAD, 'L.side': 'Left, side', ...LETTERS, 'R.side': 'Right, side' },
    usual: { 'L.left': 'left', 'L.right': 'right', 'L.up': 'gearUp', 'L.down': 'gearDown' }, fixed: {},
    free: ['R.A', 'R.B', 'R.Y', 'R.Z', 'R.side', 'L.side', 'L.up', 'L.down', 'L.left', 'L.right'],
    places: { jump: 'R.A', map: 'R.B', view: 'R.Y', bell: 'R.Z', lookUp: 'L.up', lookDown: 'L.down' }, again: { 'R.side': 'R.A', 'L.side': 'R.Z' },
  },
  {
    key: 'ride', title: 'Zwift Ride and bikes that speak like it', about: 'The paddles steer when pushed outwards and brake when pulled inwards.', paddles: true,
    names: { ...PAD, 'L.side': 'Left, shift 1', 'L.side2': 'Left, shift 2', 'L.side3': 'Left, third shift button', ...LETTERS, 'R.side': 'Right, shift 1', 'R.side2': 'Right, shift 2', 'R.side3': 'Right, third shift button' },
    others: { 'L.power': 'Left, on and off', 'R.power': 'Right, on and off' },
    usual: { 'L.left': 'left', 'L.right': 'right', 'R.side': 'gearUp', 'R.side2': 'gearUp', 'L.side': 'gearDown', 'L.side2': 'gearDown' }, fixed: {},
    free: ['R.A', 'R.B', 'R.Y', 'R.Z', 'L.up', 'L.down', 'R.side3', 'L.side3', 'L.left', 'L.right', 'R.side', 'R.side2', 'L.side', 'L.side2'],
    places: { jump: 'R.A', map: 'R.B', view: 'R.Y', bell: 'R.Z', lookUp: 'L.up', lookDown: 'L.down' }, again: { 'R.side3': 'R.A', 'L.side3': 'R.Z' }, keeps: 'Turns the controller on and off',
  },
  {
    key: 'click', title: 'Zwift Click', about: 'The arrows are on the left controller, the letters on the right one.',
    names: { ...PAD, 'L.side': 'Left, −', ...LETTERS, 'R.side': 'Right, +' },
    usual: { 'L.left': 'left', 'L.right': 'right', 'R.side': 'gearUp', 'L.side': 'gearDown' }, fixed: {},
    free: ['R.A', 'R.B', 'R.Y', 'R.Z', 'L.up', 'L.down', 'L.left', 'L.right', 'R.side', 'L.side'],
    places: { jump: 'R.A', map: 'R.B', view: 'R.Y', bell: 'R.Z', lookUp: 'L.up', lookDown: 'L.down' },
  },
];

/** The layouts of the devices connected now, each once */
export const layoutsOf = (devices) => LAYOUTS.filter((l) => devices.some((d) => d.layouts.includes(l.key)));

/** The buttons of `names`, in the order of the layout -> [[button, name]] */
export const inOrder = ({ order }, names) => (order ? order.filter((button) => button in names).map((button) => [String(button), names[button]]) : Object.entries(names));

const PADDLE_DOES = { 'paddle.L.-1': 'left', 'paddle.L.1': 'brake', 'paddle.R.1': 'right', 'paddle.R.-1': 'brake' }; // read as an amount, in Ride.read()
export const PADDLES = [['L', -1, 'Left paddle, outwards'], ['L', 1, 'Left paddle, inwards'], ['R', 1, 'Right paddle, outwards'], ['R', -1, 'Right paddle, inwards']];
/** Every button of a layout, for a test -> [{ id, name, side: 'left', 'right' or '' }]. Paddles are named 'paddle.L.-1'. */
export function everyButton(layout) {
  const { key, names, others = {}, paddles } = layout, list = inOrder(layout, { ...names, ...others }).map(([button, name]) => [`${key}.${button}`, name]);
  if (paddles) list.push(...PADDLES.map(([side, way, name]) => [`paddle.${side}.${way}`, name]));
  return list.map(([id, name]) => ({ id, name, side: key === 'open' ? '' : /left/i.test(name) && !/^right/i.test(name) ? 'left' : 'right' }));
}

export class Buttons {
  /** actions: the game's, { hop: 'Hop', horn: { name: 'Horn', hold: true, buttons: ['play.L.side'] } }. controls: 'steer', 'brake', 'gears'.
   *  choices(): the player's own, { id: [press, long press] }. paused(): the buttons are being set, the game must not hear them. hold(action, on) and tap(action) play the game. */
  constructor({ actions = {}, controls = ['steer', 'brake', 'gears'], choices, paused = () => false, hold, tap }) {
    Object.assign(this, { controls, choices, paused, hold, tap });
    this.actions = {};
    for (const [key, action] of Object.entries(BUILT_IN)) if (!action.control || controls.includes(action.control)) this.actions[key] = action;
    for (const [key, action] of Object.entries(actions)) {
      if (Object.hasOwn(BUILT_IN, key)) throw new Error(`"${key}" is an action of PedalConnect: choose another name`);
      this.actions[key] = typeof action === 'string' ? { name: action } : { ...action };
    }
    this.fixed = {}; this.defaults = {};
    this.own = Object.keys(actions);
    for (const layout of LAYOUTS) this.share(layout, this.own);
    for (const [id, action] of Object.entries(PADDLE_DOES)) this.fixed[id] = [Object.hasOwn(this.actions, action) ? action : 'none', 'none'];
    this.down = new Map(); // button -> { at, action held, tap waiting for the release }
  }

  /** Shares the buttons of one device between the game's actions: one press each, then the long presses. */
  share({ key, usual, fixed, free, others = {}, places = {}, again = {} }, own) {
    const known = (action) => Object.hasOwn(this.actions, action), left = new Set(own), does = {}; // button -> [press, long press]
    const press = (button, action) => { does[button] = [action, 'none']; left.delete(action); };
    for (const button of Object.keys(others)) this.fixed[`${key}.${button}`] = [known(fixed[button]) ? fixed[button] : 'none', 'none'];
    for (const action of own) for (const id of this.actions[action].buttons ?? []) { // 1. what the game asked for
      const button = id.slice(key.length + 1);
      if (id.startsWith(`${key}.`) && free.includes(button) && !does[button]) press(button, action);
    }
    for (const [button, action] of Object.entries(usual)) if (known(action) && !does[button]) press(button, action); // 2. steering, gears
    for (const action of [...left]) { // 3. the common actions, on a long press if the button steers or shifts
      const button = Object.hasOwn(COMMON, action) ? places[COMMON[action]] : undefined, taken = does[button];
      if (button && !taken) press(button, action);
      else if (taken && BUILT_IN[taken[0]] && !this.actions[taken[0]].hold && taken[1] === 'none') { taken[1] = action; left.delete(action); }
    }
    for (const button of free) if (!does[button] && left.size) press(button, [...left][0]); // 4. the others, in the game's order
    // 5. Long presses. They delay the press of their button, so the main action is the last to get one, after the gears. Never on a held action.
    const main = own.find((action) => COMMON[action] === 'jump') ?? own[0], rank = ([action]) => (action === main ? -2 : own.indexOf(action));
    const slots = Object.values(does).filter(([action, long]) => long === 'none' && !this.actions[action].hold).sort((a, b) => rank(b) - rank(a));
    for (const slot of slots) if (left.size) { const [action] = left; slot[1] = action; left.delete(action); }
    for (const [button, other] of Object.entries(again)) if (!does[button] && does[other]) does[button] = [does[other][0], 'none'];
    for (const [button, both] of Object.entries(does)) this.defaults[`${key}.${button}`] = both;
  }

  /** Where an action is on these layouts -> [{ id, name, long, fixed }] */
  placesOf(action, layouts) {
    return layouts.flatMap(everyButton).flatMap(({ id, name }) => this.does(id).flatMap((does, i) => (does === action ? [{ id, name, long: i === 1, fixed: !!this.fixed[id] }] : [])));
  }

  /** [press, long press] of a button */
  does(id) {
    if (this.fixed[id]) return this.fixed[id];
    const own = this.choices()[id];
    return [0, 1].map((i) => (Object.hasOwn(this.actions, own?.[i] ?? '') ? own[i] : this.defaults[id]?.[i] ?? 'none'));
  }

  doing(action) { return [...this.down.values()].some((q) => q.action === action); }

  /** How far a held action has got: buttons are on or off, so it grows from `from` to 1 over `seconds`. */
  level(action, from, seconds) {
    const now = performance.now();
    return Math.max(0, ...[...this.down.values()].map((q) => (q.action === action ? Math.min(1, from + ((1 - from) * (now - q.at)) / 1000 / seconds) : 0)));
  }

  /** One button goes down or up. Without a long press it acts at once; otherwise a single action waits for the release, to tell the two apart. */
  set(id, on) {
    const was = this.down.get(id);
    if (on === !!was) return;
    if (!on) {
      clearTimeout(was.timer); this.down.delete(id); this.stop(was);
      if (was.waiting && !this.paused()) this.tap(was.waiting);
      return;
    }
    if (this.paused()) return;
    const [press, long] = this.does(id), q = { at: 0, action: null, waiting: null };
    this.down.set(id, q);
    if (this.actions[press].hold) this.start(q, press);
    else if (press !== 'none') { if (long === 'none') this.tap(press); else q.waiting = press; }
    if (long === 'none') return;
    q.timer = setTimeout(() => {
      q.waiting = null; this.stop(q);
      if (this.paused()) return;
      if (this.actions[long].hold) this.start(q, long); else this.tap(long);
    }, LONG);
  }

  start(q, action) { const first = !this.doing(action); q.action = action; q.at = performance.now(); if (first) this.hold(action, true); }
  stop(q) { const { action } = q; q.action = null; if (action && !this.doing(action)) this.hold(action, false); }
  /** Its device is gone: lets go, without acting. */
  drop(id) { const q = this.down.get(id); if (q) { q.waiting = null; this.set(id, false); } }
}
