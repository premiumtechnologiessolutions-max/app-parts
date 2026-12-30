// Synthetic supplier editor: serve local modules and intercept every browser request.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', err => errors.push(err.stack));
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/')
      return route.fulfill({ contentType: 'text/html', body: '<main></main><div class="live"></div>' });
    // The supplier gate imports refreshMe; this editor fixture has no application shell.
    if (path === '/js/app.js')
      return route.fulfill({
        contentType: 'text/javascript',
        body: 'export const refreshMe = async () => {};',
      });
    if (/^\/js\/[\w/-]+\.m?js$/.test(path))
      return route.fulfill({
        path: fileURLToPath(new URL('../public' + path, import.meta.url)),
        contentType: 'text/javascript',
      });
    return route.abort();
  });
  await page.goto('http://127.0.0.1/');
  const result = await page.evaluate(async () => {
    const { editPart } = await import('/js/views/supplier-parts.js');
    const { api } = await import('/js/api.js');
    const { store } = await import('/js/store.js');
    const { keepPage, restorePage } = await import('/js/memory.js');
    store.lang = 'en';
    store.suppliers = [{ id: 'shop', name: 'Test supplier' }];
    const car = id => ({ id, make: 'Test', model: 'Car', year: 2020 });
    let offer = {
      id: 'offer',
      name: { en: 'Pads', ar: 'فحمات' },
      kind: 'brake_pads',
      manufacturer: 'Test',
      partNumber: 'P1',
      description: '',
      condition: 'new',
      status: 'active',
      reserved: 0,
      unitMinor: '1000',
      onHand: 5,
      version: 1,
      fitRevision: 1,
      fits: [car('original')],
    };
    const root = document.querySelector('main');
    let onReload = () => {};
    const values = () => ({
      price: root.querySelector('[name=price]').value,
      stock: root.querySelector('[name=stock]').value,
      fits: JSON.parse(root.querySelector('[name=cars]').value).map(c => c.id),
    });
    const render = async () => {
      const view = await editPart({ params: { id: 'offer' }, reload, go: async () => {} });
      root.innerHTML = view.body.s;
      view.mount(root);
      restorePage('editor', root);
    };
    async function reload() {
      keepPage('editor', root);
      await render();
      onReload();
    }
    api.offer = async () => structuredClone(offer);
    api.vehicles = async () => [];
    await render();

    // An existing pre-fix tab may already contain an unscoped stale snapshot.
    root.querySelector('form').removeAttribute('data-no-draft');
    root.querySelector('[name=price]').value = '99';
    root.querySelector('[name=stock]').value = '99';
    root.querySelector('[name=cars]').value = JSON.stringify([car('stale')]);
    keepPage('editor', root);
    offer = { ...offer, unitMinor: '2200', onHand: 3, version: 2, fitRevision: 2, fits: [car('current')] };
    store.lang = 'ar';
    await render();
    const languageSwitch = values();

    // New edits must not be reapplied with newer concurrency tokens after a 409.
    const attempts = [];
    const done = new Promise(resolve => (onReload = resolve));
    api.saveOffer = async (id, input) => {
      attempts.push({ id, ...input });
      if (attempts.length === 1) {
        offer = { ...offer, unitMinor: '3300', onHand: 2, version: 3, fitRevision: 3, fits: [car('latest')] };
        throw Object.assign(new Error('conflict'), { status: 409 });
      }
    };
    root.querySelector('[name=price]').value = '88';
    root.querySelector('[name=stock]').value = '88';
    root.querySelector('[name=cars]').value = JSON.stringify([car('unsaved')]);
    root.querySelector('form').requestSubmit();
    await done;
    const conflictReload = values();
    root.querySelector('form').requestSubmit();
    await new Promise(resolve => setTimeout(resolve, 0));
    return { languageSwitch, conflictReload, attempts };
  });
  assert.deepEqual(result.languageSwitch, { price: '22', stock: '3', fits: ['current'] });
  assert.deepEqual(result.conflictReload, { price: '33', stock: '2', fits: ['latest'] });
  assert.deepEqual(result.attempts[1], {
    id: 'offer',
    version: 3,
    seen: 2,
    fitRevision: 3,
    price: '33',
    stock: '2',
    fits: ['latest'],
  });
  assert.deepEqual(errors, []);
  console.log('PASS supplier editor discards stale drafts on language switch and conflict reload');
} finally {
  await browser.close();
}
