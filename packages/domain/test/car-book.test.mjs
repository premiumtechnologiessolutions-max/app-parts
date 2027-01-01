import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths,
  byUrgency,
  checkEntry,
  checkReminder,
  dueState,
  estimateKm,
  isDay,
  papers,
  planFor,
  readLine,
  rounds,
  season,
  today,
  topicOfKind,
  topics,
} from '../src/car-book.mjs';
import { kinds } from '../src/taxonomy.mjs';

const day = '2026-12-22';
const read = line => {
  const r = readLine(line, day);
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== ''));
};
test('one line is read in Arabic, in chat letters, in French and in English', () => {
  for (const [line, expected] of Object.entries({
    'غيرت زيت اليوم 84000 ب 45$': { topic: 'oil', km: 84000, cost: 4500, on: day },
    'غيرت بطارية مبارح ب٩٠ دولار': { topic: 'battery', cost: 9000, on: '2026-12-21' },
    'ghayaret zeit 84000': { topic: 'oil', km: 84000 },
    'ghayart zet mbere7 84 alf b 45$': { topic: 'oil', km: 84000, cost: 4500, on: '2026-12-21' },
    'changed oil today 84,500 km $40': { topic: 'oil', km: 84500, cost: 4000, on: day },
    'vidange hier 92000': { topic: 'oil', km: 92000, on: '2026-12-21' },
    'زيت 84k': { topic: 'oil', km: 84000 },
    'bdalet dweleeb 240$ 77000': { topic: 'tyres', km: 77000, cost: 24000 },
    '3melet wezen dwelib 12.50$': { topic: 'tyres', cost: 1250 },
    '7attet battariye 110$': { topic: 'battery', cost: 11000 },
    'cha7en gaz clim': { topic: 'ac' },
  }))
    assert.deepEqual(read(line), expected, line);
});
test('the longest name wins, and oil with its filter is one job', () => {
  assert.equal(read('زيت فيتاس 120,000 كلم').topic, 'gearbox');
  assert.equal(read('غيرت زيت وفلتر ب 60$').topic, 'oil');
  assert.equal(read('baddal zeit w filter 88000 60$').topic, 'oil');
  assert.equal(read('فلتر هوا').topic, 'filters');
});
test('"every" is about the reminder and not about today', () => {
  assert.deepEqual(read('zet kel 5000 84000'), { topic: 'oil', km: 84000, everyKm: 5000 });
  assert.deepEqual(read('زيت كل ٦ شهور'), { topic: 'oil', everyMonths: 6 });
  assert.deepEqual(read('oil every 6 months 84000'), { topic: 'oil', km: 84000, everyMonths: 6 });
  assert.deepEqual(read('بوجيات كل 60 الف 90 الف كلم'), { topic: 'spark_plugs', km: 90000, everyKm: 60000 });
});
test('a day without a year is the last one for work and the next one for a paper', () => {
  assert.equal(read('زيت 15/11').on, '2026-11-15');
  assert.equal(read('زيت 24/12').on, '2025-12-24');
  assert.deepEqual(read('ميكانيك 15/3'), { topic: 'registration', on: '2027-03-15' });
  assert.deepEqual(read('ta2min 1/6/2027'), { topic: 'insurance', on: '2027-06-01' });
  assert.equal(read('زيت 31/2').on, undefined);
});
test('pounds are never read as dollars or as kilometres', () => {
  for (const line of ['بنزين ب 1500000', 'بنزين 1,500,000 ليرة', 'بنزين مليون ونص'])
    assert.deepEqual(read(line), { topic: 'fuel' }, line);
});
test('what we have no name for keeps the driver’s words, without the verb', () => {
  assert.deepEqual(read('بدلت المراية اليمين ب 25$'), { label: 'المراية اليمين', cost: 2500 });
  assert.deepEqual(read('Changed the wipers 12$'), { label: 'wipers', cost: 1200 });
  assert.deepEqual(read(''), {});
  assert.doesNotThrow(() => readLine('$'.repeat(5000) + ' 9'.repeat(5000), day));
});
test('every kind a topic sells exists, and every kind has a page in the book', () => {
  for (const [k, t] of Object.entries(topics))
    for (const kind of t.kinds) assert.ok(kinds[kind], `${k} ${kind}`);
  for (const parts of Object.values(rounds))
    for (const kind of Object.values(parts)) assert.ok(kinds[kind], kind);
  assert.equal(topicOfKind('oil_filter'), 'oil');
  assert.equal(topicOfKind('side_mirror'), 'other');
  for (const x of [...Object.values(topics), ...Object.values(papers)]) assert.ok(x.ar && x.en);
});

