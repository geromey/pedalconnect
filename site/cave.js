// The Pain Cave: guided tests of real hardware, and the recording that goes with them.
import { createRide, LAYOUTS, VERSION } from './src/index.js';
import { createSimulator } from './src/simulator.js';
import { about, el } from './src/panel.js';
import { Recorder, writeCapture, readCapture, decodeCapture, anonymous } from './src/capture.js';
import { comparePower, measureSlope } from './src/analysis.js';
import { REPO } from './config.js';

const $ = (id) => document.getElementById(id), COLORS = ['#1c63c9', '#d9481c'];
const ride = createRide({ storage: null, controls: ['brake'] }); // no player settings here: 2% must mean 2%
const one = (n) => (Number.isFinite(n) ? n.toFixed(1) : '–'), whole = (n) => (Number.isFinite(n) ? String(Math.round(n)) : '–');
let recorder = null, sim = null, results = {}, running = null;

// --- Devices ---
const add = async (options) => { recorder ??= new Recorder(ride); await ride.add(options); if (!ride.devices.length && !recorder.events.length) recorder = null; draw(); };
$('add').onclick = () => add(); $('explore').onclick = () => add({ explore: true });
$('fake').onclick = async () => {
  let next; sim ??= createSimulator({ choose: () => next });
  for (const name of ['bike', 'pedals']) { next = sim.devices[name]; if (!ride.devices.some((d) => d.bluetooth === next)) await add({ bluetooth: sim.bluetooth }); }
  pedal();
};
const pedal = () => { if (sim) Object.assign(sim.rider, { watts: +$('simWatts').value, cadence: +$('simCadence').value, holds: $('simHold').checked ? 'cadence' : 'watts' }); };
$('simWatts').oninput = $('simCadence').oninput = $('simHold').onchange = pedal;

const isSim = () => !!sim && ride.devices.some((d) => Object.values(sim.devices).includes(d.bluetooth));
const powered = () => ride.devices.filter((d) => d.kinds.has('trainer') || d.kinds.has('power'));
const values = new Map(); // device -> its three cells
function draw() {
  $('add').disabled = $('explore').disabled = ride.adding || !ride.supported || !!running; $('fake').disabled = ride.adding || !!running;
  $('message').textContent = !ride.supported ? 'This browser cannot use Bluetooth. Use Chrome or Edge on a computer or an Android phone. The simulated devices work everywhere.' : ride.message;
  values.clear();
  $('devices').replaceChildren(...ride.devices.map((d) => {
    const cells = ['W', 'rpm', d.kinds.has('trainer') ? 'km/h' : d.kinds.has('heart') ? 'bpm' : ''].map((unit) => { const v = el('span', {}, '–'); return { v, node: el('div', { className: 'v' }, ...(unit ? [v, el('small', {}, unit)] : [])) }; });
    values.set(d, cells.map((c) => c.v));
    return el('li', {}, el('div', {}, el('strong', {}, d.name), el('small', {}, about(d))), ...cells.map((c) => c.node), el('button', { className: 'button', textContent: 'Remove', ariaLabel: `Remove ${d.name}`, disabled: !!running, onclick: () => ride.remove(d) }));
  }));
  $('simulated').hidden = !isSim(); $('live').hidden = !powered().length;
  $('legend').replaceChildren(...powered().slice(0, 2).map((d) => { const s = el('span', {}, d.name); s.style.setProperty('--c', colorOf(d)); return s; }));
  drawTests(); drawRecording();
}
ride.on('change', draw);

