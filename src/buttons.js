// What the buttons of the devices do: a press, a long press, and the player's own choices.
const LONG = 600; // ms

/** Actions the library knows; a game adds its own. hold: acts for as long as the button is down. */
export const BUILT_IN = {
  none: { name: 'Nothing' },
  left: { name: 'Steer left', hold: true, control: 'steer' }, right: { name: 'Steer right', hold: true, control: 'steer' },
  brake: { name: 'Brake', hold: true, control: 'brake' },
  gearUp: { name: 'Gear up', control: 'gears' }, gearDown: { name: 'Gear down', control: 'gears' },
};

/** Devices with buttons. usual: what a button does if the game steers, brakes or shifts. free: given to the game's actions, in this order.
 *  The Kickr's gear levers are left out: they already change the bike's own gears. */
export const LAYOUTS = [
  {
    key: 'kickr', title: 'Wahoo Kickr Bike', about: 'The levers always brake.',
    names: { 1: 'Top left, front', 2: 'Top left, rear', 8: 'Top right, front', 7: 'Top right, rear', 5: 'Inner left', 11: 'Inner right' },
    usual: { 5: 'left', 11: 'right' }, fixed: { 0: 'brake', 6: 'brake' }, free: ['1', '2', '8', '7', '5', '11'],
  },
  {
    key: 'play', title: 'Zwift controllers', about: 'The paddles steer when pushed outwards and brake when pulled inwards.',
    names: { 'L.up': 'Left, up', 'L.down': 'Left, down', 'L.left': 'Left, left', 'L.right': 'Left, right', 'L.side': 'Left, side', 'R.Y': 'Right, Y', 'R.Z': 'Right, Z', 'R.A': 'Right, A', 'R.B': 'Right, B', 'R.side': 'Right, side' },
    usual: { 'L.left': 'left', 'L.right': 'right', 'L.up': 'gearUp', 'L.down': 'gearDown' }, fixed: {},
    free: ['R.A', 'R.B', 'R.Y', 'R.Z', 'R.side', 'L.side', 'L.up', 'L.down', 'L.left', 'L.right'],
  },
];

export class Buttons {
  /** actions: the game's, { hop: 'Hop', horn: { name: 'Horn', hold: true, buttons: ['play.L.side'] } }. controls: 'steer', 'brake', 'gears'.
   *  choices(): the player's own, { id: [press, long press] }. hold(action, on) and tap(action) play the game. */
  constructor({ actions = {}, controls = ['steer', 'brake', 'gears'], choices, hold, tap }) {
    Object.assign(this, { controls, choices, hold, tap });
    this.actions = {};
    for (const [key, action] of Object.entries(BUILT_IN)) if (!action.control || controls.includes(action.control)) this.actions[key] = action;
    for (const [key, action] of Object.entries(actions)) {
      if (Object.hasOwn(BUILT_IN, key)) throw new Error(`"${key}" is an action of PedalConnect: choose another name`);
      this.actions[key] = typeof action === 'string' ? { name: action } : { ...action };
    }
    this.fixed = {}; this.defaults = {};
    for (const layout of LAYOUTS) this.share(layout, Object.keys(actions));
    this.down = new Map(); // button -> { at, action held, tap waiting for the release }
  }

  /** Shares the buttons of one device between the game's actions: one press each, then the long presses. */
  share({ key, usual, fixed, free }, own) {
    const known = (action) => Object.hasOwn(this.actions, action);
    const set = (button, i, action) => { (this.defaults[`${key}.${button}`] ??= ['none', 'none'])[i] = action; };
    for (const [button, action] of Object.entries(fixed)) if (known(action)) this.fixed[`${key}.${button}`] = [action, 'none'];
    const taken = new Set(), placed = new Set();
    for (const action of own) for (const id of this.actions[action].buttons ?? []) {
      const button = id.slice(key.length + 1);
      if (id.startsWith(`${key}.`) && free.includes(button) && !taken.has(button)) { set(button, 0, action); taken.add(button); placed.add(action); }
    }
    for (const [button, action] of Object.entries(usual)) if (known(action) && !taken.has(button)) { set(button, 0, action); taken.add(button); }
    const left = own.filter((action) => !placed.has(action)), open = free.filter((button) => !taken.has(button));
    for (const button of open) set(button, 0, left.shift() ?? 'none');
    for (const button of open) { // what is left goes on long presses, never on a button whose press is held
      const i = left.findIndex((action) => !this.actions[action].hold);
      if (i < 0) break;
      if (!this.actions[this.defaults[`${key}.${button}`][0]].hold) set(button, 1, left.splice(i, 1)[0]);
    }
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
      if (was.waiting) this.tap(was.waiting);
      return;
    }
    const [press, long] = this.does(id), q = { at: 0, action: null, waiting: null };
    this.down.set(id, q);
    if (this.actions[press].hold) this.start(q, press);
    else if (press !== 'none') { if (long === 'none') this.tap(press); else q.waiting = press; }
    if (long === 'none') return;
    q.timer = setTimeout(() => {
      q.waiting = null; this.stop(q);
      if (this.actions[long].hold) this.start(q, long); else this.tap(long);
    }, LONG);
  }

  start(q, action) { const first = !this.doing(action); q.action = action; q.at = performance.now(); if (first) this.hold(action, true); }
  stop(q) { const { action } = q; q.action = null; if (action && !this.doing(action)) this.hold(action, false); }
  /** Its device is gone: lets go, without acting. */
  drop(id) { const q = this.down.get(id); if (q) { q.waiting = null; this.set(id, false); } }
}
