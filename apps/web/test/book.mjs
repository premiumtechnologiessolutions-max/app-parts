// Drives the car's book in a real browser against a real database: one line becomes an entry and a reminder, a slip of
// the finger is caught, a paper is about to end, the phone is told once, a buyer reads the history. Then the
// directory: a customer suggests someone, an admin calls and lists them, and their number works without a signal.
// Needs the same as e2e.mjs. The notification is followed to the phone when PUSH_TEST_ORIGIN is set.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import pg from 'pg';
import { chromium } from 'playwright';
import { createReceiver } from '../../api/test/push-receiver.mjs';
import { createDueReminders } from '../../api/src/due-reminders.mjs';
import { addDays, today } from '../../../packages/domain/src/car-book.mjs';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000',
  shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined }),
  errors = [];
const open = async (o = {}) => {
  const c = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: 'block',
      ...o,
    }),
    p = await c.newPage();
  p.setDefaultTimeout(10000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => /Content Security Policy/.test(m.text()) && errors.push(m.text()));
  return p;
};
const snap = async (p, name) => {
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(over <= 0, `${name} overflows by ${over}px`);
  if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};
const toast = (p, words) => p.locator('.toast', { hasText: words }).waitFor();
const yes = p => p.locator('dialog [value=yes]').click();
const call = async (p, method, path, data) => {
  const r = await p.context().request.fetch(base + path, { method, headers: { 'X-App-Parts': '1' }, data });
  assert.ok(r.ok(), `${method} ${path}: ${r.status()} ${await r.text()}`);
  return (await r.json()).data;
};
const until = async (what, check) => {
  for (let i = 0; i < 150; i++) {
    const got = await check();
    if (got) return got;
    await new Promise(r => setTimeout(r, 100));
  }
  assert.fail(`never happened: ${what}`);
};
const pick = (p, name, value) => p.locator(`.choices label:has([name="${name}"][value="${value}"])`).click();
const { pushKey } = (await (await fetch(base + '/v1/shop/config')).json()).data,
  pushOrigin = pushKey && process.env.PUSH_TEST_ORIGIN;
const phone = createReceiver(),
  phonePath = '/book-' + Date.now(),
  received = [];
const pushService = createServer(async (req, res) => {
  const parts = [];
  for await (const c of req) parts.push(c);
  if (req.url !== phonePath) return res.writeHead(410).end();
  received.push(phone.read(Buffer.concat(parts)));
  res.writeHead(201).end();
});
if (pushOrigin) await new Promise(r => pushService.listen(new URL(pushOrigin).port, '127.0.0.1', r));
const stamp = String(Date.now()).slice(-6),
  nickname = `سيارة سرّية ${stamp}`,
  note = `عند أبو علي ${stamp}`;
