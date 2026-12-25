// What is tested on a real device, what should work, and what is not integrated.
import { BIKES, PROOF } from './src/index.js';
import { el } from './src/panel.js';
import './config.js';

/** Devices someone has used for real with this library, by key: { date: '2026-12-31', version: '0.1.0', what: 'Buttons and steering' }. Nothing else counts as tested. */
const TESTED = {
  'kickr-shift': { date: '2026-12-25', version: '0.1.0', what: 'power, cadence and all 12 buttons. The resistance follows the slope, to be measured again with the new test' },
  tacx: { date: '2026-12-25', version: '0.1.0', what: 'power, cadence, gear and the two inner buttons, on a Neo Bike Smart T8000. The resistance follows the slope, its exact strength to be confirmed' },
  assioma: { date: '2026-12-25', version: '0.1.0', what: 'power and cadence, 1.6% below a Kickr Bike Shift' },
  play: { date: '2026-12-25', version: '0.1.0', what: 'all buttons and both paddles' },
};

const buttons = (b) => (b.key === 'sb200' ? 'The actions set in the Stages app' : b.buttons === b.read ? `All ${b.read} buttons` : b.buttons ? `${b.read} of its ${b.buttons} buttons` : `${b.read} buttons`);
const smart = BIKES.map((b) => {
  const ready = b.read > 0; // null: read on an assumption
  return { key: b.key, title: b.title, ready, note: b.note, gives: ready ? `${buttons(b)}. Steering: ${b.steers}` : 'Power, cadence and slope, if it follows the standard', knows: ready ? PROOF[b.proof] : b.read === null ? 'Its buttons may answer, but nobody has seen what they send. Leaning is not read' : 'We know no way to read its buttons or its steering' };
});
/** Trainers whose maker or a review says they have FTMS. The sources are in devices/smart-trainers.md. */
const TRAINERS = [
  ['wahoo-new', 'Wahoo Kickr v6, Kickr Move and Kickr Core 2'],
  ['wahoo-core', 'Wahoo Kickr Core, first version', 'Update it first: firmware 1.1.1 or later.'],
  ['wahoo-v5', 'Wahoo Kickr v5 (2020)', 'Update it first: firmware 4.2.1 or later.'],
  ['wahoo-v4', 'Wahoo Kickr v4 (2018)', 'Update it first: firmware 3.5.1 or later.'],
  ['tacx-new', 'Tacx Neo 2, Neo 2T, Neo 3M and Nera'],
  ['tacx-flux', 'Tacx Flux S and Flux 2'],
  ['elite', 'Elite Justo, Justo 2, Avanti, Rivo, Direto XR, Suito, Zumo and Tuo'],
  ['saris', 'Saris H3, H4 and M2'],
  ['zwift-hub', 'Zwift Hub'],
  ['jetblack', 'JetBlack Victory and Volt V2'],
  ['van-rysel', 'Van Rysel D100 and D500', 'One owner of a D500 reports that another app found no slope control.'],
  ['magene', 'Magene T300, T300 Plus and T600'],
].map(([key, title, note]) => ({ key, title, note, trainer: true, ready: true, gives: 'Power, cadence, slope', knows: 'Has Bluetooth FTMS, says its maker or a review' }));
const DEVICES = [
  ...TRAINERS,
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
  { key: 'sterzo', title: 'Elite Sterzo Smart, steering plate', note: 'The first Sterzo, without “Smart”, has no Bluetooth.', ready: true, gives: 'Steering', knows: PROOF.described },
  { key: 'rizer', title: 'Elite Rizer, steering and slope', note: 'PedalConnect does not raise the wheel.', ready: true, gives: 'Steering', knows: PROOF.described },
  { key: 'turn-block', title: 'JetBlack Smart Turn Block, steering plate', gives: 'Nothing yet', knows: 'It uses Bluetooth, but we have not found its format' },
  { key: 'speed', title: 'Wheel speed sensors', gives: 'Nothing yet', knows: 'The Pain Cave records them, but the library does not read them' },
  { key: 'tacx-old', title: 'Tacx Neo, Flow, Vortex, Bushido and Genius', gives: 'Power and cadence, no slope', knows: 'Garmin lists them as power meters without FTMS' },
  { key: 'snap', title: 'Wahoo Kickr Snap', gives: 'Power, if it is also a power meter', knows: 'We found no trace of FTMS in its firmware notes' },
  { key: 'hammer', title: 'CycleOps Hammer and H2', gives: 'Power, if it is also a power meter', knows: 'Sources disagree on whether they have FTMS' },
  { key: 'old', title: 'Other trainers without FTMS', gives: 'Power and cadence, if they are also a power meter', knows: 'Each maker has its own language. None is integrated' },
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
group('trainers', 'Smart trainers, not tested yet', 'They should work, but nobody has tried them with PedalConnect. Have one? Test your hardware takes five to ten minutes.', others.filter((d) => d.trainer));
group('waiting', 'Other devices that should work, not tested yet', 'The library reads them, but nobody has tried it with a real one. The surest come first.', others.filter((d) => d.ready && !d.trainer).sort((a, b) => SURE.indexOf(a.knows) - SURE.indexOf(b.knows)));
group('missing', 'Not integrated yet', 'A recording made in the Pain Cave helps us add them.', others.filter((d) => !d.ready));
