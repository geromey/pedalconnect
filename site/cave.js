// The Pain Cave: tests real hardware one step at a time, records it, and sends the recording if the rider agreed.
import { createRide, VERSION } from './src/index.js';
import { PADDLES, everyButton, layoutsOf } from './src/buttons.js';
import { createSimulator } from './src/simulator.js';
import { about, el } from './src/panel.js';
import { Recorder, writeCapture, decodeCapture, anonymous } from './src/capture.js';
import { comparePower, held, measureSlope, settled } from './src/analysis.js';
import { CHANNEL, short } from './src/signals.js';
import { Finder } from './finder.js';
import { Sender } from './send.js';
import { gearText } from './gear.js';
import './config.js';

const $ = (id) => document.getElementById(id), COLORS = ['#1c63c9', '#d9481c'];
const ride = createRide({ storage: null, controls: ['brake'] }); // no player settings here: 2% must mean 2%
const one = (n) => (Number.isFinite(n) ? n.toFixed(1) : '–'), whole = (n) => (Number.isFinite(n) ? String(Math.round(n)) : '–');
const button = (text, onclick, more = {}) => el('button', { type: 'button', className: 'button', textContent: text, onclick, ...more });
const form = { model: '', firmware: '', remarks: '' }, results = {};
let email = ''; // Only in memory. Never part of the recording.
let recorder = null, sim = null, simulated = false, running = null, agreed = null, at = 'start';
let only = location.hash === '#buttons'; // only the buttons: cave.html#buttons

const powered = () => ride.devices.filter((d) => d.kinds.has('trainer') || d.kinds.has('power'));
const samplesOf = (d) => decodeCapture(recorder.capture()).devices[d.id]?.samples ?? [];
const slopeSource = () => ride.devices.find((d) => d.controllable);
const average = (list, key) => list.reduce((sum, s) => sum + (s[key] ?? 0), 0) / list.length;

// --- Sending ---
const sender = new Sender(() => drawSending());
const text = () => writeCapture(recorder.capture({ library: VERSION, simulated: simulated || undefined, date: new Date().toISOString().slice(0, 10), browser: navigator.userAgent, model: form.model, firmware: form.firmware, remarks: form.remarks }));
const share = (contact) => (agreed && recorder ? sender.send(text, contact) : null);
function drawSending() {
  $('sending').textContent = agreed === null ? '' : !agreed ? 'Your results stay on this computer.' : { nothing: 'Your results are sent after each test.', sending: 'Sending…', sent: 'Results sent. Thank you!', failed: `Not sent: ${sender.error} The recording is still here.` }[sender.state];
  if (at === 'finish') drawShared();
}

