// Remembers, for each step of the browser's history, where the driver was and what they had typed, so that
// back, forward, a reload or a change of language never empties a form. Kept in this tab only.
const LIMIT = 30;
const box = (() => {
  try {
    return sessionStorage;
  } catch {
    return null; // storage blocked: the app works, it just forgets
  }
})();
// If storage is blocked or full, a retry during this visit must still have the same id.
const volatile = new Map();
const read = (k, d) => {
  if (volatile.has(k)) return volatile.get(k) ?? d;
  try {
    return JSON.parse(box.getItem('ap.' + k)) ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    volatile.delete(k);
    v == null ? box.removeItem('ap.' + k) : box.setItem('ap.' + k, JSON.stringify(v));
  } catch {
    volatile.set(k, v);
  }
};

const historyPages = () => {
  const list = read('pages', []);
  return Array.isArray(list) ? list.filter(p => p && typeof p.key === 'string') : [];
};
export function forgetSessionForms() {
  for (const k of ['pages', 'draft', 'remember', 'request']) write(k, null);
}
export const newKey = () => crypto.randomUUID().slice(0, 8);
// A one-time code is worth nothing later, and putting it back would send it again.
const inputs = root => [
  ...root.querySelectorAll(
    'form:not([data-no-draft]) :is(input,select,textarea)[name]:not([autocomplete=one-time-code],[type=password],[type=file],[name=code])',
  ),
];
const ticked = e => e.type === 'radio' || e.type === 'checkbox';
const label = e => JSON.stringify([e.form?.dataset.draft ?? '', e.name, ticked(e) ? e.value : null]);
// Only unsaved edits survive. A newer saved amount or vote always wins over a history snapshot.
const initial = e =>
  e.matches('select')
    ? ([...e.options].find(o => o.defaultSelected)?.value ?? e.options[0]?.value)
    : e.defaultValue;
const disclosures = root => [...root.querySelectorAll('details[data-remember-open]')];

/** Notes the scroll position and every form value under `root`. */
export function keepPage(key, root) {
  const values = Object.fromEntries(
    inputs(root)
      .filter(e => !e.form?.dataset.draft || e.value !== initial(e))
      .map(e => [
        label(e),
        { value: ticked(e) ? e.checked : e.value, base: e.form?.dataset.draft ? initial(e) : undefined },
      ]),
  );
  const open = disclosures(root)
    .filter(el => el.open)
    .map(el => el.dataset.rememberOpen);
  const pages = historyPages().filter(p => p.key !== key);
  write('pages', [...pages, { key, y: Math.round(scrollY), values, open }].slice(-LIMIT));
}
/** Puts the values back, tells the screen they changed, and returns where to scroll. */
export function restorePage(key, root) {
  const page = historyPages().find(p => p.key === key);
  if (!page) return 0;
  for (const el of disclosures(root)) el.open = page.open?.includes(el.dataset.rememberOpen) ?? false;
  for (const e of inputs(root)) {
    const saved = page.values?.[label(e)];
    if (!saved || (saved.base !== undefined && initial(e) !== saved.base)) continue;
    const v = saved.value;
    if (v === undefined || v === (ticked(e) ? e.checked : e.value)) continue;
    if (ticked(e)) e.checked = v;
    else e.value = v;
    e.dispatchEvent(new Event(ticked(e) || e.matches('select') ? 'change' : 'input', { bubbles: true }));
  }
  return page.y;
}

// Older tabs stored one object. Keep that unresolved attempt when the app updates.
function attempts() {
  const saved = read('request', []);
  return (Array.isArray(saved) ? saved : [saved]).filter(a => typeof a?.id === 'string');
}

/** Delivery drafts are shared. Each unresolved checkout keeps its own request ID and offer version. */
export const draft = {
  get contact() {
    return read('draft', {});
  },
  set contact(v) {
    write('draft', v);
  },
  get remember() {
    return read('remember', null);
  },
  set remember(value) {
    write('remember', value);
  },
  pending(offer, requested, vehicle = null) {
    const matching = attempts().filter(a => a.offer === offer && (a.vehicle ?? null) === vehicle);
    return (
      matching.find(a => (a.requested ?? a.quantity) === requested) ??
      // A draft made before the URL quantity was tracked may have been limited by stock.
      matching.find(a => a.requested === undefined && a.quantity <= requested)
    );
  },
  requestId(offer, quantity, vehicle = null, version, requested = quantity) {
    const pending = this.pending(offer, requested, vehicle);
    if (pending) return pending.id;
    const id = crypto.randomUUID();
    write('request', [...attempts(), { offer, requested, quantity, vehicle, id, version }]);
    return id;
  },
  resolve(id) {
    const remaining = attempts().filter(a => a.id !== id);
    write('request', remaining.length ? remaining : null);
  },
  clear(id) {
    write('draft', null);
    write('remember', null);
    this.resolve(id);
  },
};
