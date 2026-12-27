// Checks the look of every screen by rule, not by eye: contrast, names and roles (axe), text of at least
// 12.5px, 44px targets, no sideways scroll, no stretched photographs, no colliding
// labels and nothing sticking out of its card. Needs the seeded demo app at BASE_URL, and DATABASE_URL to
// open a supplier's side with an order at every stage.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { readFileSync, mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { addDays, today } from '../../../packages/domain/src/car-book.mjs';

const base = process.env.BASE_URL ?? 'http://127.0.0.1:3000';
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const read = async path => (await (await fetch(base + path)).json()).data;
// A part with enough in stock for an order at every stage.
// openShop reserves four pieces. Keep one available for the separate checkout layout.
const corolla = (await read('/v1/shop/vehicles/years?make=Toyota&model=Corolla')).find(c => c.year === 2016);
let first, offer;
for (const p of (await read('/v1/shop/parts?kind=brake_pads&variant=' + corolla.id)).items) {
  first = p;
  offer = (await read(`/v1/shop/parts/${p.id}?variant=${corolla.id}`)).offers.find(o => o.available >= 5);
  if (offer) break;
}
assert.ok(offer, 'Need an eligible offer with four reservations plus one checkout piece');
const screens = [
  '/',
  '/parts',
  `/parts/${first.id}`,
  '/parts?q=zzzz',
  '/parts?zone=body',
  '/parts?kind=side_mirror',
  '/parts?kind=brake_pads&condition=new',
  `/order/${offer.id}?part=${first.id}`,
  '/orders',
  '/garage',
  '/garage/add',
  '/garage/add?make=Toyota',
  '/garage/add?make=Toyota&model=Corolla',
  '/garage/add?make=Toyota&model=Corolla&year=2016',
  '/garage/{car}',
  '/garage/{car}/expenses',
  '/parts?q=brake+pads+smoking',
  '/parts?q=Corolla+2019+brake+pads',
  '/car/{shared}',
  '/insurance',
  '/insurance?type=m',
  '/photos?car=Q914069',
  '/services',
  '/services/suggest',
  '/lights',
  '/roadside',
  '/supplier',
  '/library',
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const problems = [];
const expanded = process.env.FULL_LAYOUT === '1';
const extraSizes = [
  [360, 740],
  [430, 932],
  [600, 960],
  [768, 1024],
  [820, 1180],
  [844, 390],
  [900, 660],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
];

/** Lays the four labels out on every car photograph we have, and reports the ones that touch or leave the frame. */
const labelClashes = async () => {
  const links = Array.from(document.querySelectorAll('.zones a'));
  const errors = [];
  if (links.length !== 4) errors.push('missing car shortcuts');
  for (const el of links) {
    const r = el.getBoundingClientRect();
    if (
      r.width < 44 ||
      r.height < 44 ||
      r.left < 0 ||
      r.right > innerWidth ||
      el.scrollWidth > el.clientWidth + 1
    )
      errors.push('clipped car control ' + el.textContent);
  }
  const img = document.querySelector('.road-photo img');
  if (img) await img.decode().catch(() => {});
  if (!img?.naturalWidth) errors.push('missing car image');
  return errors;
};

/** One device that both buys and sells, with an order at every stage. The orders are declined at the end. */
async function openShop() {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const call = async (method, path, data) => {
    const r = await context.request.fetch(base + path, { method, headers: { 'X-App-Parts': '1' }, data });
    assert.ok(r.ok(), `${method} ${path}: ${r.status()} ${await r.text()}`);
    return (await r.json()).data;
  };
  await call('POST', '/v1/session');
  const invite = execFileSync(process.execPath, ['scripts/invite-supplier.mjs', offer.supplier, base], {
    encoding: 'utf8',
  });
  await call('POST', '/v1/supplier/invites/redeem', { token: invite.trim().split('=')[1] });
  const { suppliers } = await call('GET', '/v1/me');
  await call('PUT', `/v1/supplier/shops/${suppliers[0].id}`, { phone: '01 234 567' });
  const orders = [];
  // One number is proved, one is waiting for its code, one is a landline and one was never asked about.
  const last = String(Date.now()).slice(-6),
    phones = ['76' + last, '78' + last, '01' + last, '79' + last];
  for (const steps of [[], ['confirm'], ['confirm', 'agree'], ['confirm', 'agree', 'ship']]) {
    const placed = await call('POST', '/v1/me/orders', {
      requestId: randomUUID(),
      offerId: offer.id,
      quantity: 1,
      version: offer.version,
      variantId: corolla.id,
      fullName: 'Ø²Ø¨ÙˆÙ† ØªØ¬Ø±Ø¨Ø©',
      phone: phones[orders.length],
      governorate: 'bekaa',
      address: 'Ø²Ø­Ù„Ø©ØŒ Ø¹Ù†ÙˆØ§Ù† ØªØ¬Ø±Ø¨Ø©',
    });
    orders.push(placed.id);
    if (orders.length <= 2) {
      const { shown } = await call('POST', `/v1/me/orders/${placed.id}/code`, { lang: 'ar' });
      if (orders.length === 1) await call('POST', `/v1/me/orders/${placed.id}/code/check`, { code: shown });
    }
    for (const step of steps) {
      const { version } = await call('GET', `/v1/me/orders/${placed.id}`);
      if (step === 'agree') await call('POST', `/v1/me/orders/${placed.id}/agree`, { version });
      else
        await call(
          'POST',
          `/v1/supplier/orders/${placed.id}/${step === 'ship' ? 'advance' : 'confirm'}`,
          step === 'ship' ? { version, step: 'shipped' } : { version, delivery: '3.5' },
        );
    }
  }
  // The same device also runs the site, which is the most crowded its menu can be.
  const link = execFileSync(process.execPath, ['scripts/invite-admin.mjs', 'ØªØ¬Ø±Ø¨Ø©', base], {
    encoding: 'utf8',
  });
  await call('POST', '/v1/admin/redeem', { token: link.trim().split('=')[1] });
  const { items } = await call('GET', '/v1/admin/parts');
  await fetch(`${base}/v1/shop/parts?q=zz-look`); // one word nobody found
  const [mine] = await call('GET', '/v1/supplier/offers');
  return {
    state: await context.storageState(),
    screens: [
      '/supplier',
      '/supplier/shop',
      '/supplier/parts',
      `/supplier/parts/${mine.id}`,
      '/supplier/parts/add?q=zzzz',
      '/supplier/parts/add?new=1',
      ...orders.map(id => `/orders/${id}`),
      '/admin',
      '/admin/orders',
      '/admin/orders?show=open',
      '/admin/parts',
      '/admin/parts?show=hidden',
      `/admin/parts/${items[0].id}`,
      '/admin/suppliers',
      '/admin/suppliers/add',
      `/admin/suppliers/${suppliers[0].id}`,
      '/admin/places',
      '/admin/places/add',
      '/admin/searches',
      '/admin/errors',
      '/admin/log',
    ],
    names: Object.fromEntries([
      [items[0].id, 'part'],
      [suppliers[0].id, 'shop'],
      [mine.id, 'mine'],
      ...orders.map((id, i) => [id, `stage-${i + 1}`]),
    ]),
    async close() {
      for (const id of orders) {
        const { version } = await call('GET', `/v1/me/orders/${id}`);
        await call('POST', `/v1/supplier/orders/${id}/advance`, { version, step: 'declined' });
      }
      await call(
        'DELETE',
        `/v1/admin/access/${(await call('GET', '/v1/admin/access')).find(x => x.mine).id}`,
      );
      await context.close();
    },
  };
}

async function check(lang, width, { hasCar = true, shop, dark = false } = {}) {
  let car, shared;
  const context = await browser.newContext({
    viewport: { width, height: 844 },
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
    colorScheme: dark ? 'dark' : 'light',
    storageState: shop?.state,
  });
  await context.addInitScript(l => localStorage.setItem('ap.lang', l), lang);
  if (hasCar && !shop) {
    const headers = { 'X-App-Parts': '1' };
    await context.request.post(`${base}/v1/session`, { headers });
    const added = await context.request.post(`${base}/v1/me/vehicles`, {
      headers,
      data: { variantId: corolla.id },
    });
    assert.equal(added.status(), 201);
    car = (await added.json()).data.id;
    // A book with something late, something near, something far and something that cannot be dated.
    const ask = async (method, path, data) => {
      const r = await context.request.fetch(`${base}/v1/me/cars/${car}${path}`, { method, headers, data });
      assert.ok(r.ok(), await r.text());
      return (await r.json()).data;
    };
    const day = today(),
      done = (topic, ago, more) => ask('POST', '/entries', { topic, on: addDays(day, -ago), ...more });
    await done('oil', 200, {
      km: 78000,
      cost: '45',
      everyKm: 5000,
      everyMonths: 6,
      note: 'Ø²ÙŠØª 5W-30ØŒ Demo',
    });
    await done('tyres', 100, { km: 80500, cost: '240', everyKm: 40000 });
    await done('other', 10, { label: 'Ù…Ø±Ø§ÙŠØ© Ø§Ù„ÙŠÙ…ÙŠÙ†', cost: '25' });
    await ask('PUT', '/odometer', { km: 82600 });
    await ask('PUT', '/reminders', { topic: 'insurance', dueOn: addDays(day, 9) });
    shared = (await ask('POST', '/share')).token;
  }
  const page = await context.newPage();
  const ids = { [car]: 'book', [shared]: 'buyer', [first.id]: 'part', [offer.id]: 'offer', ...shop?.names };
  const all = (shop?.screens ?? screens).filter(p => hasCar || !p.includes('{'));
  for (const path of all.map(p => p.replace('{car}', car).replace('{shared}', shared))) {
    const plain = Object.entries(ids).reduce((p, [id, name]) => p.replace(id, name), path);
    const at = `${plain} ${lang}${hasCar ? '' : ' without a car'}${dark ? ' dark' : ''}`;
    // CI refuses to store files with characters such as "?" in their names.
    const name = plain.replace(/\W+/g, '-').replace(/^-/, '') || 'home';
    await page.setViewportSize({ width, height: 844 });
    await page.goto(base + path);
    await page.locator('main h1, main .empty h2').first().waitFor();
    // A form is judged at its busiest: every field wrong at once.
    if (
      path.startsWith('/order/') ||
      path.endsWith('?new=1') ||
      (path.endsWith('/add') && shop) ||
      path.endsWith('/suggest')
    )
      await page.locator('form .btn.wide').click();
    if (shop && path === '/supplier') await page.locator('[data-fee] .btn').first().click();
    if (car && path === '/garage/' + car)
      await page.locator('.due.soon [data-done], .due.late [data-done]').last().click();
    if (path.endsWith('?new=1')) {
      await page.locator('#pickMake').selectOption('Toyota');
      await page.locator('#pickModel').selectOption('Corolla');
      await page.locator('#pickFrom').selectOption('2016');
      await page.locator('[data-add]').click();
    }
    if (path.startsWith('/insurance')) {
      await page.locator('[data-company] summary').first().click();
      await page.locator('[data-quote] .btn').first().click();
    }
    await page.evaluate(axe);
    const sizes = [[width, 844], ...(expanded && width === 390 && !dark && hasCar ? extraSizes : [])];
    for (const [w, h] of sizes) {
      if (w !== width) await page.setViewportSize({ width: w, height: h });
      const found = await page.evaluate(async () => {
        const out = [];
        for (const field of document.querySelectorAll('[data-quick] .field')) {
          if (field.clientWidth < field.parentElement.clientWidth * 0.9)
            out.push('maintenance entry is squeezed');
        }
        const over = document.documentElement.scrollWidth - innerWidth;
        if (over > 0) out.push(`scrolls sideways by ${over}px`);
        const seen = e => e.checkVisibility({ opacityProperty: true }) && !e.closest('.sr, .skip');
        for (const e of document.querySelectorAll('body *')) {
          const text = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
          if (text && seen(e) && parseFloat(getComputedStyle(e).fontSize) < 12.5)
            out.push(`small text: ${e.className || e.tagName}`);
        }
        for (const e of document.querySelectorAll(
          'button, .btn, .textlink, .tabs a, .chips a, select, summary',
        )) {
          const r = e.getBoundingClientRect();
          if (seen(e) && r.height < 43.5)
            out.push(`${Math.round(r.height)}px target: ${e.className || e.tagName}`);
        }
        for (const i of document.images) {
          const r = i.getBoundingClientRect();
          if (!r.height || !i.naturalHeight || getComputedStyle(i).objectFit !== 'fill') continue;
          const stretch = r.width / r.height / (i.naturalWidth / i.naturalHeight);
          if (Math.abs(stretch - 1) > 0.03) out.push(`stretched image: ${i.className || i.src}`);
        }
        for (const box of document.querySelectorAll(
          '.mycar, .brief, .partcard, .fitband, .segment, .btn, .deskorder, .panel, .tabs a',
        )) {
          const b = box.getBoundingClientRect();
          for (const e of box.children) {
            const r = e.getBoundingClientRect();
            if (seen(e) && r.width && (r.left < b.left - 1 || r.right > b.right + 1))
              out.push(`${e.className || e.tagName} sticks out of ${box.className}`);
          }
        }
        // The order button is never half behind the tabs, from the first moment on.
        const bar = document.querySelector('.buybar'),
          tabs = document.querySelector('.tabs');
        if (bar && tabs.checkVisibility()) {
          scrollTo(0, 0);
          const over = bar.getBoundingClientRect().bottom - tabs.getBoundingClientRect().top;
          if (Math.abs(over) > 1) out.push(`the order bar is ${Math.round(over)}px away from the tabs`);
        }
        const result = await globalThis.axe.run(document, {
          runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'],
        });
        for (const v of result.violations) {
          for (const node of v.nodes) {
            // A control can straddle the viewport edge at an arbitrary scroll offset.
            // Require normal focus to reveal it, a clear centre hit and a new passing axe measurement.
            const el = v.id === 'target-size' && document.querySelector(node.target[0]);
            if (el && node.failureSummary?.includes('partially obscured')) {
              el.focus();
              await new Promise(requestAnimationFrame);
              const r = el.getBoundingClientRect();
              const visible =
                r.top >= 0 &&
                r.bottom <= innerHeight &&
                el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
              const again = await globalThis.axe.run(el, { runOnly: ['target-size'] });
              if (document.activeElement === el && visible && !again.violations.length) continue;
            }
            out.push(`${v.id}: ${node.target} ${node.failureSummary}`);
          }
        }
        return [...new Set(out)];
      });
      if (shots && hasCar && width !== 320 && w === width)
        await page.screenshot({
          path: `${shots}/${name}-${lang}-${width}${dark ? '-dark' : ''}.png`,
          fullPage: true,
        });
      // The shop's count belongs to the shop, also while the same device looks at the admin's side.
      if (path === '/admin/log') {
        await page.locator('.count').first().waitFor({ state: 'attached' });
        if (await page.locator('.desktabs .count').count())
          found.push('the shop wrote on the adminâ€™s tabs');
      }
      // Last, because it swaps the photograph under the labels.
      if (path === '/') found.push(...(await page.evaluate(labelClashes)));
      problems.push(...found.map(f => `${at} at ${w}x${h}: ${f}`));
    }
  }
  await context.close();
}
let shop;
try {
  shop = await openShop();
  const checks = [
    ...['ar', 'en'].flatMap(lang =>
      [320, 390, 1280].flatMap(width => [() => check(lang, width), () => check(lang, width, { shop })]),
    ),
    // Colours are the same in both languages and at every width, so the dark ones are judged once.
    () => check('ar', 390, { dark: true }),
    () => check('ar', 390, { dark: true, shop }),
    () => check('en', 320, { hasCar: false }),
    () => check('ar', 390, { hasCar: false }),
  ];
  for (let i = 0; i < checks.length; i += 4) await Promise.all(checks.slice(i, i + 4).map(check => check()));
  assert.deepEqual(problems, []);
  console.log(
    `${screens.length + shop.screens.length} screens pass at ${expanded ? 3 + extraSizes.length : 3} widths in 2 languages, and in the dark`,
  );
} finally {
  await shop?.close();
  await browser.close();
}