// --- The timed tests ---
const TESTS = {
  basics: {
    name: 'Power and cadence', what: 'We check that the power follows your legs. Three short efforts, one after the other.',
    why: () => (powered().length ? '' : 'Needs a trainer or a power meter'),
    phases: [['Rest', 'Stop pedalling', 12], ['Gentle', 'Pedal gently', 20], ['Harder', 'Pedal harder', 20]],
    judge(times) {
      const data = powered().map((d) => { const samples = samplesOf(d); return { device: anonymous(d.name), steps: times.map(({ name, from, to }) => { const list = samples.filter((s) => s.t >= from + (name === 'Rest' ? 6 : 5) && s.t <= to); return { name, watts: list.length ? average(list, 'watts') : null, cadence: list.length ? average(list, 'cadence') : null }; }) }; });
      const good = data.every(({ steps: [rest, gentle, hard] }) => rest.watts !== null && rest.watts < 5 && gentle.watts > 10 && hard.watts > gentle.watts * 1.1);
      return { good, data, verdict: good ? 'The power follows your effort.' : 'The power did not follow the three efforts.', notes: good ? [] : ['Did you change pace in time? If so, the library misreads this device, and your recording will help.'], table: [['', ...times.map((t) => t.name)], ...data.flatMap((d) => [[`${d.device}, W`, ...d.steps.map((s) => whole(s.watts ?? NaN))], [`${d.device}, rpm`, ...d.steps.map((s) => whole(s.cadence ?? NaN))]])] };
    },
  },
  double: {
    name: 'Two power sources', what: 'We record your trainer and your pedals together, at three steady efforts, then compare them.',
    why: () => (powered().length >= 2 ? '' : 'Needs two sources, such as a trainer and pedals'),
    phases: [['Easy', 'Easy pace, steady', 60], ['Medium', 'Medium pace, steady', 60], ['Hard', 'Hard pace, steady', 60]],
    judge(times) {
      const [a, b] = powered(), names = [a, b].map((d) => anonymous(d.name)), [A, B] = [samplesOf(a), samplesOf(b)], all = comparePower(A, B, { from: times[0].from, to: times[2].to });
      if (!all) return { good: false, verdict: 'Not enough pedalling was received from both sources.' };
      const each = times.map(({ name, from, to }) => [name, comparePower(A, B, { from: from + 10, to })]);
      return { good: true, ...compared(names, all, each), data: { sources: names, all, steps: Object.fromEntries(each) } };
    },
  },
  slope: {
    name: 'Resistance', what: 'We ride on the flat, then at 2%, and measure what changed. Your trainer never says which weight it simulates: this finds it. Choose an easy gear and keep it throughout.',
    why: () => (ride.controllable ? '' : 'Needs a trainer that accepts a slope'),
    lasts: 'It lasts one to three minutes: each step waits until your speed is steady, then measures.',
    phases: [['Flat', 'Flat road. Hold a steady cadence', 25, 0], ['2%', '2% slope. Same gear, same cadence', 25, 2]],
    judge([flat, climb]) {
      const m = measureSlope(samplesOf(slopeSource()), { flat, climb, at: climb.at });
      if (m.problem) return { good: false, verdict: m.problem };
      const barely = m.mass < 15, likely = m.mass >= 40 && m.mass <= 150, good = m.steady && likely, [least, most] = m.range.map(whole);
      return { good, data: m, verdict: !m.steady ? 'Your pace changed too much for a sound result.' : barely ? 'The slope was barely felt, or not at all.' : good ? `The resistance follows the slope. Your trainer simulates about ${whole(m.mass)} kg, rider and bike together.` : 'The resistance changed, but not as any real weight would.',
        table: [['', 'Flat', '2%'], ['Power, W', whole(m.flat.watts), whole(m.climb.watts)], ['Cadence, rpm', whole(m.flat.cadence), whole(m.climb.cadence)], ['Speed, km/h', one(m.flat.speed * 3.6), one(m.climb.speed * 3.6)], ['Torque at the crank, N·m', one(m.flat.torque), one(m.climb.torque)], ['Force at the wheel, N', one(m.flat.force), one(m.climb.force)]],
        notes: [good ? least === most ? '' : `This weight is between ${least} and ${most} kg: we do not know how much air and inertia your trainer simulates.` : m.steady ? 'A gear change can explain it.' : 'Try again in an easier gear, and come back to the same cadence once the slope starts.', `The force changed by ${one(m.felt)} N.`, m.delay === null ? '' : `It took ${one(m.delay)} s, including the time the library takes to change the slope gradually.`, 'If the trainer works its speed out from the slope instead of measuring a wheel, the force only proves that the command was understood. The torque does not have this limit.'] };
    },
  },
};
function compared([a, b], all, each) {
  const row = (name, c) => [name, ...(c ? [whole(c.a), whole(c.b), `${c.difference > 0 ? '+' : ''}${one(c.difference)}%`] : ['–', '–', '–'])];
  return { verdict: `${b}: ${one(Math.abs(all.difference))}% ${all.difference > 0 ? 'more' : 'less'} than ${a}.`, table: [['', `${a}, W`, `${b}, W`, 'Difference'], ...each.map(([n, c]) => row(n, c)), row('Whole recording', all)],
    notes: [all.delay ? `${all.delay > 0 ? b : a} reacts about ${Math.abs(all.delay)} s later. The comparison allows for it.` : '', 'Pedals measure before the chain: a trainer that measures after it reads a little less, even if both are right.'] };
}
function show({ verdict, table, notes = [] }) {
  const numeric = table?.[0][0] === '', cells = (tag, row) => el('tr', {}, ...row.map((c, i) => el(tag, { className: numeric && i ? 'n' : '' }, c)));
  return [el('p', { className: 'verdict', role: 'status' }, verdict), ...(table ? [el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, cells('th', table[0])), el('tbody', {}, ...table.slice(1).map((r) => cells('td', r)))))] : []), ...notes.filter(Boolean).map((n) => el('p', {}, n))];
}
const field = (key, label, more = {}) => el('label', {}, label, el('input', { value: form[key], ...more, oninput: (e) => { form[key] = e.target.value; } }));

/** Scrolls only if it is not on screen already */
const reveal = (node) => node?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
let sound; // a rider does not watch the screen: a tone marks each change
function tone(pitch) { try { sound ??= new AudioContext(); const o = sound.createOscillator(), g = sound.createGain(), t = sound.currentTime; o.frequency.value = pitch; g.gain.setValueAtTime(0.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35); o.connect(g).connect(sound.destination); o.start(); o.stop(t + 0.35); } catch {} }

