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
    await buyer.getByRole('button', { name: x, exact: true }).click();
  await buyer.locator('form .btn').click();
  await buyer.locator('.bay .mycar').waitFor();
  await snap(buyer, 'home-car');
  await buyer.locator('[data-zone=brakes]').focus();
  await buyer.keyboard.press('Enter');
  await buyer.locator('.partcard').first().waitFor();
  await snap(buyer, 'parts');
  await buyer
    .locator('.partcard')
    .filter({ has: buyer.locator('.fit.verified') })
    .filter({ has: buyer.locator('.price') })
    .first()
    .click();
  await buyer.locator('.offer').first().waitFor();
  const supplier = (await buyer.locator('.offer:has(:checked) strong').textContent()).trim();
  await snap(buyer, 'part');
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('#fullName').fill('كريم حداد');
  await buyer.locator('#phone').fill('12');
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('#phone-e:not([hidden])').waitFor();
  await snap(buyer, 'checkout-error');
  await buyer.locator('#phone').fill('70' + String(Date.now()).slice(-6));
  await buyer.locator('#governorate').selectOption('bekaa');
  await buyer.locator('#address').fill('زحلة، حوش الأمرا');
  await buyer.locator('form .btn.wide').click();
  await buyer.locator('.trip').waitFor();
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
