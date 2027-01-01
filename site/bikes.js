// Smart bikes: connect one, see each of its buttons answer, and steer.
import { createRide, BIKES, PROOF } from './src/index.js';
import { PADDLES, everyButton, layoutsOf } from './src/buttons.js';
import { createSimulator } from './src/simulator.js';
import { toHex } from './src/capture.js';
import { about, el } from './src/panel.js';
import { gearText } from './gear.js';
import './config.js';

const $ = (id) => document.getElementById(id);
const ride = createRide({ storage: null });
const heard = new Set(), down = new Set(), keys = new Map(), extra = new Map(); // extra: buttons no list knows, found by pressing them
let sim = null, shown = null;

// --- Devices ---
const SIMULATED = { 'kickr-shift': ['bike'], 'kickr-pro': ['kickr-pro'], sb20: ['sb20'], sb200: ['sb200'], tacx: ['tacx'], ride: ['ride'], square: ['square'], t7: ['t7-left', 't7-right'], click: ['click-left', 'click-right'], play: ['controllers'] };
$('which').append(...BIKES.filter((b) => SIMULATED[b.key]).map((b) => el('option', { value: b.key }, b.title)), el('option', { value: 'play' }, 'Zwift Play'));
$('real').onclick = () => ride.add(); $('other').onclick = () => ride.add({ explore: true });
$('fake').onclick = async () => {
  let next; const names = SIMULATED[$('which').value];
  await ride.close(); sim = createSimulator({ choose: () => next });
  for (const name of names) { next = sim.devices[name]; await ride.add({ bluetooth: sim.bluetooth }); }
};
const simulated = () => !!sim && ride.devices.some((d) => Object.values(sim.devices).includes(d.bluetooth));

function deviceRow(d) {
  const bike = d.bike, asks = !/^zwift (play|click)/i.test(d.name) && (d.kinds.has('trainer') || d.kinds.has('power') || d.kinds.has('buttons') || d.explore); // controllers are not a bike
  const pick = el('select', { onchange: () => ride.choose(d, pick.value || null) }, el('option', { value: '' }, bike || d.chosen ? 'Not in this list' : 'Choose your bike…'), ...BIKES.map((b) => el('option', { value: b.key, selected: b === bike }, b.title)));
  const says = !d.connected ? 'Lost. Trying again…' : bike ? [d.chosen ? `You chose the ${bike.title}.` : `Recognised: ${bike.title}.`, bike.read !== 0 || d.layouts.length ? '' : 'We know no way to read its buttons yet.', bike.note].filter(Boolean).join(' ') : d.chosen || !asks ? about(d) : `${about(d)}. We did not recognise this bike: tell us which one it is.`;
  return el('li', {}, el('div', { className: 'who' }, el('strong', {}, d.name), el('small', {}, says)), ...(asks ? [el('label', {}, bike && !d.chosen ? 'Another bike?' : 'Your bike', pick)] : []), el('button', { type: 'button', className: 'button', onclick: () => ride.remove(d), ariaLabel: `Remove ${d.name}` }, 'Remove'));
}

// --- The buttons ---
function key({ id, name }) {
  const node = simulated() ? el('button', { type: 'button' }, name) : el('div', {}, name);
  node.className = 'key'; keys.set(id, node); paint(id);
  if (!simulated()) return node;
  const press = (on) => (e) => { if (on === down.has(id)) return; if (on && e.pointerId) node.setPointerCapture(e.pointerId); sim.press(id, on); };
  node.onpointerdown = press(true); node.onpointerup = node.onpointercancel = node.onblur = press(false);
  node.onkeydown = (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); press(true)(e); } }; node.onkeyup = press(false);
  return node;
}
function paint(id) { const node = keys.get(id); if (!node) return; node.classList.toggle('down', down.has(id)); node.classList.toggle('heard', heard.has(id)); }
const listed = () => [...layoutsOf(ride.devices).flatMap(everyButton), ...extra.values()];
function drawKeys() {
  const layouts = layoutsOf(ride.devices), state = `${layouts.map((l) => l.key)} ${[...extra.keys()]} ${simulated()}`;
  if (state === shown) return; // a key being pressed must stay in place
  shown = state; keys.clear();
  const group = (title, list) => (list.length ? [el('h3', {}, title), el('div', { className: 'keys' }, ...list.map(key))] : []), all = listed(), side = (s) => all.filter((b) => b.side === s);
  $('left').replaceChildren(...group('Left hand', side('left'))); $('right').replaceChildren(...group('Right hand', side('right')));
  $('rest').replaceChildren(...group('Actions sent by the bike', side('')), ...group('Buttons not in our list', side('new')));
  $('how').textContent = `${layouts.map((l) => l.about).join(' ')} ${simulated() ? 'This is a simulation: hold the buttons below.' : 'Press them in any order.'}`;
}
function drawCount() { const all = listed(); $('count').textContent = `${all.filter((b) => heard.has(b.id)).length} of ${all.length} have answered`; }
function set(id, on) {
  if (on === down.has(id)) return;
  down[on ? 'add' : 'delete'](id);
  if (on) { if (!listed().some((b) => b.id === id)) { extra.set(id, { id, name: id, side: 'new' }); drawKeys(); } heard.add(id); drawCount(); if (!simulated()) keys.get(id)?.scrollIntoView({ block: 'nearest' }); } // a rider cannot scroll
  paint(id);
}
function forget() { heard.clear(); extra.clear(); shown = null; drawKeys(); drawCount(); }
$('again').onclick = forget;
ride.on('button', set);