const LONGEST = 60; // seconds to wait for a steady speed, before measuring anyway
async function run(key) {
  const test = TESTS[key], times = [], mine = running = { key, phase: 0, stopped: false };
  draw(); reveal(document.querySelector('.now-do'));
  let lock; try { lock = await navigator.wakeLock?.request('screen'); } catch {} // the screen may go dark: not serious
  try {
    for (const [i, [name, order, seconds, slope]] of test.phases.entries()) {
      mine.phase = i; if (slope !== undefined) ride.setSlope(slope);
      if (sim && slope !== undefined) { sim.rider.holds = 'cadence'; sim.rider.cadence = +$('simCadence').value; }
      recorder.note(order, { step: `${i + 1} of ${test.phases.length}`, ...(slope === undefined ? {} : { slope }) });
      tone(880); drawStep(false);
      const at = recorder.now(), next = test.phases[i + 1], goal = times[0], onSlope = slope !== undefined, late = () => recorder.now() - at >= LONGEST;
      let from, to, tries = 0;
      do { // a slope is measured at a steady speed, the same on every step: otherwise the air and the inertia hide it
        if (onSlope) {
          $('count').textContent = goal ? `${whole(goal.cadence)} rpm` : '…'; $('next').textContent = goal ? 'Come back to this cadence. We measure once it is steady.' : 'We measure once your speed is steady.';
          while (!settled(samplesOf(slopeSource()), at, goal?.speed) && !late()) { if (mine.stopped) throw null; await new Promise((r) => setTimeout(r, 500)); }
          recorder.note('Measuring'); tone(660); tries++;
        }
        from = recorder.now(); const end = performance.now() + seconds * 1000; let shown = null;
        for (let left; (left = Math.ceil((end - performance.now()) / 1000)) > 0;) {
          if (mine.stopped) throw null;
          if (left !== shown) { shown = left; $('count').textContent = left; $('next').textContent = left <= 5 ? (next ? `Next, in ${left} s: ${next[1]}` : 'Almost done') : !onSlope ? '' : tries > 1 ? 'Your speed changed: we measure again. Change nothing.' : 'Measuring. Change nothing.'; if (left <= 3) tone(440); }
          await new Promise((r) => setTimeout(r, 100));
        }
        to = recorder.now();
      } while (onSlope && !late() && !held(samplesOf(slopeSource()), { from, to }, goal?.speed));
      const list = onSlope ? samplesOf(slopeSource()).filter((s) => s.t >= from && s.t <= to && s.cadence > 0) : [];
      times.push({ name, at, from, to, slope, ...(list.length ? { cadence: average(list, 'cadence'), speed: average(list, 'speed') } : {}) });
    }
    results[key] = test.judge(times); recorder.note(`Result: ${test.name}`, { verdict: results[key].verdict, result: results[key].data }); tone(1320);
  } catch (error) {
    recorder.note(`Stopped: ${test.name}`);
    if (error) results[key] = { good: false, verdict: `The test stopped: ${error.message}` };
  }
  ride.setSlope(0); lock?.release().catch(() => {}); if (sim) sim.rider.holds = 'watts', pedal();
  running = null; draw(true); if (results[key]) share();
}
function drawTest(key) {
  const test = TESTS[key], result = results[key], phases = (now) => el('ol', { className: 'phases' }, ...test.phases.map(([name, order, seconds], i) => el('li', { className: i === now ? 'now' : i < now ? 'ok' : '' }, el('strong', {}, i < now ? `✓ ${name}` : name), el('small', {}, i === now ? 'Now' : i < now ? 'Done' : `${order}, ${seconds} s`))));
  if (running) return [el('div', { className: 'now-do' }, el('strong', { ariaLive: 'assertive' }, test.phases[running.phase][1]), el('div', { className: 'count', id: 'count' }), el('p', { id: 'next' })), phases(running.phase), chart()];
  if (result) return show(result);
  return [el('p', {}, test.what), phases(-1), el('p', {}, `${test.lasts ?? `It lasts ${whole(test.phases.reduce((s, p) => s + p[2], 0))} seconds.`} A tone marks each change, so you can keep your eyes on the road.`), ...(test.fields?.() ?? []), el('p', { id: 'problem', role: 'alert' })];
}
const begin = (key) => { const problem = TESTS[key].ready?.(); if (problem) { $('problem').textContent = problem; return; } delete results[key]; run(key); };

