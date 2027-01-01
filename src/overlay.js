// The rider's figures along the top of the game, as e-cycling platforms show them: the watts in the middle, and the game visible behind.
import { el } from './panel.js';

const STYLE = `
.pc-overlay { container-type: inline-size; position: absolute; inset: 0 0 auto; pointer-events: none; }
:where(:has(> .pc-overlay)) { position: relative; } /* the game's own position wins */
.pc-overlay [hidden], .pc-overlay[hidden] { display: none !important; }
.pc-board { --pc-light: #ffffffa6; --pc-dark: #10181f99; --pc-ink: #1d2731; display: flex; flex-direction: column; align-items: center; gap: .3em; margin: .8em auto 0; color: #fff; font: italic 700 clamp(9px, 1.6cqw, 28px)/1 'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif; font-variant-numeric: tabular-nums; white-space: nowrap; }
.pc-plate { position: relative; display: flex; align-items: center; justify-content: center; } .pc-plate > * { position: relative; }
.pc-plate::before { content: ''; position: absolute; inset: 0; background: var(--pc-dark); } /* apart, to lean without its figures */
.pc-full { display: grid; grid-template-columns: 1fr auto 1fr; } /* two equal sides keep the middle in the middle */
.pc-figure, .pc-pair { display: flex; align-items: center; justify-content: center; gap: .35em; } .pc-figure b { min-width: 3ch; text-align: center; letter-spacing: -.02em; } .pc-plate small { font-size: .85em; font-weight: 500; }
.pc-overlay svg { flex: none; width: 1.9em; height: 1.9em; overflow: visible; fill: none; stroke: currentColor; stroke-linejoin: round; } .pc-overlay .pc-solid { fill: currentColor; stroke: none; }
.pc-top { gap: 1.1em; min-height: 3.9em; box-sizing: border-box; padding: .45em 1.5em; color: var(--pc-ink); } .pc-top::before { border-radius: .95em; background: var(--pc-light); box-shadow: 0 .2em 1em #0000002e; transform: perspective(12em) rotateX(-9deg); } .pc-pair { gap: .8em; }
.pc-heart b, .pc-rpm b { font-size: 2em; font-weight: 600; text-align: left; } .pc-heart svg { color: #d9232b; } .pc-watts b { font-size: 3em; font-weight: 900; } .pc-watts svg { box-sizing: border-box; width: 2.1em; height: 2.1em; padding: .3em; border-radius: 50%; background: #1d2731cc; color: #ffd54d; } .pc-silent { opacity: .45; }
.pc-figure.pc-gear { flex-direction: column; gap: .3em; } .pc-gear b { font-size: 1.5em; font-weight: 800; }
.pc-bars { display: flex; gap: .1em; align-items: flex-end; width: 4.4em; height: 1em; } .pc-bars i { flex: 1; border-radius: .08em; background: #1d273166; } .pc-bars .pc-on { flex-grow: 1.5; background: var(--pc-ink); } .pc-bars .pc-last { margin-right: .3em; } .pc-bars.pc-many { gap: .06em; }
.pc-low { gap: 1.5em; padding: .5em 1.7em .55em; text-shadow: 0 0 .25em #10181fb3; } .pc-low::before { border-radius: .5em; transform: perspective(8em) rotateX(-22deg); } .pc-low .pc-figure { align-items: baseline; gap: .25em; } .pc-low b { letter-spacing: 0; } .pc-time b { min-width: 5ch; }
.pc-road { align-self: center; width: 1.5em; height: 1.05em; background: var(--pc-road); clip-path: polygon(0 var(--pc-left), 100% var(--pc-right), 100% 100%, 0 100%); transition: clip-path .25s linear; } /* the road, as steep as it feels */
@container (max-width: 40rem) { /* a phone: smaller, to leave the picture to the game */
  .pc-board { margin-top: .6em; font-size: clamp(8px, 2.5cqw, 14px); } .pc-top { min-height: 3.5em; padding: .3em 1.1em; gap: .7em; } .pc-pair { gap: .5em; } .pc-bars { width: 3.7em; } .pc-low { font-size: 1.15em; gap: 1.1em; padding: .4em 1.4em .45em; }
}
@media (prefers-reduced-motion: reduce) { .pc-road { transition: none; } }
`;
const ICONS = { // 24 × 24
  heart: '<path class="pc-solid" d="M12 21.2C5.4 16.3 2 12.7 2 8.6 2 5.5 4.4 3.2 7.3 3.2c1.9 0 3.6 1 4.7 2.6 1.1-1.6 2.8-2.6 4.7-2.6C19.6 3.2 22 5.5 22 8.6c0 4.1-3.4 7.7-10 12.6z"/>',
  watts: '<path class="pc-solid" d="M14.2 1.5 3.8 13.6h6.5L8.9 22.5 20.2 9.7h-7.1z"/>',
  rpm: '<path d="M12.26 16.2A6.6 6.6 0 1 1 16.2 12.26" stroke-width="2.2"/><path d="M13.25 17.85A8.5 8.5 0 1 1 17.85 13.25" stroke-width="1.8" pathLength="21" stroke-dasharray="1 1"/><path d="M10 10l9 9M15.8 20.8h6.6" stroke-width="2.8" stroke-linecap="round"/>', // chainring and its teeth, crank, pedal
};
const NAMES = { heart: 'heart rate', watts: 'power', rpm: 'cadence', slope: 'slope', gear: 'gear' };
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

