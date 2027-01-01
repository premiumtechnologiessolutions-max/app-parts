// Disposable database and restricted server. No operator keys or live communication providers.
import { fork } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
const port = '35879',
  origin = 'http://127.0.0.2:' + port;
const shots = process.env.SCREENSHOT_DIR;
if (shots) mkdirSync(shots, { recursive: true });
const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const child = fork('scripts/studio/serve.mjs', [], {
  env: { ...process.env, DEMO_DATA: '1', STUDIO_PORT: port },
});
const exited = once(child, 'exit');
let browser;
try {
  const [state] = await Promise.race([once(child, 'message'), exited]);
  assert.equal(state, 'ready');
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-proxy-server'],
  });
  const failures = [];
  for (const [width, lang, colorScheme] of [
    [390, 'ar', 'light'],
    [1360, 'en', 'light'],
    [320, 'en', 'dark'],
    [768, 'ar', 'dark'],
  ]) {
    const c = await browser.newContext({
      viewport: { width, height: width === 390 ? 844 : 900 },
      colorScheme,
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    const p = await c.newPage();
    p.setDefaultTimeout(10000);
    await c.addInitScript(l => localStorage.setItem('ap.lang', l), lang);
    // Bound to the reference's actual review window so later runs do not depend on a live illustration.
    await p.clock.setFixedTime(new Date('2026-12-27T09:00:00Z'));
    p.on('pageerror', e => failures.push(e.message));
    p.on('request', r => {
      if (!r.url().startsWith(origin + '/')) failures.push('unexpected request');
    });
    const find = sel => p.locator(sel);
    const ready = async () => {
      await find('main h1').waitFor();
      await find('main[aria-busy]').waitFor({ state: 'detached' });
      assert.equal(await find('#alert').textContent(), '');
    };
    const click = async sel => {
      await find(sel).click();
      await ready();
    };
    const action = a => click('main [data-action="' + a + '"]');
    const snap = async name => {
      await p.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(i => i.decode()));
        window.scrollTo(0, 0);
      });
      const check = await p.evaluate(async () => {
        const v = (
          await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
          })
        ).violations;
        return {
          over: document.documentElement.scrollWidth - innerWidth,
          violations: v.map(x => [x.id, x.nodes.map(n => n.target)]),
          small: [...document.querySelectorAll('a,button')]
            .filter(b => b.checkVisibility() && (b.offsetHeight < 44 || b.offsetWidth < 44))
            .map(b => b.outerHTML.slice(0, 95)),
        };
      });
      if (check.over || check.violations.length || check.small.length) failures.push([width, name, check]);
      if (shots)
        await p.screenshot({ path: shots + '/' + lang + '-' + width + '-' + name + '.png', fullPage: true });
    };
    await p.goto(origin + '/demo');
    await ready();
    await p.evaluate(axe);
    assert.equal(await find('html').getAttribute('dir'), lang === 'ar' ? 'rtl' : 'ltr');
    await snap('01-start');
    const selected = width === 390 ? 0 : width === 1360 ? 1 : 2;
    await click('[data-car="' + selected + '"]');
    await click('[data-kind="' + ['brake_pads', 'oil_filter', 'headlamp'][selected] + '"]');
    if (width === 320) {
      await click('nav [data-action=insurance]');
      assert.equal(await find('.directory').count(), 0);
      await action('garage');
      assert.equal(await find('.directory').count(), 1);
      await click('nav [data-action=parts]');
    }
    await find('[data-action=offers]').focus();
    await p.keyboard.press('Enter');
    await find('[data-offer]').first().waitFor();
    await ready();
    assert.ok((await find('[data-offer]').count()) >= 2);
    await snap('02-offers');
    const item = await find('[data-offer][aria-pressed=true]').getAttribute('data-offer');
    await action('place');
    await snap('03-supplier');
    const orders = async () => (await (await c.request.get(origin + '/v1/me/orders')).json()).data;
    const list = await orders();
    assert.equal(list.length, 1);
    const order = list[0];
    assert.equal(order.state, 'processing');
    assert.match(await find('[data-stock]').textContent(), /1 (reserved|محجوز)/);
    const headers = { Origin: origin, 'X-App-Parts': '1' };
    const data = { id: order.id, version: order.version, step: 'stock' };
    const stock = async version =>
      await (await c.request.post(origin + '/demo-action', { headers, data: { ...data, version } })).json();
    const before = await stock(order.version);
    assert.equal(before.reserved, 1);
    assert.equal(
      (
        await c.request.post(origin + '/demo-action', {
          headers: { ...headers, Origin: 'https://example.invalid' },
          data,
        })
      ).status(),
      403,
    );
    const other = await browser.newContext();
    await other.request.post(origin + '/v1/session', { headers });
    const stranger = await other.request.post(origin + '/demo-action', { headers, data });
    assert.ok([403, 404].includes(stranger.status()));
    await other.close();
    await click('[data-fee="5.00"]');
    await p.reload();
    await ready();
    await p.evaluate(axe);
    assert.equal(await find('[data-fee="5.00"]').getAttribute('aria-pressed'), 'true');
    assert.equal((await orders()).length, 1);
    await action('confirm');
    assert.equal((await c.request.post(origin + '/demo-action', { headers, data })).status(), 409);
    await snap('04-approval');
    const current = (await orders())[0];
    assert.equal(current.confirmed, true);
    assert.equal(current.agreed, false);
    assert.equal(BigInt(current.dueMinor), BigInt(current.totalMinor) + 500n);
    if (width === 768) await action('declined');
    else {
      await action('agree');
      await snap('05-agreed');
      await action('shipped');
      await snap('06-shipped');
      await action('delivered');
      await snap('07-receipt');
    }
    const finished = (await orders())[0];
    assert.equal(finished.state, width === 768 ? 'cancelled' : 'delivered');
    const after = await stock(finished.version);
    assert.equal(after.reserved, 0);
    assert.equal(after.onHand, before.onHand - (width === 768 ? 0 : 1));
    await click('nav [data-action=insurance]');
    await click('[data-tier="1"]');
    assert.match(await find('.delta').textContent(), /250,000/);
    await snap('08-insurance');
    await action('quotes');
    await find('dialog.personal').waitFor();
    await snap('09-quote-entry');
    await p.keyboard.press('Escape');
    await find('dialog.personal').waitFor({ state: 'detached' });
    await action('preview');
    await snap('11-request');
    const brief = await find('.brief').textContent();
    assert.match(brief, /MEDGULF/);
    assert.match(brief, /750,000/);
    assert.ok(brief.includes(['BMW 3 Series 2022', 'Toyota Corolla 2021', 'Kia Sportage 2025'][selected]));
    assert.equal(await find('.brief li').count(), 3);
    assert.ok(!brief.includes('$65'));
    assert.equal(await find('.brief dd bdi[dir=ltr]').evaluate(el => el.getClientRects().length), 1);

    await p.emulateMedia({ media: 'print' });
    assert.equal(await find('.brief').isVisible(), true);
    assert.equal(await find('.brief button').first().isVisible(), false);
    await p.emulateMedia({ media: 'screen' });
    await action('edit');
    await click('[data-provider=adir]');
    assert.equal(await find('.cost').count(), 0);
    await action('preview');
    assert.match(await find('.brief').textContent(), /ADIR/);
    assert.doesNotMatch(await find('.brief').textContent(), /MEDGULF|750,000/);
    await action('edit');
    await click('[data-provider=medgulf]');
    await click('[data-tier="1"]');
    await p.reload();
    await ready();
    await p.evaluate(axe);
    assert.equal(await find('[data-tier="1"]').getAttribute('aria-pressed'), 'true');
    const directory = await c.newPage();
    await directory.clock.setFixedTime(new Date('2026-12-27T09:00:00Z'));
    await directory.goto(origin + (await find('main a.directory').getAttribute('href')));
    const upper = directory.locator('[data-limit="2"]');
    const note = directory.locator('[data-letter]'),
      recipient = directory.locator('[data-recipient]'),
      ceiling = directory.locator('[data-request-limit]');
    const request = await note.textContent();
    assert.match(request, /MEDGULF/);
    assert.match(request, /USD 750,000/);
    assert.ok(request.includes(['BMW 3 Series 2022', 'Toyota Corolla 2021', 'Kia Sportage 2025'][selected]));
    assert.doesNotMatch(request, /(?:USD |\$)65|[a-f0-9]{8}-[a-f0-9]{4}-|\+961/i);
    assert.equal(await recipient.inputValue(), 'medgulf');
    assert.equal(await ceiling.inputValue(), '1');
    await upper.focus();
    assert.ok(
      (await directory.locator('.my-policy').textContent()).includes(['BMW', 'Toyota', 'Kia'][selected]),
    );
    await directory.keyboard.press('Enter');
    assert.equal(await upper.getAttribute('aria-pressed'), 'true');
    const expected = await directory.evaluate(() =>
      [20, 500000].map(
        n => 'USD ' + n.toLocaleString(document.documentElement.lang === 'ar' ? 'ar-LB' : 'en-GB'),
      ),
    );
    assert.deepEqual(await directory.locator('[data-difference] bdi').allTextContents(), expected);
    assert.equal(await directory.locator('[data-company="medgulf"] [name=premium]').inputValue(), '');
    assert.equal(await directory.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    if (shots)
      await directory.screenshot({
        path: shots + '/' + lang + '-' + width + '-10-guide.png',
        fullPage: true,
      });
    assert.match(await note.textContent(), /1,000,000/);
    await directory.locator('[data-company=medgulf] [data-prepare]').click();
    assert.equal(await ceiling.inputValue(), '2');
    await recipient.selectOption('adir');
    assert.match(await note.textContent(), /ADIR/);
    assert.doesNotMatch(await note.textContent(), /MEDGULF|1,000,000/);
    assert.equal(await ceiling.isVisible(), false);
    assert.equal(new URL(directory.url()).search, '?type=m&company=adir');
    await recipient.selectOption('medgulf');
    await ceiling.selectOption('1');
    assert.equal(await note.textContent(), request);
    assert.equal(new URL(directory.url()).search, '?type=m&company=medgulf&limit=750000');
    // The shell changes language while ratings are still loading. Wait for the translated draft itself.
    const switchTo = async target => {
      await directory.locator('.lang').click();
      await directory
        .locator('html[lang=' + target + '] [data-letter]', {
          hasText: target === 'ar' ? /^مرحبا MEDGULF/ : /^Hello MEDGULF/,
        })
        .waitFor();
      assert.match(await note.textContent(), /USD 750,000/);
    };
    await switchTo(lang === 'ar' ? 'en' : 'ar');
    assert.notEqual(await note.textContent(), request);
    await switchTo(lang);
    assert.equal(await note.textContent(), request);
    assert.equal(await directory.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await directory.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async value => {
            window.copied = value;
          },
        },
      }),
    );
    await directory.locator('[data-copy]').click();
    assert.equal(await directory.evaluate(() => window.copied), request);
    if (shots) {
      await directory
        .locator('.quote-letter')
        .evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await directory.screenshot({ path: shots + '/' + lang + '-' + width + '-12-letter.png' });
    }
    await directory.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }),
    );
    await directory.locator('[data-copy]').click();
    assert.equal(await directory.evaluate(() => getSelection().toString()), request);
    // A saved tab must not copy a published example once it expires.
    await directory.clock.setFixedTime(new Date('2027-03-27T09:00:00Z'));
    await directory.locator('[data-copy]').click();
    assert.doesNotMatch(await note.textContent(), /750,000/);
    assert.equal(await ceiling.isVisible(), false);
    assert.equal(new URL(directory.url()).search, '?type=m&company=medgulf');
    await directory.close();
    await click('[data-cover=a]');
    assert.equal(await find('.cost').count(), 0);
    await snap('09-all-risks');
    await click('[data-provider=cumberland]');
    assert.equal(await find('[data-provider=cumberland]').getAttribute('aria-pressed'), 'true');
    await click('[data-cover=m]');
    assert.equal(await find('[data-provider=cumberland]').count(), 0);
    assert.equal(await find('[data-provider=medgulf]').getAttribute('aria-pressed'), 'true');
    await click('nav [data-action=parts]');
    await action('reset');
    await action('offers');
    assert.equal(await find('[data-offer][aria-pressed=true]').getAttribute('data-offer'), item);
    await action('place');
    await action('cancel');
    assert.equal((await orders()).filter(o => o.state === 'cancelled').length, width === 768 ? 2 : 1);
    if (width === 390 || width === 1360) {
      await action('reset');
      await action('offers');
      await action('place');
      const free = width === 390;
      if (free) await click('[data-fee="0"]');
      await action('confirm');
      const confirmed = (await orders()).find(o => o.state === 'processing');
      assert.equal(confirmed.agreed, free);
      assert.equal(confirmed.deliveryMinor, free ? '0' : '250');
      if (free) {
        assert.equal(await find('[data-action=agree]').count(), 0);
        assert.match(await find('h1').textContent(), /مجّاني/);
        assert.equal(confirmed.totalMinor, confirmed.dueMinor);
        await action('shipped');
        await action('delivered');
      } else {
        await action('cancel');
      }
      const finalOrder = (await orders()).find(o => o.id === confirmed.id);
      assert.equal(finalOrder.state, free ? 'delivered' : 'cancelled');
      const released = await (
        await c.request.post(origin + '/demo-action', {
          headers,
          data: { id: finalOrder.id, version: finalOrder.version, step: 'stock' },
        })
      ).json();
      assert.equal(released.reserved, 0);
      assert.equal(released.onHand, after.onHand - (free ? 1 : 0));
      console.log(
        free ? 'Free delivery without extra approval passed' : 'Buyer refusal of paid delivery passed',
      );
    }
    await click('[data-action=lang]');
    assert.notEqual(await find('html').getAttribute('lang'), lang);
    await c.close();
    console.log(
      lang,
      width,
      colorScheme,
      'order, stock, role isolation, fee, reload, cancellation and cover passed',
    );
  }
  if (failures.length) console.log(JSON.stringify(failures));
  assert.deepEqual(failures, []);
} finally {
  await browser?.close();
  if (child.connected) child.send('stop');
  const [code] = await exited;
  assert.equal(code, 0);
}
