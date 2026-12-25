// A ready-made menu: the devices, the resistance and the buttons. A game can use it, or build its own on the same functions.
import { BUILT_IN, LONG, everyButton, layoutsOf } from './buttons.js';
import { download } from './fit.js';

const STYLE = `
.pc-panel { --pc-ink: #16202b; --pc-soft: #56616d; --pc-line: #d5dbe0; --pc-ground: #fff; --pc-accent: #ffd100; color: var(--pc-ink); background: var(--pc-ground); font: inherit; }
.pc-panel section + section, .pc-panel > div > section { margin-top: 1.5em; padding-top: 1.25em; border-top: 1px solid var(--pc-line); }
.pc-panel h3 { margin: 0 0 .5em; font-size: 1.1em; }
.pc-panel p { margin: .5em 0; color: var(--pc-soft); }
.pc-panel ul { list-style: none; margin: 0 0 .75em; padding: 0; }
.pc-panel li { display: flex; gap: 1em; align-items: center; justify-content: space-between; padding: .5em 0; border-bottom: 1px solid var(--pc-line); }
.pc-panel li small { display: block; color: var(--pc-soft); font-size: .88em; }
.pc-panel button, .pc-panel select, .pc-panel input[type=text] { font: inherit; color: inherit; background: var(--pc-ground); border: 1px solid var(--pc-soft); border-radius: 4px; padding: .4em .8em; min-height: 2.5em; }
.pc-panel button { cursor: pointer; } .pc-panel button:disabled { opacity: .5; cursor: default; }
.pc-panel .pc-add { background: var(--pc-accent); color: #16202b; border-color: #16202b; font-weight: 600; }
.pc-panel :focus-visible { outline: 3px solid #1c63c9; outline-offset: 2px; }
.pc-panel label { display: flex; flex-wrap: wrap; gap: .3em .8em; align-items: center; margin: .6em 0; } .pc-panel input[type=range] { flex: 1 1 8em; min-width: 6em; } .pc-panel input[type=text] { width: 6em; }
.pc-file { display: flex; flex-wrap: wrap; gap: .5em; } .pc-panel [hidden] { display: none; }
.pc-buttons { display: grid; grid-template-columns: minmax(6em, auto) 1fr 1fr; gap: .4em; align-items: center; } .pc-buttons select { width: 100%; min-width: 0; padding: .4em; }
.pc-buttons .pc-fixed { grid-column: 2 / -1; color: var(--pc-soft); padding: .4em 0; }
.pc-buttons .pc-down { background: var(--pc-accent); color: #16202b; border-radius: 3px; padding: .1em .4em; margin: 0 -.4em; }
.pc-panel .pc-action { display: grid; grid-template-columns: minmax(6em, 1fr) minmax(0, 2.2fr) auto; }
.pc-places { display: flex; flex-wrap: wrap; gap: .4em; }
.pc-place { display: inline-flex; align-items: center; gap: .2em; padding: .15em .6em; border: 1px solid var(--pc-line); border-radius: 4px; } .pc-place.pc-down { background: var(--pc-accent); color: #16202b; }
.pc-panel .pc-place button { min-height: 1.8em; padding: 0 .4em; border: 0; background: none; }
.pc-panel .pc-missing { font-weight: 600; } .pc-ask { flex-basis: 100%; display: flex; flex-wrap: wrap; gap: .5em; align-items: center; }
@media (max-width: 30rem) { .pc-panel .pc-action { grid-template-columns: 1fr auto; } .pc-action .pc-places { grid-column: 1 / -1; grid-row: 2; }
  .pc-buttons { grid-template-columns: 1fr 1fr; } .pc-buttons > div { grid-column: 1 / -1; } .pc-buttons > strong:first-child { display: none; } .pc-buttons .pc-fixed { grid-column: 1 / -1; padding: 0 0 .4em; } }
`;
const WHAT = { trainer: 'power, cadence', power: 'power, cadence', csc: 'cadence if crank turns are available', heart: 'heart rate', buttons: 'buttons', gear: 'gear', steering: 'steering' };