/** The road under the rider's feet: how far down it is on each side, in percent of its height, and its colour, from blue (down) to red (a wall) */
function road(slope) {
  const tilt = 42 * Math.max(-1, Math.min(1, slope / 12)), color = [[-0.5, '#3f9dff'], [0.5, '#8ea3ae'], [3, '#3fc26b'], [6, '#f2b50c'], [9, '#ff8a2b']].find(([to]) => slope < to)?.[1] ?? '#f5443b';
  return { left: `${46 + tilt}%`, right: `${46 - tilt}%`, color };
}

/** A figure that needed more room keeps it: going from the 9th to the 10th sprocket and back must not move the board each time */
function keepWidth(value) { value.style.minWidth = ''; value.style.minWidth = `${Math.ceil((value.getBoundingClientRect().width / parseFloat(getComputedStyle(value).fontSize)) * 100) / 100}em`; }

/** Puts the overlay along the top of `container`, the element that holds the game. It is only there while a device is connected.
 *  labels: { gear: 'rapport' } changes the names of the figures. Returns { update({ speed, slope, distance, time }), show(on), remove() }. */
export function createOverlay(ride, container, { units = 'metric', labels = {} } = {}) {
  if (!Object.hasOwn(UNITS, units)) throw new TypeError(`units: ${Object.keys(UNITS).join(' or ')}`);
  if (!document.getElementById('pc-overlay-style')) document.head.prepend(el('style', { id: 'pc-overlay-style', textContent: STYLE })); // first: the game's own styles win
  const names = { ...NAMES, speed: UNITS[units].speed, distance: UNITS[units].distance, ...labels }, values = {}, value = (name) => (values[name] = el('b'));
  const icon = (name) => { const holder = el('div', { innerHTML: `<svg viewBox="0 0 24 24" role="img">${ICONS[name]}</svg>` }), svg = holder.firstChild; svg.setAttribute('aria-label', names[name]); return svg; };
  const figure = (name, ...around) => el('div', { className: `pc-figure pc-${name}` }, ...around), drawn = (name) => figure(name, icon(name), value(name)), written = (name) => figure(name, value(name), ' ', el('small', {}, names[name]));
  const bars = el('div', { className: 'pc-bars', ariaHidden: 'true', hidden: true }), teeth = el('small', {}, names.gear), roadside = el('i', { className: 'pc-road', role: 'img', ariaLabel: names.slope });
  const gearFigure = figure('gear', value('gear'), bars, teeth), pair = el('div', { className: 'pc-pair' }, drawn('rpm'), gearFigure); gearFigure.role = 'group'; gearFigure.ariaLabel = names.gear;
  const top = el('div', { className: 'pc-plate pc-top' }, drawn('heart'), drawn('watts'), pair), low = el('div', { className: 'pc-plate pc-low' }, written('speed'), figure('time', value('time')), written('distance'), figure('slope', roadside, value('slope')));
  const root = el('div', { className: 'pc-overlay', hidden: true }, el('div', { className: 'pc-board' }, top, low));
  const longest = {}; // the most characters each figure has had
  let wanted = true, next = 0, shape = '';
  container.append(root);

  return {
    /** Call it on every frame. speed in m/s, slope in percent, distance in metres, time in seconds: leave out what the game does not have. */
    update(game) {
      const now = performance.now(), on = wanted && ride.devices.length > 0;
      if (on === root.hidden) { root.hidden = !on; next = 0; }
      if (!on || now < next) return;
      next = now + EVERY;
      const texts = figures(ride, game, units), { gear } = ride;
      for (const [name, value] of Object.entries(values)) { const text = texts[name] ?? '', { parentElement: part } = value; if (value.textContent !== text) value.textContent = text; part.hidden = !text; part.classList.toggle('pc-silent', text === '--'); }
      for (const row of [pair, top, low]) { const shown = [...row.children].filter((part) => !part.hidden).length; row.hidden = !shown; if (row !== pair) row.classList.toggle('pc-full', shown === 3 && !(row === top && texts.gear)); } // with the gear, equal sides would make the plate too wide
      if (texts.slope) { const { left, right, color } = road(game.slope), { style } = roadside; style.setProperty('--pc-left', left); style.setProperty('--pc-right', right); style.setProperty('--pc-road', color); }
      for (const [name, text] of Object.entries(texts)) if (text.length > (longest[name] ?? 0)) { longest[name] = text.length; keepWidth(values[name]); }
      const gears = JSON.stringify(gear);
      if (gears === shape) return;
      shape = gears;
      bars.replaceChildren(...gearBars(gear).map(({ height, on, last }) => { const bar = el('i', { className: `${on ? 'pc-on' : ''} ${last ? 'pc-last' : ''}` }); bar.style.height = `${height}%`; return bar; }));
      bars.classList.toggle('pc-many', bars.children.length > 18); bars.hidden = !bars.children.length; teeth.hidden = !bars.hidden; // teeth have no bars: the word says what they are
    },
    /** For a setting of the player: show(false) takes it off the screen. */
    show(on) { wanted = on; if (!on) root.hidden = true; },
    remove() { root.remove(); },
  };
}