// --- Live chart: one minute of power, at most two sources. A device keeps its color. ---
const colors = new Map(), colorOf = (d) => { if (!colors.has(d)) colors.set(d, COLORS.find((c) => !powered().some((o) => o !== d && colors.get(o) === c)) ?? COLORS[1]); return colors.get(d); };
const trace = new Map(), WINDOW = 60000;
ride.on('data', (d, kind) => { if (kind !== 'trainer' && kind !== 'power') return; if (!trace.has(d)) trace.set(d, []); const list = trace.get(d), now = performance.now(); list.push([now, d.reader.watts ?? 0]); while (list[0][0] < now - WINDOW - 1000) list.shift(); });
const canvas = $('chart'), g = canvas.getContext('2d'); let pointer = null;
canvas.onpointermove = (e) => { pointer = e.offsetX; }; canvas.onpointerleave = () => { pointer = null; $('tip').hidden = true; };
function drawChart() {
  const k = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, now = performance.now(), left = 44, base = h - 22;
  if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
  g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); g.font = '13px Barlow, sans-serif'; g.fillStyle = '#56616d';
  const shown = powered().slice(0, 2), top = Math.max(200, Math.ceil((Math.max(0, ...shown.flatMap((d) => (trace.get(d) ?? []).map((p) => p[1]))) * 1.1) / 100) * 100);
  const X = (t) => left + (1 - (now - t) / WINDOW) * (w - left - 4), Y = (v) => base - (v / top) * (base - 10);
  g.lineWidth = 1; g.strokeStyle = '#d5dbe0'; g.textAlign = 'right';
  for (let v = 0; v <= top; v += top / 2) { g.beginPath(); g.moveTo(left, Y(v)); g.lineTo(w, Y(v)); g.stroke(); g.fillText(`${v} W`, left - 6, Y(v) + 4); }
  g.textAlign = 'left'; g.fillText('60 s ago', left, h - 4); g.textAlign = 'right'; g.fillText('now', w - 4, h - 4);
  const near = [];
  for (const d of shown) {
    g.strokeStyle = colorOf(d); g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); let before = null;
    for (const [t, v] of trace.get(d) ?? []) { if (X(t) < left) continue; if (before !== null && t - before < 3000) g.lineTo(X(t), Y(v)); else g.moveTo(X(t), Y(v)); before = t; }
    g.stroke();
    if (pointer !== null) { const p = (trace.get(d) ?? []).reduce((best, q) => (!best || Math.abs(X(q[0]) - pointer) < Math.abs(X(best[0]) - pointer) ? q : best), null); if (p && Math.abs(X(p[0]) - pointer) < 20) near.push(`${d.name}: ${p[1]} W`); }
  }
  $('tip').hidden = !near.length;
  if (near.length) { g.strokeStyle = '#56616d'; g.lineWidth = 1; g.beginPath(); g.moveTo(pointer, 10); g.lineTo(pointer, base); g.stroke(); $('tip').textContent = near.join('\n'); $('tip').style.left = `${Math.min(pointer + 10, w - $('tip').offsetWidth)}px`; }
}
setInterval(() => {
  const now = performance.now();
  for (const [d, [watts, cadence, third]] of values) {
    const r = d.reader, live = now - r.pedalledAt < 4000;
    watts.textContent = live ? whole(r.watts) : '–'; cadence.textContent = live ? whole(r.cadence) : '–';
    third.textContent = d.kinds.has('heart') ? r.heartRate ?? '–' : live && r.speed !== undefined ? one(r.speed * 3.6) : '–';
  }
  if (!$('live').hidden) drawChart();
  if (recorder) drawSize();
}, 250);

// --- Running a test ---
class Stopped extends Error {}
const say = (step, text, count = '') => { $('nowStep').textContent = step; if ($('nowText').textContent !== text) $('nowText').textContent = text; $('count').textContent = count; };
/** One step of a test: says what to do for `seconds`. Returns its { from, to } in the recording. */
async function hold(step, text, seconds, details = {}) {
  recorder.note(text, { step, ...details }); const from = recorder.now(), end = performance.now() + seconds * 1000;
  for (let left; (left = end - performance.now()) > 0;) { if (running.stopped) throw new Stopped(); say(step, text, Math.ceil(left / 1000)); await new Promise((r) => setTimeout(r, 100)); }
  return { from, to: recorder.now() };
}
async function start(test) {
  running = { test, stopped: false }; $('now').hidden = false; draw(); $('cancel').focus();
  let lock; try { lock = await navigator.wakeLock?.request('screen'); } catch {} // the screen may go dark: not serious
  try { results[test.key] = await test.run(); recorder.note(`Result: ${test.title}`, { result: results[test.key].data }); } catch (error) {
    if (!(error instanceof Stopped)) results[test.key] = { verdict: `The test stopped: ${error.message}` };
    recorder.note(`Stopped: ${test.title}`);
  }
  ride.setSlope(0); lock?.release().catch(() => {});
  running = null; $('now').hidden = true; draw();
}
$('cancel').onclick = () => { if (running) running.stopped = true; };

