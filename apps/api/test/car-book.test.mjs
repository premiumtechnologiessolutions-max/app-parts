import test from 'node:test';
import assert from 'node:assert/strict';
import { createCarBook } from '../src/car-book.mjs';
import { calendar } from '../src/car-calendar.mjs';
import { awake, createDueReminders } from '../src/due-reminders.mjs';
import { createPlaces } from '../src/places.mjs';

const id = '00000000-0000-4000-8000-000000000001',
  ctx = { accountId: id };
const untouched = { query: () => assert.fail('queried') };
const failing = (code, detail) => ({
  query: async () => {
    throw Object.assign(new Error('x'), { code, detail });
  },
});
const entry = { topic: 'oil', on: '2020-01-01', km: 80000 };

test('a wrong entry, a strange id or a made-up link never reaches the database', async () => {
  const book = createCarBook(untouched);
  await assert.rejects(book.addEntry(ctx, id, { topic: 'x' }), { code: 'INVALID_TOPIC', status: 422 });
  await assert.rejects(book.addEntry(ctx, 'x', entry), { code: 'NOT_FOUND' });
  await assert.rejects(book.addEntry(ctx, id, null), { status: 422 });
  await assert.rejects(book.setReminder(ctx, id, { topic: 'insurance', dueOn: '2001-01-01' }), {
    status: 422,
  });
  await assert.rejects(book.setOdometer(ctx, id, { km: 'lots' }), { code: 'INVALID_KM' });
  await assert.rejects(book.removeEntry(ctx, id, "'"), { code: 'NOT_FOUND' });
  await assert.rejects(book.shared('short'), { code: 'NOT_FOUND' });
});
test('every statement about a car names its owner', async () => {
  const asked = [];
  const book = createCarBook({
    query: async (sql, args) => {
      asked.push([sql, args]);
      return { rows: [] };
    },
  });
  await assert.rejects(book.book(ctx, id), { status: 404 });
  await assert.rejects(book.calendar(ctx, id, 'ar'), { status: 404 });
  await assert.rejects(book.share(ctx, id), { status: 404 });
  await assert.rejects(book.removeReminder(ctx, id, id), { status: 404 });
  await book.addEntry(ctx, id, entry);
  await book.unshare(ctx, id);
  for (const [sql, args] of asked)
    assert.ok(/owner_id=|add_car_entry\(\$1/.test(sql) && args.includes(id), sql);
});
test('an odometer that goes backwards names the reading in the way', async () => {
  const book = createCarBook(failing('AP009', '{"km": 84000, "on": "2026-12-01"}'));
  await assert.rejects(book.addEntry(ctx, id, entry), {
    code: 'KM_BACKWARDS',
    status: 422,
    fields: { km: 'KM_BACKWARDS', nearKm: '84000', nearOn: '2026-12-01' },
  });
});
test('a buyer sees the work and the kilometres, never the owner, a cost, a note or a paper', async () => {
  const asked = [];
  const book = createCarBook({
    query: async (sql, args) => {
      asked.push([sql, args]);
      return { rows: asked.length === 1 ? [{ id, make: 'Kia', odometer: null }] : [] };
    },
  });
  const seen = await book.shared('A'.repeat(22));
  assert.deepEqual(seen, { car: { make: 'Kia' }, odometer: null, entries: [] });
  for (const [sql] of asked) assert.doesNotMatch(sql, /cost_minor|description|nickname|owner_id/);
  assert.ok(asked[1][1][1].includes('insurance') && asked[1][1][1].includes('fuel'));
});

const reminder = o => ({
  id,
  topic: 'oil',
  label: '',
  dueKm: null,
  dueOn: null,
  everyKm: null,
  everyMonths: null,
  ...o,
});
const car = { make: 'Kia', makeAr: 'كيا', model: 'Rio', modelAr: 'ريو', year: 2019 };
test('the calendar has one event for each thing that can be dated, and lines a phone can read', () => {
  const file = calendar({
    car,
    lang: 'ar',
    day: '2026-12-22',
    odometer: { km: 84000, readOn: '2026-12-22', perDay: 40 },
    reminders: [
      reminder({ dueKm: 85000, everyKm: 5000 }),
      reminder({ id: 'late', topic: 'insurance', dueOn: '2026-01-01' }),
      reminder({ id: 'own', topic: 'other', label: 'شغلة; طويلة, '.repeat(8), dueOn: '2027-03-01' }),
    ],
  });
  assert.equal(file.match(/BEGIN:VEVENT/g).length, 3);
  assert.match(file, /DTSTART;VALUE=DATE:20270116\r\n/);
  assert.match(file, /DTSTART;VALUE=DATE:20261223\r\n/, 'something late is for tomorrow');
  assert.match(file, /شغلة\\; طويلة\\,/);
  for (const line of file.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.doesNotMatch(file, /[^\r]\n/);
  const blind = calendar({
    car,
    lang: 'en',
    day: '2026-12-22',
    odometer: null,
    reminders: [reminder({ dueKm: 9000 })],
  });
  assert.doesNotMatch(blind, /VEVENT/);
});

test('nobody is told at night, and each state is told once', async () => {
  assert.ok(awake(new Date('2026-12-22T08:00:00Z')) && !awake(new Date('2026-12-22T01:00:00Z')));
  assert.ok(!awake(new Date('2026-12-22T18:30:00Z')), 'half past eight in the evening');
  const asleep = createDueReminders({ client: untouched, clock: () => new Date('2026-12-22T01:00:00Z') });
  assert.equal(await asleep(), 0);
  const asked = [];
  const round = createDueReminders({
    clock: () => new Date('2026-12-22T08:00:00Z'),
    client: {
      query: async (sql, args) => {
        asked.push(args);
        return {
          rows: /FROM looked/.test(sql)
            ? [
                {
                  car: id,
                  odometer: { km: 84000, readOn: '2026-12-22', perDay: 40 },
                  reminders: [
                    reminder({ id: 'near', dueKm: 84100, told: 'none' }),
                    reminder({ id: 'told', dueKm: 84100, told: 'soon' }),
                    reminder({ id: 'late', dueOn: '2026-12-01', told: 'soon' }),
                    reminder({ id: 'far', dueOn: '2027-12-01', told: 'none' }),
                  ],
                },
              ]
            : [],
        };
      },
    },
  });
  assert.equal(await round(), 1);
  assert.deepEqual(asked, [
    ['2026-12-22'],
    [
      ['near', 'late'],
      ['soon', 'late'],
    ],
  ]);
});

test('the directory refuses what it cannot check', async () => {
  const places = createPlaces(untouched);
  await assert.rejects(places.list(new URLSearchParams('kind=spaceship')), { code: 'INVALID_FILTER' });
  await assert.rejects(places.suggest(ctx, {}), { code: 'INVALID_SERVICE', status: 422 });
  await assert.rejects(places.report(ctx, id, { reason: 'rude' }), { status: 404 });
  await assert.rejects(places.keepPerson(ctx, { kind: 'tow' }), { status: 422 });
  await assert.rejects(
    createPlaces(failing('54000')).suggest(ctx, {
      kinds: ['tow'],
      placeName: 'Tow',
      governorate: 'beirut',
      area: 'Hamra',
      phone: '70123456',
    }),
    { code: 'ENOUGH_SUGGESTIONS', status: 409 },
  );
});