// --- The buttons: all on screen, one asked for at a time ---
const board = { list: [], now: null, heard: '' }; // list: { id, name, group, state: 'todo', 'ok', 'bad', got }
function fillBoard() {
  board.list = layoutsOf(ride.devices).flatMap((l) => everyButton(l).map(({ id, name, side }) => board.list.find((q) => q.id === id) ?? { id, name, group: side ? `${l.title}, ${side} side` : l.title, state: 'todo', got: null }).sort((a, b) => a.group.localeCompare(b.group))); // down the left column, then the right one
  board.now = board.list.find((q) => q === board.now && q.state === 'todo') ?? board.list.find((q) => q.state === 'todo') ?? null;
}
const nameOf = (id) => board.list.find((q) => q.id === id)?.name ?? `an unknown button (${id})`;
function choose(q) { board.now = q; board.heard = ''; if (q) { q.state = 'todo'; q.got = null; recorder.note(`Press: ${q.name}`, { button: q.id }); } else { finishBoard(); draw(); scrollTo({ top: 0 }); return; } drawStep(false); showAsked(); }
const nextButton = () => { const { list, now } = board, i = list.indexOf(now); choose([...list.slice(i + 1), ...list.slice(0, i + 1)].find((q) => q.state === 'todo') ?? null); };
/** Brings the button asked for back on screen, under the banner that names it: a rider cannot reach the mouse. */
function showAsked() {
  const row = document.querySelector('.boards .now'), banner = document.querySelector('.ask'); if (!row || !banner) return;
  row.style.scrollMarginTop = `${banner.offsetHeight + 16}px`; reveal(row);
}
function heard(id) {
  if (at !== 'buttons' || !board.now || finding) return;
  if (id === board.now.id) { board.now.state = 'ok'; tone(1320); nextButton(); return; }
  board.heard = id; tone(330); drawStep(false); showAsked();
}
function finishBoard() {
  const { list } = board, ok = list.filter((q) => q.state === 'ok').length, tried = list.filter((q) => q.state !== 'todo').length;
  if (!tried && !extras.length) return;
  const says = [tried ? (ok === list.length ? 'Every button works.' : `${ok} of ${list.length} buttons work.`) : '', extras.length ? `Extra buttons: ${extras.length}, ${extras.filter((n) => n.extra.answered).length} with a message.` : ''];
  results.buttons = { good: tried > 0 && ok === list.length, verdict: says.filter(Boolean).join(' '), data: list.map(({ id, state, got }) => ({ id, state, got })) };
  recorder.note('Result: Buttons', { verdict: results.buttons.verdict, result: results.buttons.data }); share();
}
ride.on('button', (id, down) => { const row = document.querySelector(`[data-button="${id}"]`); row?.classList.toggle('down', down); if (down) heard(id); });
const pushed = new Set();
ride.on('data', (d) => { for (const [side, way] of PADDLES) { const id = `paddle.${side}.${way}`, key = `${d.id} ${id}`, value = d.reader.paddles[side] * way; if (value > 60 && !pushed.has(key)) { pushed.add(key); heard(id); } else if (value < 20) pushed.delete(key); } });
function drawButtons() {
  const { list, now } = board, groups = [...new Set(list.map((q) => q.group))], done = list.filter((q) => q.state !== 'todo').length;
  if (finding) return drawFinding();
  const says = { todo: '', ok: 'Works', bad: 'Problem' }, marks = { todo: '', ok: '✓', bad: '!' };
  const row = (q) => { const li = el('li', { className: [q.state, q === now ? 'now' : ''].join(' ') }, el('button', { type: 'button', onclick: () => choose(q) }, el('span', { className: 'mark' }, marks[q.state]), q.name, el('small', {}, q === now ? 'Press it now' : q.got ? `Showed: ${nameOf(q.got)}` : says[q.state]))); li.dataset.button = q.id; return li; };
  return [
    el('p', { className: now || !results.buttons ? '' : 'verdict' }, now ? 'Press the yellow button on your device. It is ticked by itself, then the next one turns yellow.' : results.buttons?.verdict ?? (list.length ? '' : 'PedalConnect knows no button on your devices. Add them one by one.')),
    now ? el('div', { className: 'ask' }, el('div', {}, el('strong', { role: 'status' }, now.name), el('p', {}, board.heard ? `We received: ${nameOf(board.heard)}. If you pressed the wrong one, just press again.` : `${done} of ${list.length} done`)),
      el('div', { className: 'row' }, ...(board.heard ? [button(`I did press “${now.name}”`, () => { Object.assign(now, { state: 'bad', got: board.heard }); nextButton(); })] : []), button('It does not answer', () => { now.state = 'bad'; nextButton(); }))) : !list.length ? '' : el('div', { className: 'row' }, button('Test the buttons again', () => { for (const q of list) q.state = 'todo', q.got = null; delete results.buttons; choose(list[0]); })),
    el('div', { className: 'boards' }, ...groups.map((g) => el('div', {}, el('h3', {}, g), el('ul', {}, ...list.filter((q) => q.group === g).map(row))))),
    ...drawExtras(),
  ];
}

