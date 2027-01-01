// The French of the site: nothing forgotten, and what changes stays right.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { translator } from '../site/i18n.js';
import { FRENCH } from '../site/fr.js';
import { BIKES, PROOF, LAYOUTS } from '../src/index.js';
import { BUILT_IN, everyButton } from '../src/buttons.js';

const t = translator(FRENCH), plain = (text) => t(text).replaceAll('\u00a0', ' ');
const SAME = /^(GitHub|npm|PedalConnect|Français|Cadence|Actions|Menu|Note|[\d.,–?%\s]+|(\d+|–) ?(W|km\/h|bpm|%)|W|km\/h|bpm|.*\d+ W|PedalConnect\.createRide\(\)|ride\.read\(\)|dist\/pedalconnect\.js)$/; // the same in both languages

test('every text of the pages is in French', () => {
  for (const page of ['index', 'bikes', 'compatible', 'cave', '404']) {
    const html = readFileSync(new URL(`../site/${page}.html`, import.meta.url), 'utf8').replace(/<(pre|script|svg)[^]*?<\/\1>/g, '');
    const texts = [...html.replace(/<!doctype[^>]*>/, '').matchAll(/>([^<]+)</g), ...html.matchAll(/(?:aria-label|placeholder|title|name="description" content)="([^"]+)"/g)].map((m) => m[1].trim()).filter(Boolean);
    assert.ok(texts.length > 10);
    for (const text of texts) assert.ok(SAME.test(text) || t(text) !== text, `${page}.html: ${text}`);
  }
});

test('every button, bike and proof of the library is in French', () => {
  const brands = new Set(['Menu', ...LAYOUTS.map((l) => l.title), ...BIKES.map((b) => b.title)]);
  const texts = [...LAYOUTS.flatMap((l) => [l.about, l.keeps, ...everyButton(l).map((b) => b.name)]), ...BIKES.flatMap((b) => [b.steers, ...b.note.split(/(?<=\.) /)]), ...Object.values(PROOF), ...Object.values(BUILT_IN).map((a) => a.name)].filter(Boolean);
  for (const text of texts) assert.ok(brands.has(text) || t(text) !== text, text);
});

test('what changes in a text is kept, or translated too', () => {
  assert.equal(plain('KICKR 12: lost, trying again…'), 'KICKR 12 : déconnecté, nouvel essai…');
  assert.equal(plain('Chainring 2/2 · Sprocket 3/13'), 'Plateau 2/2 · Pignon 3/13');
  assert.equal(plain('Power, cadence, buttons, gear, resistance'), 'Puissance, cadence, boutons, vitesse engagée, résistance');
  assert.equal(plain('180 W, 85 rpm'), '180 W, 85 tr/min');
  assert.equal(plain('Next, in 5 s: 2% slope. Same gear, same cadence'), 'Ensuite, dans 5 s : Pente de 2 %. Même vitesse, même cadence');
  assert.equal(plain('Easy pace, steady, 60 s'), 'Allure facile, régulière, 60 s');
  assert.equal(plain('2% slope. Same gear, same cadence, 25 s'), 'Pente de 2 %. Même vitesse, même cadence, 25 s');
  assert.equal(plain('All 12 buttons. Steering: Inner buttons'), 'Les 12 boutons. Direction : Boutons intérieurs');
  assert.equal(plain('Tested on 2026-12-25, version 0.1.0: 10 buttons and 2 paddles'), 'Testé le 25/12/2026, version 0.1.0 : 10 boutons et 2 palettes');
  assert.equal(plain('Tested on 2026-12-25, version 0.1.0'), 'Testé le 25/12/2026, version 0.1.0');
  assert.equal(plain('Two power sources: Assioma: 1.6% less than KICKR.'), 'Deux sources de puissance : Assioma : 1,6 % de moins que KICKR.');
  assert.equal(plain('Not sent: Too many recordings. Try again later. The recording is still here.'), 'Non envoyé : Trop d’enregistrements. Réessayez plus tard. L’enregistrement est toujours ici.');
  assert.equal(plain('Left: next to the Bell'), 'Gauche : next to the Bell'); // the rider's own words
  assert.equal(plain('Buttons. If its buttons stop answering, Zwift has locked it: remove it here, connect it in the Zwift app, close Zwift, then add it again'), 'Boutons. Si ses boutons ne répondent plus, Zwift l’a verrouillé : retirez-le ici, connectez-le dans l’application Zwift, fermez Zwift, puis ajoutez-le de nouveau');
  assert.equal(plain('Zwift Click does not show its buttons. Zwift may have locked it: connect it in the Zwift app, close Zwift, then try again.'), 'Zwift Click ne montre pas ses boutons. Zwift l’a peut-être verrouillé : connectez-le dans l’application Zwift, fermez Zwift, puis réessayez.');
  assert.equal(plain('+1.2%'), '+1,2 %');
  assert.equal(t('  Remove '), '  Retirer ');
  assert.equal(t('Some Device 4.2.1'), 'Some Device 4.2.1');
});

test('a French text is not translated again', () => {
  for (const from of Object.keys(FRENCH)) { const to = t(from); assert.equal(t(to), to); }
});
