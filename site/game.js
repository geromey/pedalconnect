// The demo: a small game on the profile of a stage. It uses the library as any game would.
import { createRide, Motion } from './src/index.js';
import { createPanel } from './src/panel.js';
import { createOverlay } from './src/overlay.js';
import { createFitRecorder } from './src/fit.js';
import { createSimulator } from './src/simulator.js';
import { t } from './i18n.js';
import './config.js';

const $ = (id) => document.getElementById(id);
const ride = createRide({ actions: { hop: 'Hop', bell: 'Bell' }, controls: ['brake', 'gears'], storageKey: 'pedalconnect-demo' });
const motion = new Motion({ mass: ride.mass }), recorder = createFitRecorder(ride);
const START = 760; motion.distance = START; // at the foot of the longest climb

// --- The road: slopes in percent, one per 100 m, that bring it back to its starting height ---
const PART = 100, SLOPES = [0, 2, 4, 6, 3, -2, -5, -3, 0, 3, 5, 8, 9, 5, 0, -4, -7, -8, -6, -2, 1, 0, -1, -1, -2, -4, -1, 0];
const LAP = SLOPES.length * PART, HEIGHTS = SLOPES.reduce((all, s) => [...all, all.at(-1) + s], [0]);
SLOPES[SLOPES.length - 1] -= HEIGHTS.at(-1); HEIGHTS[HEIGHTS.length - 1] = 0; // closes the lap
const part = (x) => Math.floor((((x % LAP) + LAP) % LAP) / PART);
const slopeAt = (x) => SLOPES[part(x)];
const heightAt = (x) => { const i = part(x), along = (((x % LAP) + LAP) % LAP) - i * PART; return HEIGHTS[i] + (SLOPES[i] * along) / 100; };
const COBBLES = 180, COBBLE = 5; // a patch every 180 m, 5 m long
const color = (s) => (s < 0 ? '#9cc4b6' : s < 3 ? '#ffe28a' : s < 6 ? '#f8ad45' : '#e06a48');

// --- Actions ---
let height = 0, rise = 0, hops = 0, patch = Math.floor(motion.distance / COBBLES), rough = 0, turned = 0;
const rings = [];
const act = { hop() { if (height === 0) rise = 4.2; }, bell() { rings.push(performance.now()); ding(); } };
let sound;
function ding() { try { sound ??= new AudioContext(); const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime; o.frequency.value = 2100; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.7); o.connect(g).connect(sound.destination); o.start(); o.stop(t + 0.7); } catch {} } // no sound: not needed
ride.on('action', (name) => act[name]());

// --- Before anything is connected: a rider pedals alone, to show what the demo does ---
const RIDER = { watts: 215, cadence: 88, heartRate: 142 }, STOPPED = { watts: 0, cadence: 0, heartRate: 96 };
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, began = false;
if (playing) motion.speed = 7; // already rolling
const previewing = () => playing && !ride.devices.length;
function drawPreview() {
  if (ride.devices.length && !began) { began = true; playing = false; hops = height = rise = motion.speed = rode = 0; motion.distance = START; patch = Math.floor(START / COBBLES); $('hops').textContent = 0; } // the real ride starts from zero
  $('preview').hidden = !!ride.devices.length; $('preview').textContent = playing ? 'Pause the preview' : 'Start the preview';
}
const rider = () => ({ ...(playing ? RIDER : STOPPED), gear: { virtual: false, front: 2, fronts: 2, rear: Math.round(6 - slopeAt(motion.distance) / 2), rears: 12 } }); // an easier gear when it climbs
const shown = { // what the overlay reads: the rider of the preview, then the real devices
  get devices() { return ride.devices.length ? ride.devices : [{ kinds: new Set(['trainer', 'heart']) }]; },
  read() { return { ...ride.read(), ...(!ride.devices.length && rider()) }; },
  get gear() { return this.read().gear; },
};
const overlay = createOverlay(shown, $('road'), { labels: { gear: t('gear position') === 'gear position' ? 'gear' : t('gear position') } });
$('preview').onclick = () => { playing = !playing; if (!playing) motion.speed = 0; drawPreview(); };