// --- Buttons that are not in the list: we notice one, the rider says where it is ---
const LEARN = 6, SIDES = { left: 'Left', right: 'Right', middle: 'Middle' }; // seconds without any button: the Tacx Neo Bike speaks every 2 s
const STEADY = ['bikeData', 'control', 'power', 'csc', 'heart'].map((name) => short(CHANNEL[name])).concat('2a19'); // these change without any button; the last one is the battery
let finding = null, extras = []; // extras: their notes in the recording, { extra: { side, place, answered, from, to, sources, ids } }
const deviceName = (id) => ride.devices.find((d) => d.id === id)?.name ?? id;
ride.on('frame', ({ device, channel, bytes, out }) => { if (finding?.finder && !out && finding.finder.frame(recorder.now(), device.id, channel, bytes)) queueMicrotask(drawFound); }); // later: the same message may be about a known button
ride.on('button', (id, down, device) => {
  if (!finding?.finder || !device) return;
  const { finder } = finding, known = board.list.find((q) => q.id === id);
  if (!known) { if (!finder.learning) finding.ids.add(id); return; }
  finder.known(recorder.now(), device.id);
  if (down && !finder.learning) { finding.known = known.name; drawFound(); }
});
ride.on('data', (d) => { if (finding?.finder && Object.values(d.reader.paddles).some((v) => Math.abs(v) > 20)) finding.finder.known(recorder.now(), d.id); });
async function find() {
  const mine = finding = { finder: null, side: '', place: '', known: '', ids: new Set(), from: 0, problem: '' };
  drawStep(true); drawMoves(); drawLive();
  for (const d of ride.devices) try { await ride.explore(d); } catch (error) { mine.problem = `We cannot listen to all of ${d.name}: ${error.message}`; }
  if (finding !== mine) return;
  mine.finder = new Finder(STEADY); recorder.note('Press nothing'); drawStep(false);
  for (let left = LEARN; left > 0; left--) { $('found').textContent = `Ready in ${left} s`; await new Promise((r) => setTimeout(r, 1000)); if (finding !== mine) return; if (!$('found')) return stopFinding(); }
  mine.finder.listen(); mine.from = recorder.now(); recorder.note('Press an extra button'); tone(880);
  drawStep(false); drawLive();
}
function stopFinding() { if (!finding) return; finding = null; recorder?.note('Stopped: extra button'); }
/** Only the words that change: the rider may be typing. */
function drawFound() {
  if (!finding?.finder || finding.finder.learning || !$('found')) return;
  const { finder, known } = finding, { sources, found } = finder;
  if (found && !finding.told) { finding.told = true; tone(1320); }
  $('found').textContent = found ? `New button found. Messages received: ${sources.map((s) => `${s.messages} from ${deviceName(s.device)}`).join(', ')}.` : known ? `“${known}” is already in the list. Press another one.` : 'Nothing new received yet.';
  $('keep').textContent = found ? 'Save this button' : 'It sends nothing: save it anyway';
}
function drawFinding() {
  const { finder, problem } = finding, listening = finder && !finder.learning, cancel = button('Cancel', () => { stopFinding(); draw(true); });
  if (listening) queueMicrotask(drawFound);
  return [
    el('p', {}, listening ? 'Press one button that is not in the list, three times. Then say where it is.' : 'We first listen to your devices while nothing is pressed. If you are riding, keep the same pace.'),
    el('div', { className: 'ask' }, el('div', {}, el('strong', {}, listening ? 'Press the extra button' : 'Press nothing'), el('p', { id: 'found', role: 'status' }, finder ? '' : 'Listening to every channel…')), listening ? '' : cancel),
    ...(problem ? [el('p', {}, problem)] : []),
    ...(listening ? [el('form', { onsubmit: (e) => { e.preventDefault(); keepExtra(); } },
      el('fieldset', { className: 'sides' }, el('legend', {}, 'Side of the bike'), ...Object.entries(SIDES).map(([side, name]) => el('label', {}, el('input', { type: 'radio', name: 'side', value: side, required: true, checked: finding.side === side, onchange: () => { finding.side = side; } }), name))),
      el('div', { className: 'fields' }, el('label', {}, 'Where it is, and what it does', el('input', { value: finding.place, required: true, maxLength: 120, pattern: '.*\\S.*', title: 'Say where the button is', autocomplete: 'off', placeholder: 'Big shift button, behind the lever', oninput: (e) => { finding.place = e.target.value; } }))),
      el('div', { className: 'row' }, el('button', { id: 'keep', className: 'button main' }, ''), cancel))] : []),
  ];
}
function keepExtra() {
  const { finder, side, place, ids, from } = finding, answered = finder.found;
  extras.push(recorder.note('Extra button', { extra: { side, place: place.trim(), answered, from, to: recorder.now(), sources: answered ? finder.sources : [], ...(ids.size ? { ids: [...ids] } : {}) } }));
  finding = null; changedExtras();
}
function dropExtra(note) { extras = extras.filter((n) => n !== note); recorder.notes = recorder.notes.filter((n) => n !== note); changedExtras(); }
function changedExtras() { delete results.buttons; if (board.now) share(); else finishBoard(); draw(true); }
function drawExtras() {
  return [el('div', { className: 'extras' }, el('h3', {}, 'Extra buttons'), el('p', {}, 'Does your device have a button that is not listed above? Add it, even if it sends nothing: we need to know that too.'),
    ...(extras.length ? [el('ul', { className: 'devices' }, ...extras.map((n) => el('li', {}, el('div', {}, el('strong', {}, `${SIDES[n.extra.side]}: ${n.extra.place}`), el('small', {}, n.extra.answered ? 'Message received' : 'No message received')), button('Remove', () => dropExtra(n), { ariaLabel: `Remove ${n.extra.place}` }))))] : []),
    button(extras.length ? 'Add another button' : 'Add an extra button', find))];
}