const samplesOf = (d) => decodeCapture(recorder.capture()).devices[d.id]?.samples ?? [];
const average = (list, key) => list.reduce((sum, s) => sum + (s[key] ?? 0), 0) / list.length;
const during = (samples, { from, to }, skip = 3) => samples.filter((s) => s.t >= from + skip && s.t <= to); // skips the time it takes to change pace
const input = (id) => Number(String($(id)?.value ?? '').replace(',', '.'));

const TESTS = [
  {
    key: 'basics', title: 'Power and cadence', length: 'About one minute', what: 'Rest, pedal gently, then harder. The power must follow.',
    why: () => (powered().length ? '' : 'Connect a trainer or a power meter.'),
    async run() {
      const steps = [['Rest', await hold('1 of 3', 'Stop pedalling', 12)], ['Gentle', await hold('2 of 3', 'Pedal gently', 20)], ['Harder', await hold('3 of 3', 'Pedal harder', 20)]];
      const data = powered().map((d) => { const samples = samplesOf(d); return { device: anonymous(d.name), steps: steps.map(([name, period]) => { const list = during(samples, period, name === 'Rest' ? 6 : 5); return { name, watts: list.length ? average(list, 'watts') : null, cadence: list.length ? average(list, 'cadence') : null }; }) }; });
      const good = data.every(({ steps: [rest, gentle, hard] }) => rest.watts !== null && rest.watts < 5 && gentle.watts > 10 && hard.watts > gentle.watts * 1.1);
      return { data, verdict: good ? 'The power follows your effort.' : 'The power did not follow the steps. Did you change pace in time? If so, the decoding needs a look: save the recording.', table: [['', ...steps.map(([n]) => n)], ...data.flatMap((d) => [[`${d.device}, W`, ...d.steps.map((s) => whole(s.watts ?? NaN))], [`${d.device}, rpm`, ...d.steps.map((s) => whole(s.cadence ?? NaN))]])] };
    },
  },
  {
    key: 'double', title: 'Two power sources', length: 'Three minutes', what: 'Records your trainer and your pedals together, at three efforts, then compares them.',
    why: () => (powered().length >= 2 ? '' : 'Connect two power sources, such as a trainer and pedals.'),
    async run() {
      const [a, b] = powered(), names = [a, b].map((d) => anonymous(d.name));
      const steps = [['Easy', await hold('1 of 3', 'Easy pace, as steady as you can', 60)], ['Medium', await hold('2 of 3', 'Medium pace, steady', 60)], ['Hard', await hold('3 of 3', 'Hard pace, steady', 60)]];
      const [A, B] = [samplesOf(a), samplesOf(b)], all = comparePower(A, B, { from: steps[0][1].from, to: steps[2][1].to });
      if (!all) return { verdict: 'Not enough pedalling was received from both sources.' };
      const each = steps.map(([name, { from, to }]) => [name, comparePower(A, B, { from: from + 10, to })]);
      return { ...compared(names, all, each), data: { sources: names, all, steps: Object.fromEntries(each) } };
    },
  },
  {
    key: 'slope', title: 'Resistance', length: 'A minute and a half', what: 'Rides on the flat, then at 2%, and measures what changed. Stay in the same gear at the same cadence.',
    fields: () => [['Weight of rider and bike, as set in the trainer (kg)', 'mass', '85']],
    why: () => (ride.controllable ? '' : 'Connect a trainer that accepts resistance commands.'),
    async run() {
      const mass = input('mass'), device = ride.devices.find((d) => d.controllable);
      if (!(mass >= 30 && mass <= 250)) return { verdict: 'Enter a weight between 30 and 250 kg.' };
      if (isSim()) { $('simHold').checked = true; pedal(); }
      ride.setSlope(0); const flat = { ...await hold('1 of 2', 'Flat road. Find a steady cadence', 45, { slope: 0 }), slope: 0 };
      ride.setSlope(2); const climb = { ...await hold('2 of 2', '2% slope. Same gear, same cadence', 45, { slope: 2 }), slope: 2 };
      ride.setSlope(0);
      const m = measureSlope(samplesOf(device), { flat, climb, mass });
      if (m.problem) return { verdict: m.problem };
      const verdict = !m.steady ? 'Your speed changed too much during a step for a sound result. Try again, as steady as you can.' : m.ratio > 0.7 && m.ratio < 1.3 ? 'The resistance follows the slope.' : m.ratio < 0.2 ? 'The slope was barely felt, or not at all.' : 'The resistance changed, but not by the amount expected. A gear change, or another weight set in the trainer, can explain it.';
      return { data: { mass, ...m }, verdict, table: [['', 'Flat', '2%'], ['Power, W', whole(m.flat.watts), whole(m.climb.watts)], ['Cadence, rpm', whole(m.flat.cadence), whole(m.climb.cadence)], ['Speed, km/h', one(m.flat.speed * 3.6), one(m.climb.speed * 3.6)], ['Torque at the crank, N·m', one(m.flat.torque), one(m.climb.torque)], ['Force at the wheel, N', one(m.flat.force), one(m.climb.force)]],
        notes: [`The force grew by ${one(m.felt)} N. A real 2% road would add ${one(m.expected)} N.`, m.delay === null ? '' : `It took ${one(m.delay)} s, including the time the library takes to change the slope gradually.`, 'If the trainer works its speed out from the slope instead of measuring a wheel, the force only proves that the command was understood. The torque does not have this limit.'] };
    },
  },
  {
    key: 'buttons', title: 'Buttons', length: 'About a minute', what: 'Asks for each button in turn, and checks that the right one answers.',
    why: () => (ride.devices.some((d) => d.kinds.has('buttons')) ? '' : 'Connect a device with buttons.'),
    async run() {
      const device = ride.devices.find((d) => d.kinds.has('buttons')), layout = LAYOUTS.find((l) => (l.key === 'kickr') === device.kinds.has('trainer'));
      const names = { ...layout.names, ...(layout.key === 'kickr' ? { 0: 'Left brake', 6: 'Right brake' } : {}) }, list = Object.entries(names), data = [];
      for (const [i, [button, name]] of list.entries()) {
        const wanted = `${layout.key}.${button}`, step = `${i + 1} of ${list.length}`, end = performance.now() + 10000; let got = null;
        recorder.note(`Press: ${name}`, { step, button: wanted });
        const off = ride.on('button', (id, down) => { if (down) got ??= id; });
        while (!got && performance.now() < end && !running.stopped) { say(step, `Press: ${name}`, Math.ceil((end - performance.now()) / 1000)); await new Promise((r) => setTimeout(r, 50)); }
        off(); if (running.stopped) throw new Stopped();
        data.push({ button: name, ok: got === wanted, got });
        say(step, got ? (got === wanted ? 'Good' : 'Another button answered') : 'Nothing received'); await new Promise((r) => setTimeout(r, 700));
      }
      const wrong = data.filter((d) => !d.ok);
      return { data, verdict: wrong.length ? `${data.length - wrong.length} of ${data.length} buttons answered as expected.` : 'Every button answered as expected.', table: wrong.length ? [['Button', 'Received'], ...wrong.map((d) => [d.button, d.got ?? 'Nothing'])] : null };
    },
  },
];

