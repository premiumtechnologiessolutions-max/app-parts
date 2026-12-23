// Drives the real app against a real database: a customer orders, a supplier sets the fee, the customer agrees,
// the supplier delivers and gets paid. Then the supplier runs their shop: parts, prices, a second device.
// Needs a seeded server at BASE_URL and DATABASE_URL for the supplier invite. Notifications are followed all the
// way to the phone's screen when the server has VAPID keys and PUSH_TEST_ORIGIN, which is where this test listens.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { chromium } from 'playwright';
import { createReceiver } from '../../api/test/push-receiver.mjs';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000',
  shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
// The whole browser, not Playwright's smaller headless shell: the shell refuses every notification.
const browser = await chromium.launch({
    channel: 'chromium',
    executablePath: process.env.CHROMIUM_PATH || undefined,
  }),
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
  p.on('console', m => {
    if (/Content Security Policy/.test(m.text())) errors.push(m.text());
  });
  return p;
};
const snap = async (p, name) => {
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  assert.ok(over <= 0, `${name} overflows by ${over}px`);
  if (shots) await p.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};
const until = async (what, check) => {
  for (let i = 0; i < 100; i++) {
    const got = await check();
    if (got) return got;
    await new Promise(r => setTimeout(r, 100));
  }
  assert.fail(`never happened: ${what}`);
};
const { pushKey } = (await (await fetch(base + '/v1/shop/config')).json()).data,
  pushOrigin = pushKey && process.env.PUSH_TEST_ORIGIN;
assert.ok(
  pushOrigin || !process.env.CI,
  'CI must test notifications: set the VAPID keys and PUSH_TEST_ORIGIN',
);
const phoneOf = createReceiver(),
  phonePath = '/phone-' + Date.now(),
  received = [];