function drawGear() {
  const text = gearText(ride.gear);
  $('gear').hidden = !text;
  $('gear').textContent = text;
}
ride.on('data', (_, kind) => { if (kind === 'gear') drawGear(); });

function draw() {
  const { devices } = ride, layouts = layoutsOf(devices);
  $('real').disabled = $('other').disabled = ride.adding || !ride.supported; $('fake').disabled = ride.adding;
  $('real').classList.toggle('main', ride.supported); $('fake').classList.toggle('main', !ride.supported); // the one that works here
  $('message').textContent = ride.adding ? 'Pick your bike in the browser’s list…' : ride.message || (devices.length ? '' : ride.supported ? 'Wake your bike up, and close Zwift and the maker’s app: many bikes accept only one connection.' : 'This browser cannot use Bluetooth. Use Chrome or Edge on a computer or an Android phone.');
  $('devices').replaceChildren(...devices.map(deviceRow));
  drawGear();
  if (!devices.length) { heard.clear(); extra.clear(); down.clear(); frames.length = 0; }
  const appears = $('test').hidden && layouts.length; $('test').hidden = !layouts.length; $('raw').hidden = !devices.length; drawKeys(); drawCount(); if (appears) $('test').scrollIntoView();
  for (const row of $('list').children) row.classList.toggle('mine', devices.some((d) => d.bike?.key === row.dataset.key));
}

// --- What it sends ---
const frames = [], QUIET = new Set(['2ad2', '2a63', '2a37', '2a5b', '2ad9']);
ride.on('frame', ({ channel, bytes }) => { if (QUIET.has(channel)) return; const text = `${channel.slice(0, 8)}  ${toHex(bytes).replace(/(..)(?=.)/g, '$1 ')}`; if (frames[0] === text) return; frames.unshift(text); frames.length = Math.min(frames.length, 40); if ($('raw').open) $('frames').textContent = frames.join('\n'); });
$('raw').ontoggle = () => { $('frames').textContent = frames.join('\n') || 'Nothing yet. Press a button.'; };

// --- The road ---
const canvas = $('road'), g = canvas.getContext('2d'), still = matchMedia('(prefers-reduced-motion: reduce)');
let last = performance.now(), across = 0, along = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const seconds = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  if ($('test').hidden) return;
  for (const [side, way] of PADDLES) { const id = `paddle.${side}.${way}`, value = Math.max(0, ...ride.devices.map((d) => d.reader.paddles[side] * way)); if (value > 60) set(id, true); else if (value < 20) set(id, false); }
  const { steer, brake } = ride.read();
  across = Math.max(-1, Math.min(1, across + steer * seconds * 1.4)); if (!still.matches) along += 160 * (1 - brake) * seconds;
  $('steer').textContent = `Steering: ${Math.abs(steer) < 0.01 ? 'straight' : `${Math.round(Math.abs(steer) * 100)}% ${steer < 0 ? 'left' : 'right'}`}`; $('brake').textContent = `Brake: ${Math.round(brake * 100)}%`;
  const k = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h);
  const road = Math.min(w * 0.8, 230), x0 = (w - road) / 2;
  g.fillStyle = '#53645d'; g.fillRect(x0, 0, road, h); g.fillStyle = '#fff'; g.fillRect(x0 + 5, 0, 3, h); g.fillRect(x0 + road - 8, 0, 3, h);
  for (let y = (along % 48) - 48; y < h; y += 48) g.fillRect(w / 2 - 2, y, 4, 24);
  g.save(); g.translate(w / 2 + across * (road / 2 - 26), h * 0.62); g.rotate(steer * 0.35); g.lineCap = 'round';
  g.strokeStyle = '#10211c'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 30); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(-13, -14); g.lineTo(13, -14); g.stroke();
  g.fillStyle = '#0b6b55'; g.beginPath(); g.ellipse(0, 6, 10, 15, 0, 0, 7); g.fill(); g.fillStyle = '#ffd54d'; g.strokeStyle = '#10211c'; g.lineWidth = 2; g.beginPath(); g.ellipse(0, -7, 8, 10, 0, 0, 7); g.fill(); g.stroke();
  if (brake > 0.05) { g.fillStyle = '#ffd54d'; g.beginPath(); g.arc(0, 32, 4 + 4 * brake, 0, 7); g.fill(); }
  g.restore();
}

$('list').append(...BIKES.map((b) => { const row = el('tr', {}, el('td', {}, b.title, el('small', {}, b.note)), el('td', { className: 'n' }, String(b.buttons ?? '?')), el('td', { className: 'n' }, String(b.read ?? '?')), el('td', {}, b.steers ?? 'Not readable'), el('td', {}, PROOF[b.proof])); row.dataset.key = b.key; return row; }));
ride.on('change', draw); draw(); requestAnimationFrame(frame);
