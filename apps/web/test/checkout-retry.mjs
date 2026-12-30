// Synthetic checkout only. Serve modules from disk and intercept every browser request.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<main></main>' });
    if (/^\/js\/[\w/-]+\.m?js$/.test(path))
      return route.fulfill({
        path: fileURLToPath(new URL('../public' + path, import.meta.url)),
        contentType: 'text/javascript',
      });
    return route.abort();
  });
  const open = async (
    offer,
    available,
    { version = 1, failRead = false, quantity = 2, lang = 'en' } = {},
  ) => {
    await page.goto('http://127.0.0.1/');
    await page.evaluate(
      async ({ offer, available, version, failRead, quantity, lang }) => {
        const { checkout } = await import('/js/views/checkout.js');
        const { api } = await import('/js/api.js');
        const { store } = await import('/js/store.js');
        const { checkContact } = await import('/js/domain/contact.mjs');
        store.lang = lang;
        api.part = async () => ({
          id: 'example',
          kind: 'brake_pads',
          name: { ar: 'فحمات فرامل', en: 'Pads' },
          offers: available
            ? [{ id: offer, available, version, condition: 'new', supplier: 'Test', unitMinor: '1234' }]
            : [],
        });
        api.placeOrder = async input => {
          const key = 'receipt.' + input.requestId;
          const original = JSON.parse(sessionStorage.getItem(key));
          const terms = [input.offerId, input.quantity, input.version];
          sessionStorage.setItem('lastOrder', JSON.stringify({ id: input.requestId, terms }));
          if (original) {
            if (JSON.stringify(original.terms) !== JSON.stringify(terms))
              throw Object.assign(new Error(), { code: 'OFFER_CHANGED', status: 409 });
          } else {
            if (input.quantity > available || input.version !== version)
              throw Object.assign(new Error(), { code: 'OFFER_CHANGED', status: 409 });
            sessionStorage.setItem(
              key,
              JSON.stringify({ ...checkContact(input).value, unitMinor: '1234', terms }),
            );
            if (offer !== 'B') throw Object.assign(new Error(), { code: 'OFFLINE' });
          }
          return { id: input.requestId };
        };
        api.order = async id => {
          if (failRead) throw new Error('No receipt');
          return JSON.parse(sessionStorage.getItem('receipt.' + id));
        };
        const root = document.querySelector('main');
        const view = await checkout({
          params: { offer },
          query: new URLSearchParams({ part: 'example', n: quantity }),
          go: path => (root.textContent = path),
        });
        root.innerHTML = view.body.s;
        view.mount?.(root);
      },
      { offer, available, version, failRead, quantity, lang },
    );
    if (!(await page.locator('#fullName').count())) return;
    await page.locator('#fullName').fill('Test Buyer');
    await page.locator('#phone').fill('71 123 456');
    await page.locator('#governorate').selectOption('beirut');
    await page.locator('#address').fill('Original street');
  };
  const lastOrder = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('lastOrder')));
  const submit = () => page.locator('form button.wide').click();
  await open('A', 3, { quantity: 5 });
  await submit();
  await page.locator('[data-problem] .notice').waitFor();
  const orderA = await lastOrder();
  assert.deepEqual(orderA.terms, ['A', 3, 1]);
  await open('B', 3);
  await submit();
  await page.getByText(/^\/orders\//).waitFor();
  await open('A', 1, { quantity: 5, version: 2 });
  await page.locator('#address').fill('Changed street');
  await submit();
  await page.getByText(/retry did not change/).waitFor();
  assert.equal(await page.locator('form button').count(), 0);
  assert.deepEqual(await lastOrder(), orderA);
  assert.equal(
    await page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('receipt.')).length),
    2,
  );
  await open('A', 1, { quantity: 5, version: 2, failRead: true });
  await submit();
  await page.getByText(/could not verify/).waitFor();
  await open('A', 1, { quantity: 5, version: 2 });
  await submit();
  await page.getByText(/^\/orders\//).waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('ap.request')), null);
  await open('C', 1, { quantity: 1 });
  await submit();
  await page.locator('[data-problem] .notice').waitFor();
  const orderC = await lastOrder();
  await open('C', 0, { quantity: 1, version: 2, lang: 'ar' });
  await page.getByRole('button', { name: 'جرّب مرّة تانية' }).waitFor();
  assert.equal(await page.locator('form .lines').count(), 0);
  assert.deepEqual(await lastOrder(), orderC);
  await submit();
  await page.getByText(`/orders/${orderC.id}`, { exact: true }).waitFor();
  assert.deepEqual(await lastOrder(), orderC);
  assert.equal(await page.evaluate(() => sessionStorage.getItem('ap.request')), null);
  await open('C', 0, { quantity: 1 });
  await page.getByText('This offer is no longer available').waitFor();
  assert.equal(await page.locator('form').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'PASS interrupted checkout, changed address, clamped quantity, sold-out recovery and receipt outage',
  );
} finally {
  await browser.close();
}