// Stands in for the browser maker's push service.
const pushService = createServer(async (req, res) => {
  const parts = [];
  for await (const c of req) parts.push(c);
  if (req.url !== phonePath) return res.writeHead(410).end(); // a phone from an earlier run
  received.push(phoneOf.read(Buffer.concat(parts)));
  res.writeHead(201).end();
});
if (pushOrigin) await new Promise(r => pushService.listen(new URL(pushOrigin).port, '127.0.0.1', r));
/** The browser part of a subscription, pointed at the service above. Everything else is the real thing. */
const fakeSubscription = ({ endpoint, p256dh, auth }) => {
  const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const keys = { p256dh, auth };
  const current = () =>
    localStorage.getItem('test.push') && {
      endpoint,
      options: {},
      getKey: name => bytes(keys[name]).buffer,
      unsubscribe: async () => localStorage.removeItem('test.push'),
    };
  PushManager.prototype.getSubscription = async () => current() || null;
  PushManager.prototype.subscribe = async () => {
    localStorage.setItem('test.push', '1');
    return current();
  };
};
/** The same site through a network that can stop delivering the page itself. */
const weak = await (async () => {
  let stalled = false,
    silent = false,
    owed = 0;
  const server = createServer((req, res) => {
    if (stalled && req.url === '/') return void owed++; // never answered
    if (silent) return res.destroy();
    const to = request(base + req.url, { method: req.method, headers: req.headers }, from => {
      res.writeHead(from.statusCode, from.headers);
      from.pipe(res);
    });
    to.on('error', () => res.destroy());
    req.pipe(to);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return {
    address: `http://127.0.0.1:${server.address().port}/`,
    stall: () => (stalled = true),
    silence: on => (silent = on),
    owed: () => owed,
    close: () => (server.closeAllConnections(), server.close()),
  };
})();
try {
  const searcher = await open();
  await searcher.goto(base);
  await searcher.locator('[data-symptoms]').click();
  await searcher.locator('[data-options] a').first().waitFor();
  await searcher.locator('.finder input').fill('كوليات كورولا 2016');
  await searcher.locator('.suggest [role=option]').first().click();
  await searcher.locator('.search-car a').waitFor();
  await snap(searcher, 'car-suggestion');
  await searcher.locator('.search-car a').click();
  await searcher.locator('#nick').waitFor();
  await searcher.locator('form .btn').click();
  await searcher.locator('.mine .mycar').waitFor();
  assert.equal(await searcher.locator('.finder input').inputValue(), 'كوليات كورولا 2016');
  assert.match(await searcher.locator('.mine').innerText(), /2016/);
  await searcher.goto(base + '/parts?q=' + encodeURIComponent('مراية يمين'));
  await searcher.locator('a[href*="side=any"]').first().click();
  await searcher.waitForURL('**/*side=any*');
  await searcher.goto(base + '/roadside');
  await searcher.locator('.calls').waitFor();
  assert.equal(await searcher.locator('[data-locate],[data-send]').count(), 0);
  await searcher.context().close();
  const buyer = await open();
  await buyer.goto(base);
  await buyer.locator('.spots').waitFor();
  assert.equal(await buyer.locator('html').getAttribute('dir'), 'rtl');
  await snap(buyer, 'home-new');
  await buyer.locator('.bay .btn').click();
  for (const x of ['تويوتا', 'كورولا', '2016'])
    await buyer.getByRole('link', { name: x, exact: true }).click();
  await buyer.locator('#nick').waitFor();
  await buyer.goBack(); // one answer back, not out of the wizard
  await buyer.getByRole('link', { name: '2016', exact: true }).waitFor();
  // Typing the model alone is enough.
  await buyer.goto(base + '/garage/add');
  await buyer.locator('[data-find]').fill('كورولا');
  await buyer.getByRole('link', { name: 'تويوتا كورولا', exact: true }).click();
  await buyer.getByRole('link', { name: '2016', exact: true }).click();
  await buyer.locator('#engine').selectOption('1.6');
  await snap(buyer, 'car-last-step');
  await buyer.locator('form .btn').click();
  await buyer.locator('.bay .mycar').waitFor();
  assert.match(await buyer.locator('.bay .mycar').textContent(), /2016.*1\.6/);
  await snap(buyer, 'home-car');
  await buyer.locator('[data-zone=brakes]').focus();
  await buyer.keyboard.press('Enter');
  // From a section to a kind to its parts. A search for the kind lands on the same place.
  await buyer.locator('.partlist .partrow').first().waitFor();
  await snap(buyer, 'section');
  await buyer.locator('.partlist .partrow').first().click();
  await buyer.locator('.guide').waitFor();
  const kindTitle = (await buyer.locator('h1').textContent()).trim();
  await buyer.locator('.finder input').fill(kindTitle);
  await buyer.keyboard.press('Enter');
  await buyer.locator('h1', { hasText: `«${kindTitle}»` }).waitFor();
  await buyer.locator('.guide').waitFor();
  await buyer.goBack();
  await buyer.locator('.partcard').first().waitFor();
  await snap(buyer, 'parts');
  // The number tapped on the list is the number on the part page.
  const card = buyer
    .locator('.partcard')
    .filter({ has: buyer.locator('.fit.verified') })
    .filter({ has: buyer.locator('.prices div + div') })
    .first();
  const listed = await card.locator('.price').allTextContents();
  await card.hover(); // comes out from behind the tab bar, which the tap itself would otherwise do
  const seen = await buyer.evaluate(() => scrollY);
  await card.click();
  await buyer.locator('.offer:visible').first().waitFor();
  assert.deepEqual(await buyer.locator('.segment .price').allTextContents(), listed);
  assert.equal(await buyer.locator('[data-total]').textContent(), listed[0]);
  await buyer.goBack();
  await card.waitFor();
  assert.ok(Math.abs((await buyer.evaluate(() => scrollY)) - seen) < 3, 'the list lost its place');
  await buyer.goForward();
  await buyer.locator('.segment').nth(1).click();
  const price = (await buyer.locator('.offer:has(:checked) .price').textContent()).trim();
  assert.equal(price, listed[1]);
  await buyer.locator('.lang').click();
  await buyer.locator('html[lang=en]').waitFor();
  assert.equal((await buyer.locator('.offer:has(:checked) .price').textContent()).trim(), price);
  await buyer.locator('.lang').click();
  await buyer.locator('html[lang=ar]').waitFor();
  const supplier = (await buyer.locator('.offer:has(:checked) strong').textContent()).trim();
  await snap(buyer, 'part');

  // Every problem at once, and nothing typed is lost to a language change, back or a reload.
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('#fullName').fill('كريم حداد');
  await buyer.locator('#phone').fill('12');
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('.fixlist').waitFor();
  assert.equal(await buyer.locator('.fixlist button').count(), 3);
  assert.equal(await buyer.locator('.error:not([hidden])').count(), 3);
  assert.equal(await buyer.evaluate(() => document.activeElement.id), 'phone');
  await snap(buyer, 'checkout-error');
  const phone = '70' + String(Date.now()).slice(-6);
  await buyer.locator('#phone').fill(phone);
  assert.equal(await buyer.locator('.fixlist button').count(), 2);
  await buyer.locator('#governorate').selectOption('bekaa');
  await buyer.locator('#address').fill('زحلة، حوش الأمرا');
  assert.equal(await buyer.locator('.fixlist').count(), 0);
  const form = () =>
    buyer.evaluate(() => Object.fromEntries(new FormData(document.querySelector('main form'))));
  const typed = await form();
  await buyer.locator('.lang').click();
  await buyer.locator('html[lang=en]').waitFor();
  assert.deepEqual(await form(), typed);
  await buyer.locator('.lang').click();
  await buyer.locator('html[lang=ar]').waitFor();
  await buyer.goBack();
  await buyer.locator('.offer:visible').first().waitFor();
  await buyer.goForward();
  await buyer.locator('#address').waitFor();
  assert.deepEqual(await form(), typed);
  await buyer.reload();
  await buyer.locator('#address').waitFor();
  assert.deepEqual(await form(), typed);

  // The answer is lost after the order is stored: pressing again must not create a second one.
  const lose = async route => {
    await route.fetch();
    await route.abort();
  };
  await buyer.route('**/v1/me/orders', lose, { times: 1 });
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('[data-problem] .notice').waitFor();
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('.trip').waitFor();
  assert.equal((await buyer.locator('h1').textContent()).trim(), 'انبعت الطلب');
  const mine = await buyer.evaluate(async () => (await (await fetch('/v1/me/orders')).json()).data);
  assert.equal(mine.length, 1);
  await snap(buyer, 'order-placed');
  // The number: wrong once, corrected, proved with a code. The order was already sent before any of it.
  const right = '71' + phone.slice(2);
  await buyer.locator('[data-change]').click();
  await buyer.locator('#newPhone').fill('12');
  await buyer.locator('[data-number] .btn').click();
  await buyer.locator('#newPhone-e:not([hidden])').waitFor();
  await buyer.locator('#newPhone').fill(right);
  await buyer.locator('[data-number] .btn').click();
  await buyer.locator('#newPhone').waitFor({ state: 'detached' });
  const codeShown = async () => (await buyer.locator('[data-proof] .notice').textContent()).match(/\d{6}/)[0];
  // The message cannot be sent: that is said, and trying again takes the bad news away.
  await buyer.route('**/code', r => r.fulfill({ status: 502, json: { error: { code: 'CODE_NOT_SENT' } } }), {
    times: 1,
  });
  await buyer.locator('[data-proof] [data-send]').click();
  await buyer.locator('.toast.bad').waitFor();
  await buyer.locator('[data-proof] [data-send]').click();
  await buyer.locator('#code').waitFor();
  assert.equal(await buyer.locator('.toast.bad').count(), 0, 'an old failure stayed on the screen');
  assert.equal(await buyer.evaluate(() => document.activeElement.id), 'code');
  assert.ok(await buyer.locator('[data-proof] [data-send]').isDisabled(), 'a second code at once');
  const real = await codeShown();
  await buyer.locator('#code').fill(real === '000000' ? '111111' : '000000');
  await buyer.locator('#code-e:not([hidden])').waitFor();
  await snap(buyer, 'phone-code');
  await buyer.reload(); // the driver went to read the message, and the browser forgot the page
  await buyer.locator('#code').waitFor();
  const id = buyer.url().split('/').at(-1);
  const invite = execFileSync(process.execPath, ['scripts/invite-supplier.mjs', supplier, base], {
    encoding: 'utf8',
  }).trim();
  const seller = await open({ serviceWorkers: 'allow', permissions: ['notifications'] });
  await seller.addInitScript(fakeSubscription, {
    endpoint: pushOrigin + phonePath,
    p256dh: phoneOf.p256dh,
    auth: phoneOf.auth,
  });
  const cents = s => Math.round(Number(s.replace(/[^\d.]/g, '')) * 100);
  const row = o => seller.locator(`[data-order="${o}"]`);
  await seller.goto(invite);
  await row(id).waitFor();
  assert.match(await row(id).locator('.forcar').textContent(), /كورولا.*2016.*1\.6/s); // which car it is for
  // The supplier sees at once that the number is not proved, and hears it when it is.
  assert.equal(await row(id).locator('.reach a').first().getAttribute('href'), 'tel:+961' + right);
  await row(id).locator('.proof.no').waitFor();
  await buyer.locator('#code').fill(real.slice(0, 3) + ' ' + real.slice(3)); // the last digit sends it
  await buyer.locator('.proof.yes').waitFor();
  assert.equal(await buyer.locator('[data-proof]').count(), 0);
  await seller.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await row(id).locator('.proof.yes').waitFor();
  // No confirmation without a number the customer can call.
  const shopPhone = seller.locator('#shopPhone');
  if (await shopPhone.count()) {
    await row(id).locator('[data-fee] .input').fill('3');
    await row(id).locator('[data-fee] .btn').click();
    assert.equal(await seller.evaluate(() => document.activeElement.id), 'shopPhone');
    await shopPhone.fill('01 234 567');
    await seller.locator('[data-phone] .btn').click();
    await shopPhone.waitFor({ state: 'detached' });
  }
  const fee = row(id).locator('[data-fee] .input');
  await fee.fill('');
  await row(id).locator('[data-fee] .btn').click();
  await row(id).locator('[data-fee] .error:not([hidden])').waitFor();
  await fee.fill('٣٫٥');
  const due = cents(price) + 350;
  assert.equal(cents(await row(id).locator('[data-sum]').textContent()), due);
  await snap(seller, 'supplier-confirm');
  await row(id).locator('[data-fee] .btn').click();
  await row(id).locator('details').waitFor();
  assert.equal(await row(id).locator('[data-step=shipped]').count(), 0, 'shipped before the customer agreed');

  const url = buyer.url();
  await buyer.reload();
  await buyer.locator('[data-agree]').waitFor();
  assert.equal(cents(await buyer.locator('.panel .sum .price').textContent()), due);
  assert.equal(await buyer.locator('.reach a').first().getAttribute('href'), 'tel:+9611234567');
  await snap(buyer, 'order-agree');
  await buyer.locator('[data-agree]').click();
  await buyer.locator('[data-agree]').waitFor({ state: 'detached' });
  assert.equal(await buyer.locator('[data-cancel]').count(), 0);

  await seller.reload();
  await row(id).locator('[data-step=shipped]').click();
  await row(id).locator('[data-step=delivered]').click();
  // Taking the money is asked twice, with the amount.
  assert.equal(cents(await seller.locator('dialog p, dialog h2').first().textContent()), due);
  await seller.locator('dialog [value=no]').click();
  await row(id).locator('[data-step=delivered]').click();
  await seller.locator('dialog [value=yes]').click();
  await row(id).waitFor({ state: 'detached' });
  await snap(seller, 'supplier');

  const thief = await open();
  await thief.goto(invite);
  await thief.locator('.notice.bad').waitFor();
  await buyer.reload();
  await buyer.locator('.trip [aria-current]').waitFor();
  assert.equal((await buyer.locator('h1').textContent()).trim(), 'وصلت');
  await thief.goto(url);
  await thief.locator('[role=alert]').waitFor();

  // The supplier turns notifications on and gets the first one at once.
  if (pushOrigin) {
    await seller.goto(base + '/supplier/shop');
    await seller.evaluate(() => navigator.serviceWorker.ready);
    await seller.reload();
    await seller.locator('[data-alerts-on]').click();
    await seller.locator('[data-alerts-off]').waitFor();
    await until('the first notice', () => received.find(n => n.tag === 'hello'));
  }
  // A part the catalogue does not have, sold with the supplier's own word on the car it fits.
  const number = 'E2E-' + Date.now();
  await seller.goto(base + '/supplier/parts');
  await seller.locator('a[href="/supplier/parts/add"]').click();
  await seller.locator('input[name=q]').fill(number);
  await seller.locator('input[name=q]').press('Enter');
  await seller.locator('a[href*="new=1"]').click();
  await seller.locator('#kind').selectOption('brake_pads');
  assert.equal(await seller.locator('#number').inputValue(), number);
  await seller.locator('form .btn.wide').click();
  assert.equal(await seller.locator('.fixlist button').count(), 4);
  await seller.locator('#maker').fill('شركة تجربة');
  await seller.locator('#description').fill('أمامي يمين');
  await seller.locator('#price').fill('12,5');
  await seller.locator('#stock').fill('٢');
  assert.equal(await seller.locator('.fixlist').count(), 0);
  await seller.locator('#pickMake').selectOption('Toyota');
  await seller.locator('#pickModel').selectOption('Corolla');
  await seller.locator('#pickFrom').selectOption('2016');
  await seller.locator('#pickTo').selectOption('2014');
  await seller.locator('[data-add]').click();
  assert.match(await seller.locator('.said').textContent(), /2014–2016/);
  assert.equal(await seller.locator('.said li').count(), 1);
  await seller.locator('.lang').click();
  await seller.locator('html[lang=en]').waitFor();
  assert.equal(await seller.locator('.said li').count(), 1, 'the chosen car was lost with the language');
  assert.equal(await seller.locator('#price').inputValue(), '12,5');
  await seller.locator('.lang').click();
  await seller.locator('html[lang=ar]').waitFor();
  await snap(seller, 'supplier-add');
  await seller.locator('form .btn.wide').click();
  const mineRow = seller.locator('.offers-mine a', { hasText: number });
  await mineRow.waitFor();
  await snap(seller, 'supplier-parts');

  const find = async () => {
    await buyer.goto(`${base}/parts?q=${number}`);
    await buyer.locator('main h1').waitFor();
  };
  await find();
  await buyer.locator('.partcard .fit.claimed').waitFor();
  assert.equal(await buyer.locator('.partcard .price').textContent(), '$12.50');
  await buyer.locator('.partcard').click();
  await buyer.locator('.fitband.claimed').waitFor();
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('#fullName').fill('كريم حداد');
  await buyer.locator('#phone').fill(right);
  await buyer.locator('#governorate').selectOption('bekaa');
  await buyer.locator('#address').fill('زحلة، حوش الأمرا');
  // The supplier's page is open meanwhile: the order appears by itself and a half-typed fee survives.
  await seller.goto(base + '/supplier');
  await seller.locator('.desktabs').waitFor();
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('.trip').waitFor();
  const second = buyer.url().split('/').at(-1);
  assert.equal(await buyer.locator('[data-proof]').count(), 0, 'a proved number was asked about again');
  await seller.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await row(second).waitFor();
  assert.match(await seller.title(), /^\(\d+\) /);
  assert.ok(Number(await seller.locator('.tabs .count').textContent()) > 0);
  if (pushOrigin) {
    const notice = await until('the new order notice', () => received.find(n => n.tag === second));
    assert.match(notice.body, /\$12\.50/);
    assert.doesNotMatch(JSON.stringify(notice), /كريم|حوش/);
    // From the push service to the screen: the service worker shows it.
    const cdp = await seller.context().newCDPSession(seller);
    const registration = new Promise(r =>
      cdp.on('ServiceWorker.workerRegistrationUpdated', e => e.registrations[0] && r(e.registrations[0])),
    );
    await cdp.send('ServiceWorker.enable');
    await cdp.send('ServiceWorker.deliverPushMessage', {
      origin: base,
      registrationId: (await registration).registrationId,
      data: JSON.stringify(notice),
    });
    const shown = await until('the notification', () =>
      seller.evaluate(async () => {
        const [n] = await (await navigator.serviceWorker.ready).getNotifications();
        return n && { title: n.title, body: n.body, url: n.data.url };
      }),
    );
    assert.deepEqual(shown, { title: notice.title, body: notice.body, url: '/supplier' });
  }
  await row(second).locator('[data-fee] .input').fill('7');
  await buyer.locator('[data-cancel]').click();
  await buyer.locator('dialog [value=yes]').click();
  await buyer.locator('[data-cancel]').waitFor({ state: 'detached' });
  await seller.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await row(second).waitFor({ state: 'detached' });

  // Price and stock change, sales pause, and the customer sees each at once.
  await seller.goto(base + '/supplier/parts');
  await mineRow.click();
  await seller.locator('#price').fill('9');
  await seller.locator('form .btn.wide').click();
  await mineRow.waitFor();
  await find();
  assert.equal(await buyer.locator('.partcard .price').textContent(), '$9');
  await mineRow.click();
  await seller.locator('[data-status=paused]').click();
  await seller.locator('[data-status=active]').waitFor();
  await find();
  assert.equal(await buyer.locator('.partcard .price').count(), 0, 'a paused part still has a price');
  await seller.locator('[data-status=withdrawn]').click();
  await seller.locator('dialog [value=yes]').click();
  await seller.locator('.desktabs').waitFor();
  assert.equal(await mineRow.count(), 0);

  // A used part whose number is gone goes on sale without one, and the customer is told.
  const words = 'مراية شمال ' + number;
  await seller.goto(base + '/supplier/parts/add?new=1');
  await seller.locator('#kind').selectOption('side_mirror');
  assert.equal(await seller.locator('[data-bare]').isVisible(), false, 'a new part must have a number');
  await seller.locator('.choices label', { has: seller.locator('[value=used]') }).click();
  await seller.locator('[name=unnumbered]').check();
  assert.equal(await seller.locator('#number').isVisible(), false);
  await seller.reload(); // nothing typed is lost, the tick included
  await seller.locator('[name=unnumbered]:checked').waitFor();
  assert.equal(await seller.locator('#number').isVisible(), false);
  await seller.locator('#maker').fill('شركة تجربة');
  await seller.locator('#description').fill(words);
  await seller.locator('#price').fill('20');
  await seller.locator('#stock').fill('1');
  await snap(seller, 'supplier-add-used');
  await seller.locator('form .btn.wide').click();
  const bare = seller.locator('.offers-mine a').first();
  await bare.waitFor();
  assert.match(await bare.textContent(), /ما عليها رقم/);
  await buyer.goto(`${base}/parts?kind=side_mirror&condition=used`);
  await buyer.locator('.partcard', { hasText: number }).click();
  await buyer.locator('.offer:visible').first().waitFor();
  assert.match(await buyer.locator('.facts').textContent(), /ما عليها رقم/);
  await bare.click();
  await seller.locator('[data-status=withdrawn]').click();
  await seller.locator('dialog [value=yes]').click();
  await seller.locator('.desktabs').waitFor();

  // The signal drops: a new page says so and opens by itself when it is back, and a page already open stays.
  await buyer.goto(base + '/garage');
  await buyer.locator('.carcard').waitFor();
  await buyer.context().setOffline(true);
  await buyer.locator('.tabs a[href="/orders"]').click();
  await buyer.locator('[role=alert] [data-retry]').waitFor();
  await snap(buyer, 'offline');
  await buyer.context().setOffline(false);
  await buyer.locator('.rows .partrow').first().waitFor();

  // Parts are offered while the word is still being typed, by touch and by keyboard.
  await buyer.goto(base + '/');
  const box = buyer.locator('.finder input');
  await box.pressSequentially('batar');
  await buyer.locator('.suggest [role=option]').first().waitFor();
  await snap(buyer, 'suggest');
  await box.press('ArrowDown');
  assert.equal(await box.getAttribute('aria-activedescendant'), 'suggest-0');
  await box.press('Enter');
  await buyer.locator('.guide').waitFor(); // the address changes first, then the page
  assert.match(buyer.url(), /\/parts\?kind=battery$/);
  await box.fill('فرا');
  await buyer.locator('.suggest [data-to="/parts?zone=brakes"]').click();
  await buyer.locator('.partlist').waitFor();
  assert.match(buyer.url(), /\/parts\?zone=brakes$/);
  await box.fill('zzzz');
  assert.ok(await buyer.locator('.suggest').isHidden());
  await box.fill('fren');
  await box.press('Escape');
  assert.ok(await buyer.locator('.suggest').isHidden());
  assert.equal(await box.inputValue(), 'fren');
  await box.press('Enter');
  await buyer.waitForURL('**/parts?q=fren');

  // A phone that has been here before opens from what it kept: at once without a signal, soon with a weak one.
  const again = await open({ serviceWorkers: 'allow' });
  await again.goto(weak.address);
  await until('the page is kept', () => again.evaluate(async () => !!(await caches.match('/'))));
  const releases = await again.evaluate(async () => {
    const all = await (await caches.open((await caches.keys())[0])).keys();
    return [
      ...new Set(
        all
          .map(r => new URL(r.url).pathname.split('/'))
          .filter(p => p[1] === 'r')
          .map(p => p[2]),
      ),
    ];
  });
  assert.equal(releases.length, 1);
  await again.context().setOffline(true);
  await again.reload();
  await again.locator('[role=alert] [data-retry]').waitFor(); // our own page, not the browser's
  await again.context().setOffline(false);
  await again.locator('.spots').waitFor();
  // The same without the phone ever noticing: it was online all along and only the answers were missing.
  weak.silence(true);
  await again.locator('.tabs a[href="/parts"]').click();
  await again.locator('[role=alert] [data-retry]').waitFor();
  weak.silence(false);
  await again.locator('.kinds').first().waitFor();
  weak.stall();
  await again.goto(weak.address, { waitUntil: 'commit' });
  await again.locator('.spots').waitFor(); // while the network still owes us the page
  assert.equal(weak.owed(), 1);
  assert.equal(
    await again.evaluate(async () => (await caches.match('/v1/shop/config')) ?? null),
    null,
    'answers about a person are never kept',
  );

  // A second device joins with a code, once.
  await seller.goto(base + '/supplier/shop');
  await seller.locator('[data-devices] .btn').click();
  const code = await seller.locator('p.code').textContent();
  await thief.goto(base + '/supplier');
  await thief.locator('#code').fill(code.toLowerCase());
  await thief.locator('form .btn').click();
  await thief.locator('.desktabs').waitFor();
  const late = await open();
  await late.goto(base + '/supplier');
  await late.locator('#code').fill(code);
  await late.locator('form .btn').click();
  await late.locator('#code-e:not([hidden])').waitFor();
  await snap(late, 'supplier-code');

  // The shortcut on the app's picture opens the book of the car in use, and leaves no step behind it.
  await buyer.goto(base + '/book');
  await buyer.locator('[data-quick]').waitFor();
  assert.match(new URL(buyer.url()).pathname, /^\/garage\/[\w-]{36}$/);

  // The browser offers the home screen once it is ready; "not now" is remembered.
  await buyer.goto(base);
  await buyer.locator('.spots').waitFor();
  assert.equal(await buyer.locator('[data-install]').count(), 0);
  await buyer.evaluate(() => dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })));
  await buyer.locator('[data-install] [data-add]').waitFor();
  await buyer.locator('[data-install] [data-later]').click();
  await buyer.locator('[data-install]').waitFor({ state: 'detached' });
  await buyer.reload();
  await buyer.locator('.spots').waitFor();
  await buyer.evaluate(() => dispatchEvent(new Event('beforeinstallprompt', { cancelable: true })));
  assert.equal(await buyer.locator('[data-install]').count(), 0);

  // A link that is sent says what it leads to before anyone opens it.
  await buyer.goto(base + '/parts?kind=brake_pads');
  await buyer.locator('.partcard a, a.partcard').first().click();
  await buyer.locator('[data-send]').waitFor();
  const sent = await (await fetch(buyer.url())).text(),
    picture = /og:image" content="([^"]+)"/.exec(sent)[1];
  assert.match(sent, /og:title" content="[^"]*كوليهات بريك/);
  assert.equal((await fetch(picture)).headers.get('content-type'), 'image/jpeg');

  await buyer.goto(base + '/garage');
  await buyer.locator('.carcard a.btn').click();
  await buyer.locator('[data-quick]').waitFor();
  for (const width of [320, 1280])
    for (const lang of ['ar', 'en']) {
      await buyer.setViewportSize({ width, height: 800 });
      await buyer.evaluate(l => localStorage.setItem('ap.lang', l), lang);
      for (const path of ['', 'garage', 'garage/add', 'parts', 'orders', 'services', 'lights', 'roadside']) {
        await buyer.goto(`${base}/${path}`);
        await buyer.locator('main h1').first().waitFor();
        await snap(buyer, `${path.replace('/', '-') || 'home'}-${lang}-${width}`);
      }
    }
  for (const width of [320, 1280])
    for (const path of ['supplier', 'supplier/parts', 'supplier/parts/add', 'supplier/shop']) {
      await seller.setViewportSize({ width, height: 800 });
      await seller.goto(`${base}/${path}`);
      await seller.locator('main h1').first().waitFor();
      await snap(seller, `${path.replaceAll('/', '-')}-${width}`);
    }
  assert.deepEqual(errors, []);
  console.log(
    `End-to-end journey passed${pushOrigin ? '' : ', without notifications: the server has no keys'}`,
  );
} finally {
  await browser.close();
  pushService.close();
  weak.close();
}
