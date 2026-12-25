// A ready-made menu: the devices, the resistance and the buttons. A game can use it, or build its own on the same functions.
import { LAYOUTS } from './index.js';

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
.pc-buttons { display: grid; grid-template-columns: minmax(6em, auto) 1fr 1fr; gap: .4em; align-items: center; } .pc-buttons select { width: 100%; min-width: 0; padding: .4em; }
.pc-buttons .pc-down { background: var(--pc-accent); color: #16202b; border-radius: 3px; padding: .1em .4em; margin: 0 -.4em; }
`;
const WHAT = { trainer: 'power, cadence', power: 'power, cadence', heart: 'heart rate', buttons: 'buttons', gear: 'gear' };

/** el('p', { className: 'x' }, 'text', child): text is always text, never HTML */
export function el(tag, props = {}, ...children) { const node = Object.assign(document.createElement(tag), props); node.append(...children.filter((c) => c != null)); return node; }
/** What a device gives, in words */
export function about(device) {
  if (!device.connected) return 'Lost. Trying again…';
  const what = [...new Set([...device.kinds].map((k) => WHAT[k]))].join(', ') || 'unknown device, recorded only';
  return [what[0].toUpperCase() + what.slice(1) + (device.controllable ? ', resistance' : ''), ...device.notes].join('. ');
}

/** Puts the menu in `container`. Returns a function that takes it away. */
export function createPanel(ride, container) {
  if (!document.getElementById('pc-style')) document.head.prepend(el('style', { id: 'pc-style', textContent: STYLE })); // first: the game's own styles win
  const list = el('ul'), message = el('p', { role: 'status' }), add = el('button', { type: 'button', className: 'pc-add', textContent: 'Add a device', onclick: () => ride.add() });
  const feel = el('section'), maps = el('div'), root = el('div', { className: 'pc-panel' }, el('section', {}, el('h3', {}, 'Devices'), list, add, message), feel, maps);
  let shown = '', labels = new Map();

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
  function drawMaps() {
    labels = new Map();
    const choice = (id, i, name) => {
      const does = ride.buttons.does(id), select = el('select', { ariaLabel: `${name}, ${i ? 'long press' : 'press'}`, onchange: () => { const next = [...ride.buttons.does(id)]; next[i] = select.value; ride.bind(id, ...next); } });
      for (const [key, action] of Object.entries(ride.buttons.actions)) select.append(el('option', { value: key, selected: key === does[i] }, action.name));
      return select;
    };
    maps.replaceChildren(...layouts().map((layout) => {
      const rows = Object.entries(layout.names).flatMap(([button, name]) => { const id = `${layout.key}.${button}`, label = el('span', {}, name); labels.set(id, label); return [el('div', {}, label), choice(id, 0, name), choice(id, 1, name)]; });
      const reset = el('button', { type: 'button', textContent: 'Back to the defaults', onclick: () => { for (const button of Object.keys(layout.names)) ride.bind(`${layout.key}.${button}`); drawMaps(); } });
      return el('section', {}, el('h3', {}, layout.title), el('p', {}, layout.about), el('div', { className: 'pc-buttons' }, el('strong', {}, 'Button'), el('strong', {}, 'Press'), el('strong', {}, 'Long press'), ...rows), el('p', {}, reset));
    }));
  }
  const layouts = () => LAYOUTS.filter((l) => ride.devices.some((d) => d.kinds.has('buttons') && (l.key === 'kickr') === d.kinds.has('trainer')));
  function draw() {
    drawDevices();
    const state = `${ride.controllable} ${layouts().map((l) => l.key)} ${ride.devices.some((d) => d.hasGears)}`;
    if (state === shown) return; // a list or a slider in use must stay in place
    shown = state; feel.hidden = !ride.controllable; drawFeel(); drawMaps();
  }
  draw(); container.append(root);
  const off = [ride.on('change', draw), ride.on('button', (id, down) => labels.get(id)?.classList.toggle('pc-down', down))];
  return () => { for (const stop of off) stop(); root.remove(); };
}