// --- The steps ---
const test = (key) => ({ key, name: TESTS[key].name, why: TESTS[key].why, draw: () => drawTest(key), done: () => results[key] });
const STEPS = [
  { key: 'start', name: 'Start', why: () => '', done: () => agreed !== null, draw: drawStart },
  { key: 'devices', name: 'Connect', why: () => (agreed === null ? 'Choose first how to start' : ''), done: () => ride.devices.length, draw: drawDevices },
  test('basics'), test('double'), test('slope'),
  { key: 'buttons', name: 'Buttons', why: () => (layoutsOf(ride.devices).length || (ride.devices.length && (only || ride.devices.some((d) => d.bike || d.explore))) ? '' : 'Needs a device with buttons'), done: () => results.buttons, draw: drawButtons },
  { key: 'finish', name: 'Finish', why: () => (recorder ? '' : 'Connect a device first'), done: () => false, draw: drawFinish },
];
const steps = () => STEPS.filter((s) => !only || !TESTS[s.key]), possible = () => steps().filter((s) => !s.why()), step = () => STEPS.find((s) => s.key === at);
function go(key) {
  if (at === 'buttons') { stopFinding(); if (key !== 'buttons' && !results.buttons) finishBoard(); }
  at = key; if (key === 'buttons') { fillBoard(); if (board.now) recorder.note(`Press: ${board.now.name}`, { button: board.now.id }); }
  draw(true); scrollTo({ top: 0, behavior: 'instant' }); if (key === 'buttons') showAsked();
}