// --- Devices ---
let sim = null, chosen = null;
$('real').onclick = () => ride.add();
$('fake').onclick = async () => {
  sim ??= createSimulator({ choose: () => sim.devices[chosen] });
  for (chosen of ['trainer', 'controllers', 'strap']) if (!ride.devices.some((d) => d.bluetooth === sim.devices[chosen])) await ride.add({ bluetooth: sim.bluetooth });
  push();
};
const simulated = () => sim && ride.devices.some((d) => Object.values(sim.devices).includes(d.bluetooth));
const push = () => { if (!sim) return; Object.assign(sim.rider, { watts: +$('simWatts').value, cadence: +$('simCadence').value }); $('simWattsShown').textContent = `${$('simWatts').value} W`; $('simCadenceShown').textContent = `${$('simCadence').value} rpm`; };
$('simWatts').oninput = $('simCadence').oninput = push;
const tap = (id) => { sim?.press(id, true); setTimeout(() => sim?.press(id, false), 80); }; // through the simulated controller, as a real press
$('hop').onclick = () => tap('play.R.A'); $('bell').onclick = () => tap('play.R.Z');
$('unplug').onclick = () => { sim.devices.trainer.drop(); setTimeout(() => sim.devices.trainer.wake(), 2000); };
addEventListener('keydown', (e) => {
  if (e.repeat || e.target.closest('input, select, button, dialog, a')) return;
  if (e.code === 'Space') { if (!ride.devices.length) return; e.preventDefault(); act.hop(); }
  if (e.key.toLowerCase() === 'b') act.bell();
});
ride.on('change', () => {
  $('real').disabled = ride.adding || !ride.supported; $('fake').disabled = ride.adding;
  $('real').classList.toggle('main', ride.supported); $('fake').classList.toggle('main', !ride.supported); // the one that works here
  drawPreview();
  $('sim').hidden = !sim || !ride.devices.some((d) => d.bluetooth === sim.devices.trainer);
  const lost = ride.devices.find((d) => !d.connected);
  $('message').textContent = lost ? `${lost.name} is lost. Trying again…` : ride.message || (ride.devices.length ? `Connected: ${ride.devices.map((d) => d.name).join(', ')}.` : ride.supported ? '' : 'This browser cannot use Bluetooth. Use Chrome or Edge to connect a device.');
});
ride.emit('change');
createPanel(ride, $('panel'), { recorder });
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('install').textContent); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 2000); } catch { getSelection().selectAllChildren($('install')); } }; // refused: selected, ready to copy
$('menu').onclick = () => $('settings').showModal(); $('shut').onclick = () => $('settings').close();

// --- Drawing ---
const canvas = $('profile'), g = canvas.getContext('2d'), INK = '#10211c';
let wide = 0, tall = 0, under = 0; // under: where the overlay ends
const fit = new ResizeObserver(() => { under = $('road').lastElementChild.offsetHeight; $('road').style.setProperty('--under', `${under}px`); const k = Math.min(2, devicePixelRatio || 1); wide = canvas.clientWidth; tall = canvas.clientHeight; canvas.width = wide * k; canvas.height = tall * k; g.setTransform(k, 0, 0, k, 0, 0); draw(performance.now()); });
fit.observe(canvas); fit.observe($('road').lastElementChild);