function compared([a, b], all, each = []) {
  const row = (name, c) => [name, ...(c ? [whole(c.a), whole(c.b), `${c.difference > 0 ? '+' : ''}${one(c.difference)}%`] : ['–', '–', '–'])], way = all.difference > 0 ? 'more' : 'less';
  return { verdict: `${b} reads ${one(Math.abs(all.difference))}% ${way} than ${a}.`, table: [['', `${a}, W`, `${b}, W`, 'Difference'], ...each.map(([n, c]) => row(n, c)), row('Whole recording', all)],
    notes: [all.delay ? `${all.delay > 0 ? b : a} reacts about ${Math.abs(all.delay)} s later. The comparison allows for it.` : '', 'Pedals measure before the chain: a trainer that measures after it reads a little less, even if both are right. Neither is the truth on its own.'] };
}
function show({ verdict, table, notes = [] }) {
  const numeric = table?.[0][0] === '';
  return [el('p', { className: 'verdict' }, verdict), ...(table ? [el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ...table[0].map((c, i) => el('th', { className: numeric && i ? 'n' : '' }, c)))), el('tbody', {}, ...table.slice(1).map((r) => el('tr', {}, ...r.map((c, i) => el('td', { className: numeric && i ? 'n' : '' }, c)))))))] : []), ...notes.filter(Boolean).map((n) => el('p', {}, n))];
}
function drawTests() {
  const kept = $('mass')?.value;
  $('tests').replaceChildren(...TESTS.map((t) => {
    const why = t.why(), fields = (t.fields?.() ?? []).map(([label, id, value]) => el('p', {}, el('label', {}, `${label} `, el('input', { id, value: kept ?? value, inputMode: 'decimal', size: 5 }))));
    return el('div', { className: 'test' }, el('div', {}, el('h3', {}, t.title), el('p', {}, `${t.what} ${t.length}.`), ...(why ? [] : fields), why ? el('p', { className: 'why' }, why) : null, el('button', { className: 'button', textContent: results[t.key] ? 'Run it again' : 'Start', ariaLabel: `Start: ${t.title}`, disabled: !!why || !!running, onclick: () => start(t) })), el('div', { className: 'out' }, ...(results[t.key] ? show(results[t.key]) : [])));
  }));
}

