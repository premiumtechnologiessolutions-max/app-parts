import { test } from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../public/js/api.js';
import { readPolicies, savePolicy } from '../public/js/insurance-data.js';
import { quoteKey } from '../public/js/quote-storage.js';
import { store } from '../public/js/store.js';
import { insurancePage } from '../public/js/views/insurance.js';

const key = quoteKey(undefined, 'm');
const managed = 'lb_0123456789abcdef0123456789abcdef';
const managedName = { en: 'Example <Mutual>', ar: 'شركة تجريبية' };
const received = {
  state: 'received',
  premium: 12575,
  deductible: null,
  limit: 50000000,
  exclusions: 'Glass',
  recorded: null,
  providerName: managedName,
};

function localStorageFixture(t) {
  const memory = new Map();
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: key => memory.get(key) ?? null,
      setItem: (key, value) => memory.set(key, value),
      removeItem: key => memory.delete(key),
    },
  });
  t.after(() =>
    descriptor
      ? Object.defineProperty(globalThis, 'localStorage', descriptor)
      : delete globalThis.localStorage,
  );
}

test('stored names are optional and clearing an unavailable company preserves other records', t => {
  localStorageFixture(t);
  localStorage.setItem(key, JSON.stringify({ medgulf: 45, [managed]: received }));
  const stored = readPolicies(key);
  assert.deepEqual(stored[managed], received);
  assert.equal(stored.medgulf.premium, 4500);
  savePolicy(key, managed, { ...received, providerName: { en: 123, ar: managedName.ar } });
  assert.equal(readPolicies(key)[managed].providerName, undefined);
  assert.equal(readPolicies(key)[managed].premium, 12575);
  assert.deepEqual(savePolicy(key, managed, null), { medgulf: stored.medgulf });
  assert.deepEqual(readPolicies(key), { medgulf: stored.medgulf });
});

test('saved quotes stay visible and clearable across delisting, coverage withdrawal and outages', async t => {
  localStorageFixture(t);
  store.lang = 'en';
  localStorage.setItem(key, JSON.stringify({ medgulf: 45 }));
  savePolicy(key, managed, received);
  const provider = {
    code: managed,
    name: managedName.en,
    nameAr: managedName.ar,
    covers: 'm',
    url: 'https://example.invalid/',
  };
  let directory = [provider];
  t.mock.method(api, 'insurers', async () => {
    if (directory === null) throw new Error('offline');
    return directory;
  });
  t.mock.method(api, 'terms', async () => []);
  t.mock.method(api, 'ratings', async () => []);
  const render = async () => String((await insurancePage({ query: new URLSearchParams('type=m') })).body);

  const listed = await render();
  assert.match(listed, new RegExp(`data-company="${managed}"`));
  assert.doesNotMatch(listed, new RegExp(`data-clear-saved-quote="${managed}"`));

  directory = [{ ...provider, covers: 'b' }];
  const withdrawn = await render();
  assert.match(withdrawn, /Coverage no longer listed for this provider/);
  assert.doesNotMatch(withdrawn, new RegExp(`data-company="${managed}"`));

  directory = [];
  const delisted = await render();
  assert.match(delisted, /Provider no longer listed/);
  assert.match(delisted, new RegExp(`data-clear-saved-quote="${managed}"`));
  assert.match(delisted, /Example &lt;Mutual&gt;/);
  assert.doesNotMatch(delisted, /Example <Mutual>/);
  assert.match(delisted, /MEDGULF/);

  directory = null;
  const offline = await render();
  assert.match(offline, /Provider directory unavailable/);
  assert.match(offline, /data-insurer-directory/);
  assert.match(offline, /data-retry/);
  assert.match(offline, /USD 125\.75/);
  assert.match(offline, new RegExp(`data-clear-saved-quote="${managed}"`));

  store.lang = 'ar';
  assert.match(await render(), new RegExp(managedName.ar));
  directory = [provider];
  const recovered = await render();
  assert.doesNotMatch(recovered, /data-insurer-directory/);
  assert.match(recovered, new RegExp(`data-saved-quote="${managed}"`));
});