function drawStart() {
  const start = (yes) => { agreed = yes; drawSending(); go('devices'); };
  return [el('p', {}, 'Check a cadence sensor or heart rate strap live, or test a trainer, pedals or controllers in five to ten minutes.'), el('p', {}, 'Your results help PedalConnect support more devices. They can be sent to us after each test.'),
    el('ul', {}, el('li', {}, 'Sent: what your devices say (power, cadence, speed, gears, buttons, steering), the test results, the model, remarks and places of buttons you type, and your browser’s version.'), el('li', {}, 'Never sent: your name, your heart rate, or the serial number in a device’s name.'), el('li', {}, 'At Finish you can request an email when your device is supported. We keep the address separately and delete it with your results.'), el('li', {}, 'You can read it all before the end, and delete it from this page later.')),
    el('label', { className: 'only' }, el('input', { type: 'checkbox', checked: only, onchange: (e) => { only = e.target.checked; draw(); } }), 'Test only the buttons'),
    el('div', { className: 'row' }, button('Start and send my results', () => start(true), { className: 'button main' }), button('Start without sending', () => start(false))),
    ...(sender.sent.length ? [el('p', {}, `This browser has already sent ${sender.sent.length} recording${sender.sent.length === 1 ? '' : 's'}. `, button('Delete what I sent', forget))] : [])];
}
const add = async (options) => { recorder ??= new Recorder(ride); await ride.add(options); if (!ride.devices.length && !recorder.events.length) { recorder.stop(); recorder = null; } draw(); };
async function pretend() {
  let next; sim ??= createSimulator({ choose: () => next });
  for (const name of ['bike', 'pedals', 'cadence', 'strap']) { next = sim.devices[name]; if (!ride.devices.some((d) => d.bluetooth === next)) { simulated = true; await add({ bluetooth: sim.bluetooth }); } }
  pedal();
}
function drawDevices() {
  const { devices } = ride, off = ride.adding || !ride.supported;
  return [el('p', {}, devices.length ? 'Add another device, or go to the next step.' : 'Wake your device up, then close Zwift and the maker’s app: a trainer often accepts only one connection.'),
    el('ul', { className: 'devices' }, ...devices.map((d) => el('li', {}, el('div', {}, el('strong', {}, d.name), el('small', {}, about(d))), button('Remove', () => ride.remove(d), { ariaLabel: `Remove ${d.name}` })))),
    el('div', { className: 'row' }, button(devices.length ? 'Connect another device' : 'Connect a device', () => add(), { disabled: off, className: devices.length ? 'button' : 'button main' }), button('My device is not in the list', () => add({ explore: true }), { disabled: off }), button('Try with simulated devices', pretend, { disabled: ride.adding })),
    el('p', { role: 'status' }, !ride.supported ? 'This browser cannot use Bluetooth. Use Chrome or Edge on a computer or an Android phone.' : ride.adding ? 'Pick your device in the browser’s list…' : ride.message),
    ...(devices.some((d) => d.kinds.has('steering')) ? [el('p', {}, 'Turn your front wheel left, then right, and check the live reading above. You can go straight to Finish.')] : []),
    devices.some((d) => d.kinds.has('csc') || d.kinds.has('heart'))
      ? el('p', {}, 'Check the live readings above. Turn the pedals, then stop. Wear your strap to see your heart rate. A dash means no recent reading. You can go straight to Finish.')
      : el('p', {}, 'Have pedals or controllers too? Connect the trainer first, then each of them.')];
}
function drawFinish() {
  const done = STEPS.filter((s) => results[s.key]), note = el('input', { size: 34, ariaLabel: 'Note', placeholder: 'What you are about to do: left button…' });
  return [
    done.length ? el('ul', {}, ...done.map((s) => el('li', {}, `${s.name}: ${results[s.key].verdict}`))) : el('p', {}, 'You can share the model and describe what you saw in the live readings. Leave out personal details and heart rate values.'),
    el('div', { className: 'fields' }, field('model', 'Brand and model'), field('firmware', 'Firmware version, if you know it'), field('remarks', 'Anything unusual')),
    el('form', { onsubmit: (e) => { e.preventDefault(); agreed = true; share($('email').value.trim()); } },
      el('div', { className: 'fields' }, el('label', {}, 'Email (optional)', el('input', { id: 'email', type: 'email', maxLength: 254, value: email, autocomplete: 'off', pattern: '.+@.+[.].+', title: 'Enter an address such as rider@example.org', oninput: (e) => { email = e.target.value; } }))),
      el('p', { id: 'emailHelp' }, 'Enter your email to hear when your device is supported. We store it separately from the recording. To cancel, clear this field and send again.'),
      el('div', { id: 'shared' })),
    el('details', {}, el('summary', {}, 'The recording itself'), el('div', { className: 'row' }, button('Read it here', () => { $('preview').textContent = text(); $('preview').hidden = false; }), button('Save it as a file', save)), el('form', { className: 'row', onsubmit: (e) => { e.preventDefault(); if (note.value.trim()) { recorder.note(note.value.trim()); note.value = ''; note.placeholder = 'Note added'; } } }, note, el('button', { className: 'button' }, 'Add a note')), el('pre', { id: 'preview', tabIndex: 0, hidden: true }))];
}
function drawShared() {
  if (!$('shared')) return;
  const { state, contactError, contactSaved } = sender;
  $('email').setAttribute('aria-describedby', 'emailHelp');
  $('email').disabled = state === 'sending';
  const sent = contactError ? `Results sent. Could not update your email preference. ${contactError}` : contactSaved ? 'Results sent. We’ll email you when your device is supported.' : 'Results sent. Thank you!';
  $('shared').replaceChildren(el('div', { className: 'row' }, el('button', { type: 'submit', className: 'button main', disabled: state === 'sending' }, !agreed ? 'Send my results' : state === 'failed' || contactError ? 'Try again' : 'Send these details'), ...(sender.sent.length ? [button('Delete what I sent', forget)] : [])),
    el('p', { role: 'status' }, !agreed ? 'Nothing was sent.' : { nothing: 'Nothing was sent yet.', sending: 'Sending…', sent, failed: `Not sent: ${sender.error}` }[state]));
}
async function forget() {
  if (!confirm('Delete all results and notification addresses sent from this browser?')) return;
  try { await sender.forget(); email = ''; agreed = agreed && false; draw(); drawSending(); } catch (error) { alert(`Not deleted: ${error.message}`); }
}
function save() { const url = URL.createObjectURL(new Blob([text()], { type: 'application/json' })); el('a', { href: url, download: `pedalconnect-${(form.model || 'capture').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json` }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); }