function draw(now) {
  const at = motion.distance, zoom = Math.max(1.6, wide / 620), up = zoom * 3.2, back = (wide * 0.3) / zoom; // heights drawn 3.2 times larger
  const low = Math.min(...HEIGHTS), high = Math.max(...HEIGHTS), room = tall - under - 175, scale = Math.min(up, room / (high - low)), BAND = 15;
  const X = (x) => (x - at + back) * zoom, Y = (x) => tall - 62 - (heightAt(x) - low) * scale;
  g.clearRect(0, 0, wide, tall); drawHills(at * zoom);
  const first = Math.floor((at - back) / PART), last = Math.ceil((at - back + wide / zoom) / PART);
  g.fillStyle = '#073a2f'; g.beginPath(); g.moveTo(X(first * PART), tall); // the ground
  for (let i = first; i <= last; i++) g.lineTo(X(i * PART), Y(i * PART)); g.lineTo(X(last * PART), tall); g.fill();
  for (let i = first; i < last; i++) { // its slope, as a band of color along the road
    const a = i * PART, s = slopeAt(a), y = Y(a), end = y - s * scale;
    g.fillStyle = color(s); g.beginPath(); g.moveTo(X(a), y); g.lineTo(X(a + PART) + 0.6, end); g.lineTo(X(a + PART) + 0.6, end + BAND); g.lineTo(X(a), y + BAND); g.fill();
    g.fillStyle = '#fff'; g.font = "600 16px 'Hanken Grotesk', sans-serif"; g.textAlign = 'center';
    g.fillText(t(`${Math.round(s * 10) / 10}%`), X(a + PART / 2), (y + end) / 2 + BAND + 25);
  }
  g.strokeStyle = INK; g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath();
  for (let i = first; i <= last; i++) g.lineTo(X(i * PART), Y(i * PART)); g.stroke();
  for (let i = Math.floor((at - back) / COBBLES); i * COBBLES < last * PART; i++) { // cobbles
    if (i <= 0) continue;
    g.fillStyle = INK; for (let k = 0; k <= COBBLE; k += 1.25) { const x = i * COBBLES + k; g.beginPath(); g.arc(X(x), Y(x) - 1, 3.4, Math.PI, 0); g.fill(); }
  }
  drawLap(at, low, high);
  drawRider(X(at), Y(at) - height * 26, -Math.atan((slopeAt(at) * scale) / (PART * zoom)), now);
}

/** The whole lap in a corner, and where the rider is. */
function drawLap(at, low, high) {
  const w = Math.min(280, wide * 0.36), h = 34, x0 = 24, y0 = under + 18 + h, here = (((at % LAP) + LAP) % LAP), x = (d) => x0 + (d / LAP) * w, y = (d) => y0 - 6 - ((heightAt(d) - low) / (high - low)) * (h - 6);
  const shape = (to) => { g.beginPath(); g.moveTo(x0, y0); for (let d = 0; d < to; d += PART) g.lineTo(x(d), y(d)); g.lineTo(x(to), y(to === LAP ? 0 : to)); g.lineTo(x(to), y0); g.fill(); };
  g.fillStyle = 'rgb(10 74 60 / .2)'; shape(LAP); g.fillStyle = '#0a4a3c'; shape(here);
  g.fillStyle = '#ffd54d'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(x(here), y(here), 5, 0, 7); g.fill(); g.stroke();
}

/** Two lines of hills far away: they move slower than the road. */
function drawHills(moved) {
  for (const [style, slower, base, size, long] of [['#c3dbd2', 0.06, 0.5, 0.1, 230], ['#a5c9bc', 0.14, 0.64, 0.08, 140]]) {
    g.fillStyle = style; g.beginPath(); g.moveTo(0, tall);
    for (let x = 0; x <= wide + 8; x += 8) { const a = (x + moved * slower) / long; g.lineTo(x, tall * (base - size * (Math.sin(a) + 0.5 * Math.sin(a * 2.3 + 1) + 0.25 * Math.sin(a * 4.1)))); }
    g.lineTo(wide, tall); g.fill();
  }
}