/** el('p', { className: 'x' }, 'text', child): text is always text, never HTML */
export function el(tag, props = {}, ...children) { const node = Object.assign(document.createElement(tag), props); node.append(...children.filter((c) => c != null)); return node; }
/** What a device gives, in words */
export function about(device) {
  if (!device.connected) return 'Lost. Trying again…';
  const what = [...new Set([...device.kinds].map((k) => WHAT[k]))].join(', ') || 'unknown device, recorded only';
  return [what[0].toUpperCase() + what.slice(1) + (device.controllable ? ', resistance' : ''), ...device.notes].join('. ');
}

/** Puts the menu in `container`. With a `recorder` from fit.js, it also offers the file of the ride.
 *  While the menu is visible, the buttons do not play: `pause: false` if it always is. Returns a function that takes it away. */
export function createPanel(ride, container, { recorder = null, pause = true } = {}) {
  if (!document.getElementById('pc-style')) document.head.prepend(el('style', { id: 'pc-style', textContent: STYLE })); // first: the game's own styles win
  const list = el('ul'), message = el('p', { role: 'status' }), add = el('button', { type: 'button', className: 'pc-add', textContent: 'Add a device', onclick: () => ride.add() });
  const feel = el('section'), maps = el('div'), hint = el('span', { className: 'pc-missing', role: 'status' }), file = recorder && fileSection(recorder);
  const root = el('div', { className: 'pc-panel' }, el('section', {}, el('h3', {}, 'Devices'), list, add, message), file?.section, feel, maps);
  let felt = '', mapped = '', labels = new Map(); // button -> where it is written
  let asking = null; // the player is choosing a button: { action, id, at, taken }

  function drawDevices() {
    list.replaceChildren(...ride.devices.map((d) => el('li', {}, el('span', {}, d.name, el('small', {}, about(d))), el('button', { type: 'button', textContent: 'Remove', ariaLabel: `Remove ${d.name}`, onclick: () => ride.remove(d) }))));
    add.disabled = ride.adding || !ride.supported;
    message.textContent = !ride.supported ? 'This browser cannot use Bluetooth. Use Chrome or Edge on a computer or an Android phone.' : ride.adding ? 'Pick your device in the browser’s list…' : ride.message || (ride.devices.length ? '' : 'Wake your device up, and close other apps that use it.');
  }
  function drawFeel() {
    const { settings } = ride, own = ride.devices.some((d) => d.kinds.has('trainer') && d.hasGears), value = el('output', {}, `${Math.round(settings.slopeScale * 100)}%`);
    const scale = el('input', { type: 'range', min: 0, max: 100, step: 5, value: settings.slopeScale * 100, oninput: () => { value.textContent = `${scale.value}%`; ride.set({ slopeScale: scale.value / 100 }); } });
    const gears = el('input', { type: 'checkbox', checked: settings.virtualGears, onchange: () => ride.set({ virtualGears: gears.checked }) });
    const real = el('input', { type: 'text', value: settings.realGear, onchange: () => ride.set({ realGear: real.value }) });
    feel.replaceChildren(el('h3', {}, 'Resistance'), el('label', {}, 'How much of the slope you feel', scale, value), ...(own ? [] : [el('label', {}, gears, 'Virtual gears, for a trainer without its own'), el('label', {}, 'Your chain stays on (chainring × sprocket)', real)]));
  }
  const layouts = () => layoutsOf(ride.devices), ownGears = () => ride.devices.some((d) => d.hasGears), { buttons } = ride;
  const visible = () => root.isConnected && (root.checkVisibility?.() ?? root.getClientRects().length > 0);
  const nameOf = (id) => layouts().flatMap(everyButton).find((b) => b.id === id)?.name;
  const label = (id, node) => { labels.set(id, [...(labels.get(id) ?? []), node]); node.classList.toggle('pc-down', ride.devices.some((d) => d.reader.down.has(id))); return node; };
  const small = (textContent, key, onclick, more) => { const node = el('button', { type: 'button', textContent, onclick, ...more }); node.dataset.key = key; return node; };
  /** Changes one of the two things a button does */
  const give = (id, i, action) => { const next = [...buttons.does(id)]; next[i] = action; ride.bind(id, ...next); };
  const ask = (next) => { asking = next; hint.textContent = ''; drawMaps(); };

  /** One line per action: the buttons that do it, and a way to add one by pressing it */
  function actionLine(action) {
    const { name } = buttons.actions[action], places = buttons.placesOf(action, layouts());
    const chips = places.map(({ id, name: button, long, fixed }) => label(id, el('span', { className: 'pc-place' }, button + (long ? ', long press' : ''), fixed ? null : small('×', `remove ${action} ${id} ${long}`, () => give(id, long ? 1 : 0, 'none'), { ariaLabel: `${name}: remove ${button}${long ? ', long press' : ''}` }))));
    if (!places.length) chips.push(el('span', { className: 'pc-missing' }, 'No button'));
    const mine = asking?.action === action;
    if (mine && asking.taken) {
      const { id, long, taken } = asking, slot = long ? 1 : 0;
      chips.push(el('span', { className: 'pc-ask' }, `${nameOf(id)}${long ? ', long press,' : ''} already does “${buttons.actions[taken].name}”.`, small(`Use it for “${name}”`, 'replace', () => { asking = null; give(id, slot, action); }), small('Choose another', 'another', () => ask({ action }))));
    } else if (mine) chips.push(el('span', { className: 'pc-ask' }, 'Press a button on your device. Hold it for a long press.', hint));
    const change = small(mine ? 'Cancel' : 'Add', `add ${action}`, () => ask(mine ? null : { action }), { ariaLabel: mine ? 'Cancel' : `${name}: add a button` });
    return el('li', { className: 'pc-action' }, el('span', {}, name, action.startsWith('gear') && !ride.virtual ? el('small', {}, 'Needs virtual gears') : null), el('span', { className: 'pc-places' }, ...chips), change);
  }

  /** What the player pressed while choosing. The length of the press says which of the two it is. */
  function heard(id, down, device) {
    for (const node of labels.get(id) ?? []) node.classList.toggle('pc-down', down);
    if (!asking || asking.taken) return;
    if (!visible()) { ask(null); return; } // the menu was closed meanwhile
    if (down) { asking.id ??= id; asking.at ??= performance.now(); return; }
    if (asking.id !== id) return;
    const { action, at } = asking, long = performance.now() - at >= LONG, name = nameOf(id);
    if (!device || !name) { ask({ action }); return; } // its device is gone, or the button is unknown
    if (buttons.fixed[id]) { ask({ action }); hint.textContent = `${name} is reserved (${reserved(id)}). Press another one.`; return; }
    const taken = buttons.does(id)[long ? 1 : 0];
    if (taken !== 'none' && taken !== action) ask({ action, id, long, taken });
    else { asking = null; hint.textContent = ''; give(id, long ? 1 : 0, action); drawMaps(); }
  }
  /** What a button that cannot be changed does */
  function reserved(id) {
    const [does] = buttons.fixed[id], layout = layouts().find((l) => id.startsWith(`${l.key}.`));
    return does !== 'none' ? buttons.actions[does].name : (!Object.hasOwn(layout?.fixed ?? {}, id.slice(id.indexOf('.') + 1)) && layout?.keeps) || 'Not used by this game';
  }

  function drawMaps() {
    const focused = root.contains(document.activeElement) ? document.activeElement.dataset.key : null, connected = layouts();
    labels = new Map();
    const choice = (id, i, name) => {
      const does = buttons.does(id), select = el('select', { ariaLabel: `${name}, ${i ? 'long press' : 'press'}`, onchange: () => give(id, i, select.value) });
      select.dataset.key = `${id} ${i}`;
      for (const [key, action] of Object.entries(buttons.actions)) select.append(el('option', { value: key, selected: key === does[i] }, action.name));
      return select;
    };
    const actions = connected.length ? [...buttons.own, ...Object.keys(BUILT_IN).filter((key) => key !== 'none' && key in buttons.actions && !(key.startsWith('gear') && ownGears()))] : [], missing = ride.unplaced;
    const byAction = actions.length && el('section', {}, el('h3', {}, 'Actions'), missing.length ? el('p', { className: 'pc-missing' }, `Without a button: ${missing.map((key) => buttons.actions[key].name).join(', ')}.`) : null, el('ul', {}, ...actions.map(actionLine)));
    const nothing = !connected.length && buttons.own.length && el('section', {}, el('h3', {}, 'Actions'), el('p', {}, 'Connect a controller, or a smart bike with buttons, to choose what each button does.'));
    maps.replaceChildren(...[byAction, nothing].filter(Boolean), ...connected.map((layout) => {
      const rows = everyButton(layout).flatMap(({ id, name }) => [el('div', {}, label(id, el('span', {}, name))), ...(buttons.fixed[id] ? [el('div', { className: 'pc-fixed' }, `${reserved(id)} (reserved)`)] : [choice(id, 0, name), choice(id, 1, name)])]);
      const reset = small('Back to the defaults', `reset ${layout.key}`, () => ride.set({ buttons: Object.fromEntries(Object.entries(ride.settings.buttons).filter(([id]) => !id.startsWith(`${layout.key}.`))) }));
      return el('section', {}, el('h3', {}, layout.title), el('p', {}, layout.about), el('div', { className: 'pc-buttons' }, el('strong', {}, 'Button'), el('strong', {}, 'Press'), el('strong', {}, 'Long press'), ...rows), el('p', {}, reset));
    }));
    if (focused) [...maps.querySelectorAll('[data-key]')].find((node) => node.dataset.key === focused)?.focus(); // the keyboard stays where it was
  }
  function draw() {
    drawDevices();
    const feels = `${ride.controllable} ${ownGears()}`, maps = JSON.stringify([layouts().map((l) => l.key), ride.virtual, ownGears(), ride.settings.buttons]);
    if (feels !== felt) { felt = feels; feel.hidden = !ride.controllable; drawFeel(); } // a list or a slider in use must stay in place
    if (maps !== mapped) { mapped = maps; if (!layouts().length) asking = null; drawMaps(); }
  }
  draw(); container.append(root);
  const off = [ride.on('change', draw), ride.on('button', heard), ...(pause ? [ride.pauseWhile(visible)] : [])];
  return () => { for (const stop of off) stop(); file?.stop(); root.remove(); };
}

/** The ride being recorded, and its file */
function fileSection(recorder) {
  const state = el('p'), save = (file) => { if (file) download(file); draw(); };
  const finish = el('button', { type: 'button', textContent: 'Finish and download', onclick: () => save(recorder.finish()) }), again = el('button', { type: 'button', textContent: 'Download the last ride', onclick: () => save(recorder.lastFile()) });
  const two = (n) => String(n).padStart(2, '0');
  function draw() {
    const s = recorder.duration;
    state.textContent = s ? `${(recorder.distance / 1000).toFixed(2)} km in ${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}` : 'Recording starts with your first pedal stroke.';
    finish.disabled = s < 2; again.hidden = recorder.last.length < 2;
  }
  draw(); const timer = setInterval(draw, 1000);
  const strava = el('a', { href: 'https://www.strava.com/upload/select', target: '_blank', rel: 'noopener', textContent: 'upload it to Strava' });
  return { section: el('section', {}, el('h3', {}, 'Ride file'), state, el('div', { className: 'pc-file' }, finish, again), el('p', {}, 'Download the .fit file, then ', strava, '. It stays on this device until you do.')), stop: () => clearInterval(timer) };
}
