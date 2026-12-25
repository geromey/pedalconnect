import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { answerTo } from '../src/sterzo-codes.js';

test('the table of the Sterzo gives the published bytes', () => {
  const all = Buffer.from(Array.from({ length: 65536 }, (_, question) => answerTo(question)).flat());
  assert.equal(createHash('sha256').update(all).digest('hex'), 'b31d56e06619e908bd853a2ab4397903f87595949d10636866f021c384d9a954');
});
