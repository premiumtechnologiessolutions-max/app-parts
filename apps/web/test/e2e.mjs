// Drives the real app against a real database: customer orders, supplier fulfils, stock moves.
// Needs a seeded server at BASE_URL and DATABASE_URL for the supplier invite.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000',
  shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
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
try {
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
  await buyer.getByRole('link', { name: '2016', exact: true }).click();
  await buyer.locator('form .btn').click();
  await buyer.locator('.bay .mycar').waitFor();
  await snap(buyer, 'home-car');
  await buyer.locator('[data-zone=brakes]').focus();
  await buyer.keyboard.press('Enter');
  await buyer.locator('.partcard').first().waitFor();
  await snap(buyer, 'parts');
  // The number tapped on the list is the number on the part page.
  const card = buyer
    .locator('.partcard')
    .filter({ has: buyer.locator('.fit.verified') })
    .filter({ has: buyer.locator('.prices div + div') })
    .first();
  const listed = await card.locator('.price').allTextContents();
  await card.scrollIntoViewIfNeeded();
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
  const invite = execFileSync(process.execPath, ['scripts/invite-supplier.mjs', supplier, base], {
    encoding: 'utf8',
  }).trim();
  const seller = await open({ viewport: { width: 1280, height: 850 } });
  await seller.goto(invite);
  for (const step of ['confirmed', 'shipped', 'delivered'])
    await seller.locator(`[data-step=${step}]`).first().click();
  await snap(seller, 'supplier');
  const thief = await open();
  await thief.goto(invite);
  await thief.locator('.notice.bad').waitFor();
  const url = buyer.url();
  await buyer.reload();
  await buyer.locator('.trip [aria-current]').waitFor();
  assert.equal((await buyer.locator('h1').textContent()).trim(), 'وصلت');
  await thief.goto(url);
  await thief.locator('[role=alert]').waitFor();
  await buyer.goto(base + '/garage');
  await buyer.locator('.actions a').click();
  await buyer.locator('#what').fill('كوليهات بريك');
  await buyer.locator('form .btn').click();
  await buyer.locator('.entry h3').waitFor();
  for (const width of [320, 1280])
    for (const lang of ['ar', 'en']) {
      await buyer.setViewportSize({ width, height: 800 });
      await buyer.evaluate(l => localStorage.setItem('ap.lang', l), lang);
      for (const path of ['', 'garage', 'garage/add', 'parts', 'orders', 'roadside']) {
        await buyer.goto(`${base}/${path}`);
        await buyer.locator('main h1').first().waitFor();
        await snap(buyer, `${path.replace('/', '-') || 'home'}-${lang}-${width}`);
      }
    }
  assert.deepEqual(errors, []);
  console.log('End-to-end journey passed');
} finally {
  await browser.close();
}