function drawRider(x, y, tilt, now) {
  const r = 12, crank = [0, -r], pedal = (a) => [crank[0] + 6 * Math.cos(a), crank[1] + 6 * Math.sin(a)], hip = [-7, -34], hand = [15, -29], neck = [9, -49];
  g.save(); g.translate(x, y - 1 - (rough > 0 ? Math.random() * 3 : 0)); g.rotate(tilt); g.scale(1.25, 1.25); g.lineCap = 'round'; g.lineJoin = 'round';
  const line = (style, width, ...points) => { g.strokeStyle = style; g.lineWidth = width; g.beginPath(); for (const p of points) g.lineTo(...p); g.stroke(); };
  const leg = (a, style) => { const [px, py] = pedal(a), mx = (hip[0] + px) / 2, my = (hip[1] + py) / 2, dx = px - hip[0], dy = py - hip[1], d = Math.hypot(dx, dy), bend = Math.sqrt(Math.max(0, 14 ** 2 - (d / 2) ** 2)); line(style, 4, hip, [mx + (dy / d) * bend, my - (dx / d) * bend], [px, py]); };
  leg(turned + Math.PI, '#53645d');
  for (const c of [-16, 17]) { g.strokeStyle = INK; g.lineWidth = 2.4; g.fillStyle = '#fff'; g.beginPath(); g.arc(c, -r, r, 0, 7); g.fill(); g.stroke(); const a = motion.distance * 1.4; line('#84958e', 1, [c + r * Math.cos(a), -r + r * Math.sin(a)], [c - r * Math.cos(a), -r - r * Math.sin(a)]); }
  line('#10211c', 3, [-16, -r], [-7, -30], [12, -27], crank, [-16, -r]); line('#10211c', 3, crank, [-7, -30]); line('#10211c', 3, [17, -r], [12, -27], hand);
  leg(turned, INK); line('#0b6b55', 8, hip, neck); line('#0b6b55', 4, neck, [12, -38], hand);
  g.fillStyle = INK; g.beginPath(); g.arc(14, -56, 6.5, 0, 7); g.fill(); g.fillStyle = '#ffd54d'; g.beginPath(); g.arc(13.5, -57.5, 7, Math.PI * 0.95, Math.PI * 1.95); g.fill();
  for (const t of rings) { const age = (now - t) / 700; if (age < 1) { g.globalAlpha = 1 - age; g.strokeStyle = INK; g.lineWidth = 2; for (const k of [10, 18]) { g.beginPath(); g.arc(hand[0], hand[1], k + age * 24, -0.9, 0.5); g.stroke(); } g.globalAlpha = 1; } }
  g.restore();
}

// --- The game ---
let last = performance.now(), wrote = 0, rode = 0, seen = true;
new IntersectionObserver(([it]) => { seen = it.isIntersecting; }).observe(canvas); // nothing to draw when the road is off screen
function frame(now) {
  requestAnimationFrame(frame);
  const seconds = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
  const alone = previewing(), read = shown.read(), { watts, cadence, heartRate, brake } = read, slope = slopeAt(motion.distance);
  ride.setSlope(ride.devices.length ? slope : 0, { speed: motion.speed });
  const virtual = !!ride.devices.length && !ride.source && (cadence !== null || ride.devices.some((d) => d.kinds.has('csc')));
  const moving = motion.speed > 0 || watts > 0 || cadence > 0 || height > 0 || rings.length;
  if (virtual) {
    motion.speed = (cadence ?? 0) / 60 * 5.9 * (1 - brake); // one virtual gear, metres per pedal turn
    motion.distance += motion.speed * seconds;
  } else motion.step(seconds, { watts, slope, brake });
  if (alone && !height && COBBLES - (motion.distance % COBBLES) < motion.speed * 0.3) act.hop();
  if (!alone && !simulated()) recorder.update(seconds, { speed: motion.speed, altitude: heightAt(motion.distance) }); // only what someone really rode
  turned += ((cadence ?? 0) * Math.PI * 2 * seconds) / 60;
  if (rise || height) { height = Math.max(0, height + rise * seconds); rise = height ? rise - 11 * seconds : 0; }
  rough -= seconds;
  const next = Math.floor(motion.distance / COBBLES);
  if (next !== patch) { patch = next; if (height > 0) $('hops').textContent = ++hops; else rough = 0.5; }
  while (rings.length && now - rings[0] > 700) rings.shift();
  if (moving && seen) draw(now);
  if (motion.speed > 0 && (alone || ride.devices.length)) rode += seconds;
  overlay.update({ speed: motion.speed, slope, distance: motion.distance - START, time: rode });
  if (now - wrote < 250) return; // easier to read
  wrote = now;
  $('virtual').hidden = !virtual;
  $('values').textContent = `{ watts: ${watts}, cadence: ${cadence === null ? null : Math.round(cadence)},\n  heartRate: ${heartRate},\n  steer: ${read.steer.toFixed(1)}, brake: ${brake.toFixed(1)} }`;
}
requestAnimationFrame(frame);
document.fonts?.ready.then(() => draw(performance.now()));
