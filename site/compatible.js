// What is tested on a real device, what should work, and what is not integrated.
import { BIKES, PROOF } from './src/index.js';
import { el } from './src/panel.js';
import './config.js';

/** Devices someone has used for real with this library, by key: { date: '2026-12-31', version: '0.1.0', what: 'Buttons and steering' }. Nothing else counts as tested. */
const TESTED = {
  'kickr-shift': { date: '2026-12-25', version: '0.1.0', what: 'power, cadence and all 12 buttons. The resistance follows the slope, to be measured again with the new test' },
  assioma: { date: '2026-12-25', version: '0.1.0', what: 'power and cadence, 1.6% below a Kickr Bike Shift' },
  play: { date: '2026-12-25', version: '0.1.0', what: 'all buttons and both paddles' },
};

const buttons = (b) => (b.key === 'sb200' ? 'The actions set in the Stages app' : b.buttons === b.read ? `All ${b.read} buttons` : b.buttons ? `${b.read} of its ${b.buttons} buttons` : `${b.read} buttons`);
const smart = BIKES.map((b) => {
  const ready = b.read > 0; // null: read on an assumption
  return { key: b.key, title: b.title, ready, note: b.note, gives: ready ? `${buttons(b)}. Steering: ${b.steers}` : 'Power, cadence and slope, if it follows the standard', knows: ready ? PROOF[b.proof] : b.read === null ? 'Its buttons may answer, but nobody has seen what they send. Leaning is not read' : 'We know no way to read its buttons or its steering' };
});
const DEVICES = [
  ...smart,
  { key: 'assioma', title: 'Favero Assioma pedals', ready: true, gives: 'Power, cadence', knows: PROOF.recorded },
  { key: 'play', title: 'Zwift Play, older firmware', ready: true, gives: 'Buttons, steering, braking', knows: PROOF.recorded },
  { key: 'play-new', title: 'Zwift Play, recent firmware', ready: true, gives: 'Buttons, steering, braking', knows: PROOF.published },
  { key: 'ftms', title: 'Other trainers with Bluetooth FTMS', ready: true, gives: 'Power, cadence, slope', knows: 'The Bluetooth standard' },
  { key: 'power', title: 'Other Bluetooth power meters', ready: true, gives: 'Power, cadence', knows: 'The Bluetooth standard' },
  { key: 'cadence', title: 'Bluetooth cadence sensors (CSC)', ready: true, gives: 'Cadence from crank turns', knows: 'The Bluetooth standard' },
  { key: 'heart', title: 'Bluetooth heart rate straps', ready: true, gives: 'Heart rate', knows: 'The Bluetooth standard' },
  { key: 'ride-new', title: 'Zwift Ride, second version', gives: 'Nothing until Zwift has unlocked it', knows: 'It stays silent for other apps' },
  { key: 'click', title: 'Zwift Click', gives: 'Nothing yet', knows: 'Not looked into' },
  { key: 'plate', title: 'Steering plates, such as the Elite Sterzo', gives: 'Nothing yet', knows: 'Not looked into' },
  { key: 'speed', title: 'Wheel speed sensors', gives: 'Nothing yet', knows: 'The Pain Cave records them, but the library does not read them' },
  { key: 'old', title: 'Trainers without FTMS', gives: 'Power and cadence, if they are also a power meter', knows: 'Each maker has its own language. None is integrated' },
  { key: 'ant', title: 'Devices with ANT+ only', gives: 'Nothing', knows: 'PedalConnect only uses Bluetooth' },
];

const SURE = [PROOF.recorded, PROOF.published, 'The Bluetooth standard', PROOF.described]; // the surest first
const row = (d) => { const done = TESTED[d.key]; return el('tr', {}, el('td', {}, d.title, el('small', {}, d.note ?? '')), el('td', {}, d.gives), el('td', {}, done ? `Tested on ${done.date}, version ${done.version}: ${done.what}` : d.knows)); };
function group(id, title, about, list) {
  const count = el('span', {}, String(list.length));
  document.getElementById(id).append(el('tr', {}, el('th', { colSpan: 3, scope: 'rowgroup' }, el('h2', {}, `${title} `, count), el('p', {}, about))), ...list.map(row));
}
const tested = DEVICES.filter((d) => TESTED[d.key]), others = DEVICES.filter((d) => !TESTED[d.key]);
group('tested', 'Compatible and tested', tested.length ? 'Someone has used them for real with PedalConnect.' : 'Nothing yet: the first real tests are starting. Yours can be the first.', tested);
group('waiting', 'Should work, not tested yet', 'The library reads them, but nobody has tried it with a real one. The surest come first.', others.filter((d) => d.ready).sort((a, b) => SURE.indexOf(a.knows) - SURE.indexOf(b.knows)));
group('missing', 'Not integrated yet', 'A recording made in the Pain Cave helps us add them.', others.filter((d) => !d.ready));
