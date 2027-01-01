// The rider's figures along the top of the game, as e-cycling platforms show them: one board, always centred, as wide as what is measured.
import { el } from './panel.js';

const STYLE = `
.pc-overlay { container-type: inline-size; position: absolute; inset: 0 0 auto; pointer-events: none; }
:where(:has(> .pc-overlay)) { position: relative; } /* the game's own position wins */
.pc-overlay [hidden], .pc-overlay[hidden] { display: none !important; }
.pc-board { display: flex; width: fit-content; margin: .8em auto 0; overflow: hidden; border-radius: 1em; background: linear-gradient(#1b2730db, #0a1015db); box-shadow: inset 0 0 0 1px #ffffff24, 0 .3em 1.4em #00000047; color: #fff; font: 700 clamp(9px, 1.6cqw, 28px)/1 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pc-row { display: contents; }
.pc-cell { position: relative; display: flex; flex: 1 0 auto; align-items: flex-end; justify-content: center; gap: .9em; margin-left: -1px; padding: .8em 1em .75em; background: linear-gradient(#fff0, #ffffff40 30% 70%, #fff0) left / 1px 100% no-repeat; } /* the board hides the line of the first cell, whichever it is */
.pc-heart { order: 1; } .pc-rpm { order: 2; } .pc-watts { order: 3; } .pc-speed { order: 4; } .pc-slope { order: 5; } .pc-ride { order: 6; } .pc-gear { order: 7; }
.pc-figure { position: relative; text-align: center; } .pc-figure b { display: block; min-width: 3ch; font-size: 2em; letter-spacing: -.02em; } .pc-figure small { display: block; margin-top: .5em; font-size: .78em; font-weight: 600; letter-spacing: .03em; color: #b9c5cc; }
.pc-watts b, .pc-speed b { font-size: 3em; } .pc-watts b { color: #ffd54d; } .pc-speed b { min-width: 4ch; } .pc-heart small { color: #ff8f8f; }
.pc-slope b { min-width: 5.2ch; } .pc-slope small { color: #fff; text-shadow: 0 0 .3em #0a1015; } .pc-slope::before { content: ''; position: absolute; inset: 0 0 0 1px; background: linear-gradient(var(--pc-road), color-mix(in srgb, var(--pc-road) 55%, #0000)); opacity: .75; clip-path: polygon(0 var(--pc-left), 100% var(--pc-right), 100% 100%, 0 100%); transition: clip-path .25s linear; } /* the road, as steep as it feels */
.pc-lines { display: flex; flex-direction: column; align-self: stretch; justify-content: space-evenly; gap: .5em; } .pc-ride .pc-figure { display: flex; gap: .4em; align-items: baseline; } .pc-ride b { flex: 1; min-width: 4.5ch; font-size: 1.45em; text-align: right; } .pc-ride small { min-width: 2.3em; margin: 0; text-align: left; }
.pc-bars { display: flex; gap: .14em; align-items: flex-end; height: 2.9em; } .pc-bars i { width: .3em; border-radius: .15em; background: #ffffff42; } .pc-bars .pc-on { background: #ffd54d; box-shadow: 0 0 .5em #ffd54d80; } .pc-bars .pc-last { margin-right: .4em; } .pc-bars.pc-many { gap: .1em; } .pc-bars.pc-many i { width: .2em; }
@container (max-width: 40rem) { /* a phone: watts, speed and slope first, the rest below */
  .pc-board { flex-direction: column; font-size: clamp(9px, 3.3cqw, 15px); } .pc-row { display: flex; } .pc-main { order: -1; }
  .pc-row + .pc-row { margin-top: -1px; border-top: 1px solid #ffffff26; } .pc-cell { padding: .65em .85em .6em; } .pc-bars { display: none; }
}
@media (prefers-reduced-motion: reduce) { .pc-slope::before { transition: none; } }
`;
const UNITS = { metric: { speed: 'km/h', perSpeed: 3.6, distance: 'km', perDistance: 1 / 1000 }, imperial: { speed: 'mph', perSpeed: 2.23694, distance: 'miles', perDistance: 1 / 1609.344 } };
const EVERY = 250; // ms between two updates: faster cannot be read

const clock = (time) => { const s = Math.floor(time); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n, i) => (i ? String(n).padStart(2, '0') : n)).join(':').replace(/^0:/, ''); };
function gearText({ virtual, number, front, rear, frontTeeth, rearTeeth }) {
  if (virtual) return `${number}`;
  return frontTeeth || rearTeeth ? `${frontTeeth ?? '?'}–${rearTeeth ?? '?'}` : `${front}–${rear}`;
}

/** The texts of the overlay, for a game that draws its own: { heart, rpm, watts, speed, slope, distance, time, gear }. Without what nothing measures, or what the game does not give. */
export function figures(ride, { speed, distance, time, slope } = {}, units = 'metric') {
  const { watts, cadence, heartRate, gear } = ride.read(), has = (...kinds) => ride.devices.some((d) => kinds.some((kind) => d.kinds.has(kind))), unit = UNITS[units];
  return Object.fromEntries(Object.entries({
    heart: has('heart') ? `${heartRate ?? '--'}` : undefined, // the strap is there, but says nothing
    rpm: cadence === null ? undefined : `${Math.round(cadence)}`,
    watts: has('trainer', 'power') ? `${Math.round(watts)}` : undefined,
    speed: speed === undefined ? undefined : (Math.max(0, speed) * unit.perSpeed).toFixed(1),
    slope: slope === undefined ? undefined : `${Math.round(slope * 10) / 10 || 0}`.replace('-', '−').replace(/^[^.]*$/, '$&.0') + '%', // never -0
    distance: distance === undefined ? undefined : (distance * unit.perDistance).toFixed(2),
    time: time === undefined ? undefined : clock(time),
    gear: gear ? gearText(gear) : undefined,
  }).filter(([, text]) => text !== undefined));
}