try {
  // Somebody without a car sees nothing about a book, and downloads none of it.
  const driver = await open(),
    asked = [];
  driver.on('request', r => asked.push(r.url()));
  await driver.goto(base + '/');
  await driver.locator('.spots').waitFor();
  // Wait for the idle emergency prefetch and its imports before checking for accidental book downloads.
  await driver.waitForFunction(() =>
    performance.getEntriesByType('resource').some(r => r.name.endsWith('/js/service-components.js')),
  );
  await driver.evaluate(async () => {
    const url = performance
      .getEntriesByType('resource')
      .find(r => r.name.endsWith('/js/service-components.js')).name;
    await import(url);
  });
  assert.equal(await driver.locator('[data-quick]').count(), 0);
  assert.ok(!asked.some(u => /book|car-book/.test(u)), 'the book came without a car');

  // A car, and one line on the home screen.
  const corolla = (await call(driver, 'GET', '/v1/shop/vehicles/years?make=Toyota&model=Corolla')).find(
    c => c.year === 2016,
  );
  await call(driver, 'POST', '/v1/session');
  const car = await call(driver, 'POST', '/v1/me/vehicles', { variantId: corolla.id, nickname });
  await driver.goto(base + '/');
  await driver.locator('#line').pressSequentially('ghayaret zeit mbere7 84000 b 45$');
  const read = await driver.locator('.read').textContent();
  for (const x of ['غيار زيت', '84,000', '$45']) assert.ok(read.includes(x), read);
  await snap(driver, 'home-line');
  await driver.locator('#line').press('Enter');
  await driver.locator('[data-entry]').waitFor();
  assert.ok(driver.url().endsWith('/garage/' + car.id));
  assert.equal(await driver.locator('#km').inputValue(), '84000');
  assert.equal(await driver.locator('#cost').inputValue(), '45');
  const oilDay = await driver.locator('#on').inputValue();
  assert.equal(oilDay, addDays(today(), -1));

  // The reminder is the driver's choice, so it is asked for and never assumed.
  await driver.locator('[data-entry] .btn.wide').click();
  await driver.locator('#remind-e:not([hidden])').waitFor();
  await driver.locator('#note').fill(note);
  await pick(driver, 'everyKm', 5000);
  await pick(driver, 'everyMonths', 6);
  // A change of language keeps the page that is being written.
  await driver.locator('.lang').click();
  await driver.locator('h2', { hasText: 'Oil change' }).waitFor();
  assert.equal(await driver.locator('#note').inputValue(), note);
  assert.ok(await driver.locator('[name=everyKm][value="5000"]').isChecked());
  await driver.locator('.lang').click();
  await driver.locator('h2', { hasText: 'غيار زيت' }).waitFor();
  await snap(driver, 'form');
  await driver.locator('[data-entry] .btn.wide').click();
  await toast(driver, 'منذكّرك حوالي');
  await driver.locator('.due', { hasText: 'غيار زيت' }).waitFor();
  assert.equal(await driver.locator('[data-entry]').count(), 0);

  // A slip of the finger: an odometer that would have gone backwards. The reading in the way is named.
  await driver.locator('#line').fill('بريك 48000 70$');
  await driver.locator('[data-quick] .btn').click();
  await pick(driver, 'everyKm', '');
  await driver.locator('[data-entry] .btn.wide').click();
  await driver.locator('#km-e', { hasText: '84,000' }).waitFor();
  await driver.locator('#km').fill('84020');
  await driver.locator('[data-entry] .btn.wide').click();
  await driver.locator('.booklog .entry', { hasText: 'بريك' }).waitFor();
  assert.equal(await driver.locator('.due').count(), 1, 'no reminder was asked for');

  // Something of their own, by its own name.
  await driver.locator('#line').fill('صلحت الزمور 15$');
  await driver.locator('[data-quick] .btn').click();
  assert.equal(await driver.locator('#label').inputValue(), 'الزمور');
  await driver.locator('[data-cancel]').click();

  // A paper about to end, and what it cost.
  await driver.locator('[data-topic=insurance]').last().click();
  await driver.locator('#dueOn').fill(addDays(today(), 9));
  await driver.locator('#cost').fill('220');
  await driver.locator('[data-entry] .btn.wide').click();
  await driver.locator('.due.soon', { hasText: 'تأمين' }).waitFor();
  // The oil change was yesterday in Beirut. On January 1 it belongs to the previous year.
  const year = Number(today().slice(0, 4));
  const oilYear = Number(oilDay.slice(0, 4));
  const { spent } = await call(driver, 'GET', '/v1/me/cars/' + car.id);
  assert.equal(
    spent.reduce((total, row) => total + Number(row.cost), 0),
    33500,
  );
  assert.ok(spent.some(row => row.topic === 'oil' && row.year === oilYear && Number(row.cost) === 4500));
  assert.ok((await driver.locator('.sumline .label').textContent()).includes(String(year)));
  assert.equal(await driver.locator('.sumline .price').textContent(), oilYear === year ? '$335' : '$290');

  // The odometer moves on: the oil is near now, and the car on its road with it.
  await driver.locator('[data-odo]').click();
  await driver.locator('#newKm').fill('88800');
  await driver.locator('[data-odometer] .btn').click();
  await toast(driver, 'انحفظ العدّاد');
  await driver.locator('.due.soon', { hasText: 'غيار زيت' }).waitFor();
  await snap(driver, 'book');
  await driver.goto(base + '/');
  await driver.locator('.due.soon').nth(1).waitFor(); // drawn, and only then counted
  assert.equal(await driver.locator('.due.soon').count(), 2);
  assert.match(await driver.locator('.kms').first().textContent(), /88,800/);

  // The phone is told once, about both, and tapping it opens the book.
  const morning = () => new Date(today() + 'T08:00:00Z'),
    remind = createDueReminders({ client: db, clock: morning });
  if (pushOrigin) {
    await call(driver, 'POST', '/v1/me/push', {
      endpoint: pushOrigin + phonePath,
      p256dh: phone.p256dh,
      auth: phone.auth,
      lang: 'ar',
    });
    await until('hello', () => received.length === 1);
    assert.ok((await remind()) >= 1);
    const told = await until('the notice', () => received[1]);
    assert.match(told.title, /كورولا/);
    assert.match(told.body, /تأمين/);
    assert.match(told.body, /غيار زيت/);
    assert.equal(told.url, '/garage/' + car.id);
    assert.ok(!JSON.stringify(told).includes(nickname), 'a lock screen is public');
    await db.query('UPDATE car_reminders SET checked_on=NULL WHERE vehicle_id=$1', [car.id]);
    await remind();
    const { rows } = await db.query(
      "SELECT count(*)::int AS n FROM push_deliveries WHERE notice='due' AND vehicle_id=$1",
      [car.id],
    );
    assert.equal(rows[0].n, 1, 'told twice');
  }
  // Every other phone has a calendar.
  const file = await driver.context().request.get(`${base}/v1/me/cars/${car.id}/reminders.ics?lang=ar`);
  assert.match(file.headers()['content-type'], /^text\/calendar/);
  assert.match(
    await file.text(),
    new RegExp('DTSTART;VALUE=DATE:' + addDays(today(), 9).replaceAll('-', '')),
  );

  // It was done again: last time's choice is already made, and the reminder starts over.
  await driver.goto(`${base}/garage/${car.id}`);
  await driver.locator('.due', { hasText: 'غيار زيت' }).locator('[data-done]').click();
  assert.ok(await driver.locator('[name=everyKm][value="5000"]').isChecked());
  await driver.locator('#km').fill('88900');
  await driver.locator('[data-entry] .btn.wide').click();
  await driver.locator('.due.fine', { hasText: 'غيار زيت' }).waitFor();

  // A service already paid for is counted once. The driver's other outlays stay private.
  const expensesPath = '/v1/me/cars/' + car.id + '/expenses';
  const payment = {
    id: crypto.randomUUID(),
    category: 'parking',
    currency: 'USD',
    amount: '12.35',
    on: today(),
  };
  const paid = await Promise.all([
    call(driver, 'POST', expensesPath, payment),
    call(driver, 'POST', expensesPath, payment),
  ]);
  assert.equal(paid[0].id, paid[1].id);
  const ledger = await call(driver, 'GET', expensesPath);
  assert.equal(ledger.entries.filter(e => e.id === payment.id).length, 1);
  assert.ok(
    ledger.summary.some(s => s.source === 'book' && s.category === 'insurance' && s.amount === '22000'),
  );
  await driver.goto(base + '/garage/' + car.id + '/expenses');
  const expenseForm = driver.locator('[data-expense]');
  await expenseForm.locator('select[name=currency]').selectOption('LBP');
  await expenseForm.locator('[data-amount]').fill('43.5');
  await expenseForm.locator('button').click();
  await driver.locator('#expense-error').waitFor();
  await expenseForm.locator('[data-amount]').fill('١٢٣٤٥٦٧');
  await driver.locator('.lang').click();
  await driver.locator('html[lang=en]').waitFor();
  await driver.locator('h1', { hasText: 'Vehicle expenses' }).waitFor();
  assert.equal(await expenseForm.locator('[data-amount]').inputValue(), '١٢٣٤٥٦٧');
  assert.equal(await expenseForm.locator('[name=currency]').inputValue(), 'LBP');
  await driver.locator('.lang').click();
  await driver.locator('h1', { hasText: 'مصاريف السيارة' }).waitFor();
  await expenseForm.locator('button').click();
  await driver.locator('[data-summary]', { hasText: '1,234,567 LBP' }).waitFor();
  const download = driver.waitForEvent('download');
  await driver.locator('[data-csv]').click();
  assert.equal((await download).suggestedFilename(), '961-' + today().slice(0, 4) + '.csv');
  await snap(driver, 'expenses');
  await driver.goto(base + '/');
  await driver.locator('.spend-link', { hasText: '1,234,567 LBP' }).waitFor();
  await driver.locator('[data-type]').click();
  await driver.reload();
  await driver.locator('[data-type][aria-pressed=true]').waitFor();
  await snap(driver, 'large');
  const checkHeader = async () => {
    for (const width of [460, 390, 381, 380, 360, 320]) {
      await driver.setViewportSize({ width, height: 740 });
      const good = await driver.locator('.top .lang').evaluate(async button => {
        await document.fonts.ready;
        const label = document.createRange();
        label.selectNodeContents(button);
        const box = button.getBoundingClientRect();
        return (
          label.getBoundingClientRect().height <= parseFloat(getComputedStyle(button).lineHeight) + 1 &&
          button.scrollWidth <= button.clientWidth + 1 &&
          box.width >= 44 &&
          box.height >= 44 &&
          document.documentElement.scrollWidth <= innerWidth
        );
      });
      assert.ok(good, 'Language switch must fit on one line at ' + width);
      const readable = await driver.locator('.finder input[name=q]').evaluate(input => {
        const style = getComputedStyle(input);
        const ink = document.createElement('canvas').getContext('2d');
        ink.font = style.font;
        const space =
          input.getBoundingClientRect().width -
          parseFloat(style.paddingLeft) -
          parseFloat(style.paddingRight);
        return ink.measureText(input.placeholder).width <= space;
      });
      assert.ok(readable, 'Search hint must fit at ' + width);
    }
  };
  await checkHeader();
  await snap(driver, 'large-320');
  await driver.locator('.lang').click();
  await driver.locator('html[lang=en]').waitFor();
  await checkHeader();
  await snap(driver, 'large-en-320');
  await driver.locator('.lang').click();
  await driver.locator('html[lang=ar]').waitFor();
  await driver.setViewportSize({ width: 390, height: 844 });
  await driver.locator('[data-type]').click();
  await driver.locator('.meter-link').click();
  await driver.locator('#newKm').waitFor();
  await driver.goto(base + '/garage/' + car.id);
  // A buyer reads what was done, and nothing that is the owner's business.
  await driver.locator('[data-share]').click();
  const link = await driver.locator('#link').inputValue();
  const buyer = await open();
  await buyer.goto(link);
  await buyer.locator('.booklog').waitFor();
  const seen = JSON.stringify(await call(buyer, 'GET', '/v1/shop/history/' + link.split('/').at(-1)));
  assert.match(await buyer.locator('main').textContent(), /88,900/);
  for (const secret of [
    nickname,
    note,
    payment.id,
    '1234567',
    'spending',
    '4500',
    '22000',
    'insurance',
    car.id,
  ])
    assert.ok(!seen.includes(secret), `the buyer can see ${secret}`);
  await snap(buyer, 'buyer');
  await driver.locator('[data-unshare]').click();
  await yes(driver);
  await toast(driver, 'وقف الرابط');
  await buyer.reload();
  await buyer.locator('.empty h2').waitFor();
  // Another person's car is nobody's.
  await call(buyer, 'POST', '/v1/session');
  for (const [method, path] of [
    ['GET', ''],
    ['GET', '/reminders.ics'],
    ['GET', '/expenses'],
    ['DELETE', '/expenses/' + payment.id],
    ['POST', '/share'],
  ]) {
    const r = await buyer
      .context()
      .request.fetch(`${base}/v1/me/cars/${car.id}${path}`, { method, headers: { 'X-App-Parts': '1' } });
    assert.equal(r.status(), 404, method + path);
  }
  const isolated = await buyer
    .context()
    .request.post(base + expensesPath, { headers: { 'X-App-Parts': '1' }, data: payment });
  assert.equal(isolated.status(), 404);
  await driver.goto(base + '/garage/' + car.id + '/expenses');
  await driver.locator('[data-remove-expense="' + payment.id + '"]').click();
  await yes(driver);
  await driver.locator('[data-remove-expense="' + payment.id + '"]').waitFor({ state: 'detached' });
  assert.ok(!(await call(driver, 'GET', expensesPath)).entries.some(r => r.id === payment.id));
  await driver.goto(base + '/garage/' + car.id);
  await driver.locator('.booklog').waitFor();
  const rows = driver.locator('[data-erase]'),
    before = await rows.count();
  await rows.first().click();
  await yes(driver);
  await toast(driver, 'انمحت');
  assert.equal(await rows.count(), before - 1);

  // The next phone opens the same garage with a code that works once. A stranger's guess opens nothing.
  await driver.goto(base + '/garage');
  await driver.locator('[data-move] summary').click();
  await driver.locator('[data-make]').click();
  const code = await driver.locator('p.code').textContent();
  await snap(driver, 'garage-code');
  const second = await open();
  await second.goto(base + '/garage');
  await second.locator('#code').fill('WRONG123');
  await second.locator('[data-move] form .btn').click();
  await second.locator('#code-e:not([hidden])').waitFor();
  await second.locator('#code').fill(code.toLowerCase());
  await second.locator('[data-move] form .btn').click();
  await second.locator('.carcard', { hasText: nickname }).locator('a.btn').click();
  await second.locator('.booklog .entry').first().waitFor();
  const third = await open();
  await third.goto(base + '/garage');
  await third.locator('#code').fill(code);
  await third.locator('[data-move] form .btn').click();
  await third.locator('#code-e:not([hidden])').waitFor();

  // A light on the dashboard says what to do, and who to look for.
  await driver.goto(base + '/lights');
  await driver.locator('.light', { hasText: 'ضغط الزيت' }).locator('summary').click();
  await driver.locator('.light[open]', { hasText: 'طفّي الموتور' }).locator('.btn').click();
  await driver.locator('.place').first().waitFor();
  assert.match(driver.url(), /\/services\?kind=tow$/);

  // Somebody good is suggested. Nobody sees them before an admin has called.
  const placeName = `ونش الاختبار ${stamp}`;
  await driver.goto(base + '/services/suggest');
  await driver.locator('form .btn.wide').click();
  await driver.locator('#kinds-e:not([hidden])').waitFor();
  await driver.locator('#placeName').fill(placeName);
  await driver.locator('.choices label', { hasText: 'ونش' }).click();
  await driver.locator('#phone').fill('76' + stamp);
  await driver.locator('#governorate').selectOption('akkar');
  await driver.locator('#area').fill('حلبا');
  await snap(driver, 'suggest');
  await driver.locator('form .btn.wide').click();
  await toast(driver, 'شكراً');
  const listed = async () =>
    (await call(driver, 'GET', '/v1/shop/places?governorate=akkar')).places.some(p => p.name === placeName);
  assert.ok(!(await listed()), 'shown before anyone called');
  const boss = await open();
  await boss.goto(
    execFileSync(process.execPath, ['scripts/invite-admin.mjs', 'جورج', base], { encoding: 'utf8' }).trim(),
  );
  await boss.locator('.waitcard[href="/admin/places"]:not(.none)').click();
  await boss.locator('.partrow', { hasText: placeName }).click();
  assert.equal(await boss.locator('#area').inputValue(), 'حلبا');
  await boss.locator('label', { hasText: 'بيجي لعند السيارة' }).click();
  await snap(boss, 'admin-place');
  await boss.locator('form .btn.wide').click();
  await toast(boss, 'صار بالدليل');

  // Now everyone does. The driver keeps the number, and it is there when the signal is not.
  const stuck = await open({ serviceWorkers: 'allow' });
  await stuck.goto(base + '/services');
  await stuck.locator('#where').selectOption('akkar');
  await stuck.locator('.place', { hasText: placeName }).locator('[data-keep]').click();
  await stuck.locator('.person', { hasText: placeName }).waitFor();
  await stuck.goto(base + '/roadside');
  await stuck.locator('.person', { hasText: placeName }).waitFor();
  await until('the page is kept', () => stuck.evaluate(async () => !!(await caches.match('/'))));
  await stuck.reload();
  await stuck.locator('.person', { hasText: placeName }).waitFor();
  await stuck.context().setOffline(true);
  await stuck.reload();
  await stuck.locator('.calls').waitFor();
  await stuck.locator('.person', { hasText: placeName }).waitFor();
  await snap(stuck, 'stuck-offline');
  await stuck.locator('a[href="/lights"]').click();
  await stuck.locator('.light').first().waitFor();
  await stuck.context().setOffline(false);

  // Something breaks on a phone. The admin sees what and where, and nothing about whom.
  const oops = `Cannot read zz${stamp.replace(/\d/g, d => 'abcdefghij'[d])}`;
  await driver.goto(`${base}/garage/${car.id}`);
  await driver.locator('[data-quick]').waitFor();
  const sent = driver.waitForResponse(r => r.url().endsWith('/v1/errors'));
  await driver.evaluate(m => {
    // Thrown from inside the app, as a real one would be.
    const e = new Error(m + ' of ghassan@example.com 70123456');
    e.stack = `Error at ${location.origin}/js/app.js`;
    dispatchEvent(new ErrorEvent('error', { error: e }));
  }, oops);
  assert.equal((await sent).status(), 201);
  await boss.goto(base + '/admin/errors');
  const wrong = boss.locator('.lines2 li', { hasText: oops });
  await wrong.waitFor();
  assert.match(await wrong.textContent(), /\/garage\/:id/);
  assert.doesNotMatch(await wrong.textContent(), /ghassan|70123456/);
  await wrong.locator('[data-settle]').click();
  await wrong.waitFor({ state: 'detached' });

  // The number was wrong after all. It waits for the admin again, who takes it out.
  await driver.goto(base + '/services');
  await driver.locator('#where').selectOption('akkar');
  const place = driver.locator('.place', { hasText: placeName });
  await place.locator('[data-wrong]').click();
  await place.locator('[data-reason=wrong_number]').click();
  await toast(driver, 'منحكي ومنتأكّد');
  await boss.goto(base + '/admin/places');
  await boss.locator('.partrow', { hasText: placeName }).locator('.tag.hot').waitFor();
  await boss.locator('.partrow', { hasText: placeName }).click();
  await boss.locator('[data-hide]').click();
  await yes(boss);
  await toast(boss, 'انشال من الدليل');
  assert.ok(!(await listed()), 'still in the directory');
  assert.deepEqual(errors, []);
  console.log(
    `Car book journey passed${pushOrigin ? '' : ', without notifications: the server has no keys'}`,
  );
} finally {
  await browser.close();
  pushService.close();
  await db.end();
}
