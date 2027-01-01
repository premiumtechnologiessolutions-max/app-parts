// Exercise the real router and forms with intercepted APIs and static files. No server or database is used.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
try {
  const page = await browser.newPage({ serviceWorkers: 'block', viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => localStorage.setItem('ap.lang', 'en'));
  const origin = 'http://127.0.0.1',
    calls = [],
    codes = [],
    errors = [],
    identity = { garage: [], suppliers: [], admin: 'Staff' };
  let staffStatus = 'enroll',
    staffScope = 'catalogue',
    verifyStatus = 422,
    expireOnSearch = false;
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const request = route.request(),
      { pathname } = new URL(request.url()),
      method = request.method();
    const file = path => route.fulfill({ path: fileURLToPath(new URL('../public' + path, import.meta.url)) });
    if (request.isNavigationRequest()) return file('/index.html');
    if (/^\/(?:js|css)\/[\w/-]+\.(?:m?js|css)$/.test(pathname)) return file(pathname);
    if (!pathname.startsWith('/v1/')) return route.abort();
    calls.push(`${method} ${pathname}`);
    const success = data => route.fulfill({ json: { data } });
    const fail = (status, code) => route.fulfill({ status, json: { error: { code } } });
    switch (pathname) {
      case '/v1/shop/config':
        return success({ demo: false, me: null });
      case '/v1/session':
        return success({});
      case '/v1/admin/redeem':
        return success({ name: identity.admin });
      case '/v1/me':
        return success(identity);
      case '/v1/admin/staff-session':
        if (method === 'POST') {
          codes.push(request.postDataJSON());
          if (verifyStatus === 422) return fail(422, 'INVALID_STAFF_CODE');
          if (verifyStatus === 429) return fail(429, 'SLOW_DOWN');
          staffStatus = 'open';
        }
        return success({ status: staffStatus, scope: staffStatus === 'enroll' ? null : staffScope });
      case '/v1/admin/searches':
        if (expireOnSearch) {
          staffStatus = 'code';
          return fail(403, 'STAFF_CODE_REQUIRED');
        }
        return success([]);
      case '/v1/admin':
        return success({ waiting: { suppliers: 1 }, week: { placed: 0, delivered: 0, stopped: 0 } });
      case '/v1/admin/cases':
        return success({ items: [] });
      default:
        return fail(404, 'NOT_FOUND');
    }
  });

  await page.goto(`${origin}/admin#invite=fixture`);
  await page.getByRole('heading', { name: 'Set up your authenticator' }).waitFor();
  assert.equal(new URL(page.url()).hash, '');
  assert.deepEqual(
    calls.filter(call => !call.includes('/shop/config')),
    ['POST /v1/session', 'POST /v1/admin/redeem', 'GET /v1/me', 'GET /v1/admin/staff-session'],
  );

  staffStatus = 'code';
  await page.getByRole('button', { name: 'Try again' }).click();
  const code = page.getByLabel('Authenticator code'),
    verify = page.getByRole('button', { name: 'Verify access' }),
    error = page.locator('#staff-code-error');
  assert.equal(await code.getAttribute('autocomplete'), 'one-time-code');
  assert.equal(await page.locator('form[data-no-draft]').count(), 1);
  await verify.click();
  await error.getByText('Enter a 6-digit authenticator code.').waitFor();
  assert.deepEqual(codes, []);
  await code.fill('١٢٣٤٥٦');
  await verify.click();
  await error.getByText(/incorrect or expired/).waitFor();
  assert.deepEqual(codes, [{ code: '123456' }]);
  assert.equal(await code.inputValue(), '');

  verifyStatus = 429;
  await code.fill('123456');
  await verify.click();
  await error.getByText(/Too many attempts/).waitFor();
  await code.fill('123456');
  await page.locator('.lang').click();
  const arabicCode = page.getByLabel('رمز المصادقة');
  assert.equal(await arabicCode.inputValue(), '');
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.evaluate(() => JSON.stringify(sessionStorage).includes('123456')), false);

  verifyStatus = 200;
  await arabicCode.fill('٠١٢٣٤٥');
  await page.getByRole('button', { name: 'تأكيد الدخول', exact: true }).click();
  const tabs = page.locator('.desktabs');
  await tabs.waitFor();
  const tabUrls = () => tabs.locator('a').evaluateAll(links => links.map(link => link.getAttribute('href')));
  assert.deepEqual(await tabUrls(), ['/admin', '/admin/parts', '/admin/searches']);
  assert.deepEqual(codes.at(-1), { code: '012345' });
  assert.equal(calls.includes('GET /v1/admin'), false);
  await tabs.locator('a[href="/admin/searches"]').click();
  await tabs.locator('a[aria-current=page][href="/admin/searches"]').waitFor();
  assert.equal(calls.includes('GET /v1/admin/searches'), true);

  expireOnSearch = true;
  await page.locator('.lang').click();
  await page.getByRole('heading', { name: 'Verify staff access' }).waitFor();
  assert.equal(new URL(page.url()).pathname, '/admin/searches');

  staffStatus = 'open';
  await page.evaluate(async () => (await import('/js/app.js')).go('/admin/finance'));
  await page.getByText('Your account doesn’t have access to this section.').waitFor();
  assert.equal(
    calls.some(call => call.includes('/v1/admin/operations')),
    false,
  );
  const openAdmin = () => page.evaluate(async () => (await import('/js/app.js')).go('/admin'));
  staffScope = 'orders';
  await openAdmin();
  assert.deepEqual(await tabUrls(), ['/admin', '/admin/orders']);
  staffScope = 'network';
  await openAdmin();
  assert.deepEqual(await tabUrls(), ['/admin', '/admin/suppliers', '/admin/places']);
  staffScope = 'full';
  await openAdmin();
  await page.locator('.waits').waitFor();
  assert.equal(calls.includes('GET /v1/admin'), true);
  assert.deepEqual(errors, []);
  console.log('Staff enrollment, verification, scope and session expiry passed.');
} finally {
  await browser.close();
}