/** The gears as bars, { height in percent, on, last }: chainrings from small to large, then sprockets from large to small. Virtual gears go up. Empty for a bike that says its teeth. */
export function gearBars(gear) {
  if (!gear || gear.frontTeeth || gear.rearTeeth) return [];
  const { virtual, fronts = 0, front, rears = gear.count, rear = gear.number } = gear, list = (count, bar) => Array.from({ length: count }, (_, i) => bar(i + 1));
  return [
    ...list(fronts, (i) => ({ height: 55 + (45 * i) / fronts, on: i === front, last: i === fronts })),
    ...list(rears, (i) => { const along = (65 * (i - 1)) / Math.max(1, rears - 1); return { height: virtual ? 35 + along : 100 - along, on: i === rear, last: false }; }),
  ];
}

/** The road under the rider's feet: how far down it is on each side, in percent of the cell, and its colour, from blue (down) to red (a wall) */
function road(slope) {
  const tilt = 22 * Math.max(-1, Math.min(1, slope / 12)), color = [[-0.5, '#3f9dff'], [0.5, '#8ea3ae'], [3, '#3fc26b'], [6, '#f2b50c'], [9, '#ff8a2b']].find(([to]) => slope < to)?.[1] ?? '#f5443b';
  return { left: `${72 + tilt}%`, right: `${72 - tilt}%`, color };
}

/** A figure that needed more room keeps it: going from the 9th to the 10th sprocket and back must not move the board each time */
function keepWidth(value) { value.style.minWidth = ''; value.style.minWidth = `${Math.ceil((value.getBoundingClientRect().width / parseFloat(getComputedStyle(value).fontSize)) * 100) / 100}em`; }

/** Puts the overlay along the top of `container`, the element that holds the game. It is only there while a device is connected.
 *  labels: { gear: 'rapport' } changes the words under the figures. Returns { update({ speed, slope, distance, time }), show(on), remove() }. */
export function createOverlay(ride, container, { units = 'metric', labels = {} } = {}) {
  if (!Object.hasOwn(UNITS, units)) throw new TypeError(`units: ${Object.keys(UNITS).join(' or ')}`);
  if (!document.getElementById('pc-overlay-style')) document.head.prepend(el('style', { id: 'pc-overlay-style', textContent: STYLE })); // first: the game's own styles win
  const values = {}, figure = (name, unit) => el('div', { className: 'pc-figure' }, values[name] = el('b'), ' ', el('small', {}, labels[name] ?? unit)), cell = (name, ...content) => el('div', { className: `pc-cell pc-${name}` }, ...content);
  const bars = el('div', { ariaHidden: 'true' }), lines = el('div', { className: 'pc-lines' }, figure('distance', UNITS[units].distance), figure('time', 'time'));
  const main = el('div', { className: 'pc-row pc-main' }, cell('watts', figure('watts', 'W')), cell('speed', figure('speed', UNITS[units].speed)), cell('slope', figure('slope', 'slope')));
  const more = el('div', { className: 'pc-row' }, cell('heart', figure('heart', '♥ bpm')), cell('rpm', figure('rpm', 'rpm')), cell('ride', lines), cell('gear', figure('gear', 'gear'), bars));
  const board = el('div', { className: 'pc-board' }, main, more), root = el('div', { className: 'pc-overlay', hidden: true }, board), parts = [lines, ...main.children, ...more.children, main, more, board]; // the smallest first
  const longest = {}; // the most characters each figure has had
  let wanted = true, next = 0, drawn = '';
  container.append(root);

  return {
    /** Call it on every frame. speed in m/s, slope in percent, distance in metres, time in seconds: leave out what the game does not have. */
    update(game) {
      const now = performance.now(), on = wanted && ride.devices.length > 0;
      if (on === root.hidden) { root.hidden = !on; next = 0; }
      if (!on || now < next) return;
      next = now + EVERY;
      const texts = figures(ride, game, units), { gear } = ride;
      for (const [name, value] of Object.entries(values)) { const text = texts[name] ?? ''; if (value.textContent !== text) value.textContent = text; value.parentElement.hidden = !text; }
      for (const part of parts) part.hidden = [...part.children].every((child) => child.hidden || child === bars);
      if (texts.slope) { const { left, right, color } = road(game.slope), { style } = main.lastChild; style.setProperty('--pc-left', left); style.setProperty('--pc-right', right); style.setProperty('--pc-road', color); }
      for (const [name, text] of Object.entries(texts)) if (text.length > (longest[name] ?? 0)) { longest[name] = text.length; keepWidth(values[name]); }
      const shape = JSON.stringify(gear);
      if (shape === drawn) return;
      drawn = shape;
      bars.replaceChildren(...gearBars(gear).map(({ height, on, last }) => { const bar = el('i', { className: `${on ? 'pc-on' : ''} ${last ? 'pc-last' : ''}` }); bar.style.height = `${height}%`; return bar; }));
      bars.className = `pc-bars ${bars.children.length > 18 ? 'pc-many' : ''}`; bars.hidden = !bars.children.length;
    },
    /** For a setting of the player: show(false) takes it off the screen. */
    show(on) { wanted = on; if (!on) root.hidden = true; },
    remove() { root.remove(); },
  };
}
