import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse, run } from '../search.js';
import { load } from '../model.js';

const now = new Date(2026, 11, 25);
// The tests use their own copy of the data, so scheduled updates can't break them.
const events = load(JSON.parse(readFileSync(new URL('./classes.fixture.json', import.meta.url))), JSON.parse(readFileSync(new URL('./notes.fixture.json', import.meta.url))));
const ask = q => { const p = parse(q, events, now), r = run(p.rules, events); return { labels: p.rules.map(r => r.label), ignored: p.ignored, ...r }; };
const cases = [
  ['a date night in February', ['February', 'Couples'], 2],
  ['date night in february under £100', ['£100 or less', 'February', 'Couples'], 1],
  ['What can I do with a 5 year old?', ['Age 5']],
  ['something under £40 for total beginners', ['£40 or less', 'Beginners']],
  ['friday night with friends, bring a bottle', ['Friday', 'Evening', 'Bring your own drinks']],
  ['6 week throwing course in the evening', ['Evening', '6-session course', 'Wheel throwing'], 1],
  ['handbuilding but not evenings', ['not evening', 'Handbuilding']],
  ['make a mug', ['“mug”'], 6],
  ['sushii set', ['“sushi”'], 2],
  ['may', ['May'], 5],
  ['13 feb', ['13 Feb'], 1],
  ['home ed club for my 12 year old', null],
  ['valentines', null, 2],
  ['4 of us on a saturday in march', null],
];
for (const [q, labels, n] of cases) test(q, () => {
  const r = ask(q);
  if (process.env.SHOW) console.log(q, '=>', r.labels, r.ignored, r.hits.length, r.dropped || '', r.hits.slice(0, 3).map(e => e.date + ' ' + e.name));
  if (labels) assert.deepEqual([...r.labels].sort(), [...labels].sort());
  if (n) assert.equal(r.hits.length, n);
  assert.ok(r.hits.length > 0); assert.equal(r.dropped, null);
});
test('offers the closest match when nothing fits', () => { const r = ask('date night under £20'); assert.equal(r.dropped, '£20 or less'); assert.ok(r.hits.length); });
test('says which words it ignored', () => assert.deepEqual(ask('zebra on the wheel').ignored, ['zebra']));