// --- The recording ---
const text = () => writeCapture(recorder.capture({ library: VERSION, simulated: isSim() || recorder.simulated || undefined, date: new Date().toISOString().slice(0, 10), browser: navigator.userAgent, model: $('model').value, firmware: $('firmware').value, remarks: $('remarks').value }));
const drawSize = () => { const { length } = recorder.events; $('size').textContent = `${length} message${length === 1 ? '' : 's'}, ${Math.floor(recorder.now() / 60)} min ${Math.floor(recorder.now() % 60)} s`; if (isSim()) recorder.simulated = true; };
function drawRecording() { for (const id of ['save', 'look', 'clear']) $(id).disabled = !recorder || !!running; if (!recorder) { $('size').textContent = ''; $('preview').hidden = true; } }
$('noteForm').onsubmit = (e) => { e.preventDefault(); if (!recorder || !$('note').value.trim()) return; recorder.note($('note').value.trim()); $('note').value = ''; $('size').textContent = 'Note added.'; };
$('look').onclick = () => { $('preview').textContent = text(); $('preview').hidden = false; };
$('save').onclick = () => { const url = URL.createObjectURL(new Blob([text()], { type: 'application/json' })); el('a', { href: url, download: `pedalconnect-${($('model').value || 'capture').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
$('clear').onclick = () => { if (!confirm('Delete this recording and its results?')) return; recorder.stop(); results = {}; recorder = ride.devices.length ? new Recorder(ride) : null; $('preview').hidden = true; draw(); };
document.querySelector('[data-share]').hidden = !REPO;

$('open').onchange = async () => {
  const file = $('open').files[0]; if (!file) return;
  try {
    const capture = readCapture(await file.text()), { devices, slopes } = decodeCapture(capture), list = Object.values(devices), sources = list.filter((d) => d.samples.length);
    const parts = [el('p', { className: 'verdict' }, [capture.model, capture.simulated && 'simulated devices', `${whole((capture.events.at(-1)?.[0] ?? 0) / 60)} min`].filter(Boolean).join(', ')), ...show({ verdict: `${list.length} device${list.length === 1 ? '' : 's'}, ${capture.events.length} messages, ${slopes.length} slope commands.`, table: [['', 'Average, W', 'Highest, W', 'Button presses'], ...list.map((d) => [d.name, d.samples.length ? whole(average(d.samples, 'watts')) : '–', d.samples.length ? whole(d.samples.reduce((m, s) => Math.max(m, s.watts ?? 0), 0)) : '–', String(d.buttons.filter((b) => b.down).length)])] })];
    if (sources.length >= 2) { const all = comparePower(sources[0].samples, sources[1].samples); if (all) parts.push(...show(compared(sources.map((d) => d.name), all))); }
    $('opened').replaceChildren(...parts);
  } catch (error) { $('opened').replaceChildren(el('p', {}, error.message)); }
};
addEventListener('beforeunload', (e) => { if (recorder?.events.length > 40 && !recorder.simulated) e.preventDefault(); }); // a long ride must not vanish with a click
draw();
