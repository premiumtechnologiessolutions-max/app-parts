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
let first, offer;
for (const p of (await read('/v1/shop/parts?kind=brake_pads')).items) {
  first = p;
  offer = (await read(`/v1/shop/parts/${p.id}`)).offers.find(o => o.available >= 4);
  if (offer) break;
}
const corolla = (await read('/v1/shop/vehicles/years?make=Toyota&model=Corolla')).find(c => c.year === 2016);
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
  '/parts?q=brake+noise',
  '/parts?q=siyarte+ma+3am+tedour',
  '/car/{shared}',
  '/services',
  '/services/suggest',
  '/lights',
  '/roadside',
  '/supplier',
  '/library',
];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const problems = [];

/** Lays the four labels out on every car photograph we have, and reports the ones that touch or leave the frame. */
const labelClashes = async () => {
  const { photos } = await import('/js/photos.js');
  const { placeSpots } = await import('/js/visuals.js');
  const img = document.querySelector('.spots .car');
  const out = [];
  for (const [name, p] of Object.entries(photos)) {
    img.width = p.w;
    img.height = p.h;
    img.src = `/img/cars/${name}.webp`;
    await img.decode();
    const at = { engine: 'hood', lights: 'lamp', brakes: 'front', tyres: 'rear' };
    const boxes = [...document.querySelectorAll('.spot')].map(s => {
      [s.dataset.x, s.dataset.y] = p[at[s.dataset.zone]];
      return s.querySelector('span');
    });
    placeSpots(document);
    const r = boxes.map(b => b.getBoundingClientRect());
    const bay = document.querySelector('.bay').getBoundingClientRect();
    r.forEach((m, i) => {
      if (m.left < 0 || m.right > innerWidth || m.top < bay.top || m.bottom > bay.bottom)
        out.push(`${name}: a label leaves its frame`);
      for (const n of r.slice(i + 1))
        if (m.left < n.right && n.left < m.right && m.top < n.bottom && n.top < m.bottom)
          out.push(`${name}: labels touch`);
    });
  }
  return out;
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
      fullName: 'زبون تجربة',
      phone: phones[orders.length],
      governorate: 'bekaa',
      address: 'زحلة، عنوان تجربة',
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
  const link = execFileSync(process.execPath, ['scripts/invite-admin.mjs', 'تجربة', base], {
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
    await done('oil', 200, { km: 78000, cost: '45', everyKm: 5000, everyMonths: 6, note: 'زيت 5W-30، Demo' });
    await done('tyres', 100, { km: 80500, cost: '240', everyKm: 40000 });
    await done('other', 10, { label: 'مراية اليمين', cost: '25' });
    await ask('PUT', '/odometer', { km: 82600 });
    await ask('PUT', '/reminders', { topic: 'insurance', dueOn: addDays(day, 9) });
    shared = (await ask('POST', '/share')).token;
  }
  const page = await context.newPage();
  const ids = { [car]: 'book', [shared]: 'buyer', [first.id]: 'part', [offer.id]: 'offer', ...shop?.names };
  const all = (shop?.screens ?? screens).filter(p => hasCar || !p.includes('{'));
  for (const path of all.map(p => p.replace('{car}', car).replace('{shared}', shared))) {
    const plain = Object.entries(ids).reduce((p, [id, name]) => p.replace(id, name), path);
    const at = `${plain} ${lang} ${width}${hasCar ? '' : ' without a car'}${dark ? ' dark' : ''}`;
    // CI refuses to store files with characters such as "?" in their names.
    const name = plain.replace(/\W+/g, '-').replace(/^-/, '') || 'home';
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
    await page.evaluate(axe);
    const found = await page.evaluate(async () => {
      const out = [];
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
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
      });
      for (const v of result.violations) out.push(`${v.id}: ${v.nodes.map(n => n.target).join(' ')}`);
      return [...new Set(out)];
    });
    if (shots && hasCar && width !== 320)
      await page.screenshot({
        path: `${shots}/${name}-${lang}-${width}${dark ? '-dark' : ''}.png`,
        fullPage: true,
      });
    // The shop's count belongs to the shop, also while the same device looks at the admin's side.
    if (path === '/admin/log') {
      await page.locator('.count').first().waitFor({ state: 'attached' });
      if (await page.locator('.desktabs .count').count()) found.push('the shop wrote on the admin’s tabs');
    }
    // Last, because it swaps the photograph under the labels.
    if (path === '/') found.push(...(await page.evaluate(labelClashes)));
    problems.push(...found.map(f => `${at}: ${f}`));
  }
  await context.close();
}
let shop;
try {
  shop = await openShop();
  // Keep the same matrix on small development machines without starving a browser tab.
  const checks = [];
  for (const language of ['ar', 'en'])
    for (const width of [320, 390, 1280]) {
      checks.push(
        () => check(language, width),
        () => check(language, width, { shop }),
      );
    }
  checks.push(
    () => check('ar', 390, { dark: true }),
    () => check('ar', 390, { dark: true, shop }),
    () => check('en', 320, { hasCar: false }),
    () => check('ar', 390, { hasCar: false }),
  );
  const workers = Math.max(1, Math.min(checks.length, Number(process.env.LOOK_WORKERS) || 4));
  await Promise.all(
    Array.from({ length: workers }, async () => {
      while (checks.length) await checks.shift()();
    }),
  );
  assert.deepEqual(problems, []);
  console.log(
    `${screens.length + shop.screens.length} screens pass at 3 widths in 2 languages, and in the dark`,
  );
} finally {
  await shop?.close();
  await browser.close();
}