test('days are counted by the calendar', () => {
  assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
  assert.equal(addMonths('2026-12-22', 1), '2027-01-22');
  assert.ok(isDay('2028-02-29') && !isDay('2027-02-29') && !isDay('2027-13-01') && !isDay(null));
  // Eleven at night in London is already tomorrow in Beirut.
  assert.equal(today(new Date('2026-12-22T23:00:00Z')), '2026-12-23');
});
test('the odometer is guessed only from a pace, and never for more than half a year', () => {
  assert.equal(estimateKm(null, day), null);
  assert.deepEqual(estimateKm({ km: 80000, readOn: '2026-11-22', perDay: null }, day), {
    km: 80000,
    sure: false,
    days: 30,
  });
  assert.equal(estimateKm({ km: 80000, readOn: '2026-11-22', perDay: 40 }, day).km, 81200);
  assert.equal(estimateKm({ km: 80000, readOn: '2020-01-01', perDay: 40 }, day).km, 87200);
  assert.ok(estimateKm({ km: 80000, readOn: day, perDay: 40 }, day).sure);
});
const odometer = { km: 84000, readOn: day, perDay: 40 };
const reminder = o => ({ dueKm: null, dueOn: null, everyKm: null, everyMonths: null, ...o });
test('what runs out first decides, and says whether the day is a guess', () => {
  const both = reminder({ dueKm: 85000, everyKm: 5000, dueOn: '2027-06-01', everyMonths: 6 });
  const near = dueState(both, odometer, day);
  assert.deepEqual(
    [near.first, near.kmLeft, near.on, near.about, near.state],
    ['km', 1000, '2027-01-16', true, 'fine'],
  );
  assert.equal(near.ratio, 0.8);
  const far = dueState({ ...both, dueKm: 99000 }, odometer, day);
  assert.deepEqual([far.first, far.on, far.about], ['days', '2027-06-01', false]);
  // Kilometres without an odometer say nothing, and nothing is made up.
  const blind = dueState(reminder({ dueKm: 85000 }), null, day);
  assert.deepEqual([blind.state, blind.kmLeft, blind.on], ['fine', null, null]);
});
test('near and late begin where they should', () => {
  const at = o => dueState(reminder(o), odometer, day).state;
  assert.equal(at({ dueOn: '2027-01-06' }), 'fine');
  assert.equal(at({ dueOn: '2027-01-05' }), 'soon');
  assert.equal(at({ dueOn: day }), 'late');
  assert.equal(at({ dueKm: 84561 }), 'fine');
  assert.equal(at({ dueKm: 84560 }), 'soon');
  assert.equal(at({ dueKm: 84000 }), 'late');
  const list = byUrgency(
    [reminder({ dueOn: '2027-12-01' }), reminder({ dueKm: 83000 }), reminder({ dueOn: '2026-12-30' })],
    odometer,
    day,
  );
  assert.deepEqual(
    list.map(r => r.due.state),
    ['late', 'soon', 'fine'],
  );
});

test('an entry says everything that is wrong at once', () => {
  const good = { topic: 'oil', on: day, km: '84,000', cost: '45', everyKm: '5000', everyMonths: '' };
  assert.deepEqual(checkEntry(good, day), {
    value: {
      topic: 'oil',
      label: '',
      note: '',
      on: day,
      km: 84000,
      cost: 4500,
      everyKm: 5000,
      everyMonths: null,
    },
    errors: {},
  });
  assert.deepEqual(
    checkEntry({ topic: 'spaceship', on: '2026-12-23', km: '-4', cost: 'x', everyKm: 3 }, day).errors,
    {
      topic: 'INVALID_TOPIC',
      on: 'INVALID_DAY',
      km: 'INVALID_KM',
      cost: 'INVALID_COST',
      everyKm: 'INVALID_EVERY',
    },
  );
  assert.deepEqual(checkEntry({ ...good, km: '' }, day).errors, { km: 'KM_FOR_REMINDER' });
  assert.deepEqual(checkEntry({ topic: 'other', on: day }, day).errors, { label: 'INVALID_WHAT' });
  assert.equal(checkEntry({ ...good, km: '٨٤٠٠٠' }, day).value.km, 84000);
});
test('paper renewals offer dates without mileage suggestions or replacement parts', () => {
  for (const topic of Object.keys(papers)) {
    const plan = planFor(topic);
    assert.deepEqual(plan.km, []);
    assert.deepEqual(plan.kinds, []);
    assert.deepEqual(plan.months, topic === 'insurance' ? [6, 12] : [12]);
    assert.ok(plan.ar && plan.en);
  }
  assert.ok(planFor('oil').km.length);
  assert.equal(planFor('constructor'), topics.other);
});

test('a reminder needs something to wait for, and it lies ahead', () => {
  const check = o => checkReminder({ topic: 'insurance', ...o }, day).errors;
  assert.deepEqual(check({ dueOn: '2027-01-01', cost: '300' }), {});
  assert.deepEqual(check({ dueOn: day }), { dueOn: 'INVALID_FUTURE_DAY' });
  assert.deepEqual(check({}), { dueOn: 'INVALID_FUTURE_DAY' });
  assert.deepEqual(check({ dueKm: 90000 }), {});
  assert.deepEqual(check({ dueOn: '2999-01-01' }), { dueOn: 'INVALID_FUTURE_DAY' });
});
test('the round comes before the rain and before the heat', () => {
  assert.deepEqual(season('2026-12-22'), { id: 'winter', year: 2026 });
  assert.deepEqual(season('2027-01-10'), { id: 'winter', year: 2026 });
  assert.deepEqual(season('2027-06-01'), { id: 'summer', year: 2027 });
  assert.equal(season('2027-04-01'), null);
});