// --- Drawing ---
function drawStep(focus) {
  const s = step(), title = el('h2', { tabIndex: -1 }, s.key === 'start' ? 'Test your hardware' : s.key === 'devices' ? 'Connect your devices' : s.key === 'finish' ? 'Finished' : s.name);
  $('step').replaceChildren(title, ...s.draw()); if (s.key === 'finish') drawShared(); if (focus) title.focus({ preventScroll: true });
}
function drawMoves() {
  const list = possible(), i = list.indexOf(step()), next = list[i + 1], test = TESTS[at], moves = [];
  if (running) moves.push(button('Stop this test', () => { running.stopped = true; }));
  else if (at !== 'start') {
    if (i > 0) moves.push(button('Back', () => go(list[i - 1].key)));
    if (test && results[at]) moves.push(button('Do it again', () => { delete results[at]; draw(true); }));
    if (test && !results[at]) { if (next) moves.push(button('Skip', () => go(next.key))); moves.push(button('Start the test', () => begin(at), { className: 'button main' })); } else if (next && (at !== 'devices' || ride.devices.length)) moves.push(button(`Next: ${next.name}`, () => go(next.key), { className: at === 'buttons' && board.now ? 'button' : 'button main' }));
  }
  $('moves').replaceChildren(...moves); $('moves').hidden = !moves.length;
}
function draw(focus = false) {
  if (step().why() && !running) at = ride.devices.length || !recorder ? 'devices' : 'finish'; // its device was removed
  if (at === 'buttons') fillBoard(); else stopFinding();
  $('steps').replaceChildren(...steps().map((s, i) => { const why = s.why(), done = s.done(), b = el('button', { type: 'button', disabled: !!why || !!running, onclick: () => go(s.key) }, el('span', { className: 'mark' }, done ? '✓' : String(i + 1)), el('span', { className: 'name' }, s.name, why ? el('small', {}, why) : null)); if (s.key === at) b.ariaCurrent = 'step'; return el('li', { className: done ? 'ok' : '' }, b); }));
  if (!running || focus) drawStep(focus); else if (!$('count')) drawStep(false);
  drawMoves(); drawSending(); drawLive();
}
const cells = new Map();
function fillLive() {
  const now = performance.now();
  for (const [d, b] of cells) {
    const r = d.reader, live = r.pedalling(now), values = [];
    if (d.kinds.has('trainer') || d.kinds.has('power')) values.push(`${live ? whole(r.watts) : '–'} W`);
    if (values.length || d.kinds.has('csc')) values.push(`${live ? whole(r.cadence) : '–'} rpm`);
    if (d.kinds.has('heart')) values.push(`${r.pulse(now) ?? '–'} bpm`);
    if (d.kinds.has('steering')) values.push(r.steer ? `${whole(Math.abs(r.steer) * 100)}% ${r.steer < 0 ? 'left' : 'right'}` : 'Straight');
    if (r.gear) values.push(gearText(r.gear));
    b.textContent = values.join(', ') || 'Ready';
  }
}
function drawLive() {
  cells.clear(); $('live').hidden = !ride.devices.length || at === 'start';
  $('live').replaceChildren(...ride.devices.map((d) => { const b = el('b', {}, '–'); cells.set(d, b); return el('div', {}, b, el('small', {}, d.connected ? d.name : `${d.name}: lost, trying again…`)); }));
  $('simulated').hidden = !sim || !ride.devices.some((d) => Object.values(sim.devices).includes(d.bluetooth)); $('simPress').hidden = at !== 'buttons' || (finding ? !finding.finder || finding.finder.learning : !board.now);
  $('simPress').textContent = finding ? 'Press an unknown button' : 'Press the button asked for';
  fillLive(); // at once: filled later, it would push the page down
}
ride.on('change', () => draw());
setInterval(() => { fillLive(); if ($('chart')) drawChart(); }, 250);

const pedal = () => { if (sim) Object.assign(sim.rider, { watts: +$('simWatts').value, cadence: +$('simCadence').value }); };
$('simWatts').oninput = $('simCadence').oninput = pedal;
// The real Kickr Bike Shift has 12 buttons: 13 is made up
$('simPress').onclick = () => { const id = finding ? 'kickr.13' : board.now?.id; if (!id) return; sim.press(id, true); setTimeout(() => sim.press(id, false), 80); };

// --- Live chart: one minute of power, at most two sources. A device keeps its color. ---
const colors = new Map(), colorOf = (d) => { if (!colors.has(d)) colors.set(d, COLORS.find((c) => !powered().some((o) => o !== d && colors.get(o) === c)) ?? COLORS[1]); return colors.get(d); };
const trace = new Map(), WINDOW = 60000; let pointer = null;
ride.on('data', (d, kind) => { if (kind !== 'trainer' && kind !== 'power') return; if (!trace.has(d)) trace.set(d, []); const list = trace.get(d), now = performance.now(); list.push([now, d.reader.watts ?? 0]); while (list[0][0] < now - WINDOW - 1000) list.shift(); });
function chart() {
  const legend = el('div', { className: 'legend' }, ...powered().slice(0, 2).map((d) => { const s = el('span', {}, d.name); s.style.setProperty('--c', colorOf(d)); return s; }));
  const canvas = el('canvas', { id: 'chart', role: 'img', ariaLabel: 'Power of each source over the last minute. The current values are at the top of the page.', onpointermove: (e) => { pointer = e.offsetX; }, onpointerleave: () => { pointer = null; } });
  return el('div', {}, legend, el('div', { className: 'chart' }, canvas, el('div', { className: 'tip', id: 'tip', hidden: true })));
}
function drawChart() {
  const canvas = $('chart'), g = canvas.getContext('2d'), k = devicePixelRatio || 1, w = canvas.clientWidth, h = canvas.clientHeight, now = performance.now(), left = 44, base = h - 22;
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
addEventListener('beforeunload', (e) => { if (recorder?.events.length > 40 && !simulated && sender.state !== 'sent') e.preventDefault(); }); // a long ride must not vanish with a click
draw();
