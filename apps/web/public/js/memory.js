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
const read = (k, d) => {
  try {
    return JSON.parse(box.getItem('ap.' + k)) ?? d;
  } catch {
    return d;
  }
};
const write = (k, v) => {
  try {
    v == null ? box.removeItem('ap.' + k) : box.setItem('ap.' + k, JSON.stringify(v));
  } catch {
    /* full or blocked */
  }
};

export const newKey = () => crypto.randomUUID().slice(0, 8);
// A one-time code is worth nothing later, and putting it back would send it again.
const inputs = root => [
  ...root.querySelectorAll(
    'form:not([data-expense]):not([data-period]) [name]:not([autocomplete=one-time-code])',
  ),
];
const ticked = e => e.type === 'radio' || e.type === 'checkbox';
const label = e => e.name + (ticked(e) ? '=' + e.value : '');

/** Notes the scroll position and every form value under `root`. */
export function keepPage(key, root) {
  const values = Object.fromEntries(inputs(root).map(e => [label(e), ticked(e) ? e.checked : e.value]));
  const pages = read('pages', []).filter(p => p.key !== key);
  write('pages', [...pages, { key, y: Math.round(scrollY), values }].slice(-LIMIT));
}
/** Puts the values back, tells the screen they changed, and returns where to scroll. */
export function restorePage(key, root) {
  const page = read('pages', []).find(p => p.key === key);
  if (!page) return 0;
  for (const e of inputs(root)) {
    const v = page.values[label(e)];
    if (v === undefined || v === (ticked(e) ? e.checked : e.value)) continue;
    if (ticked(e)) e.checked = v;
    else e.value = v;
    e.dispatchEvent(new Event(ticked(e) || e.matches('select') ? 'change' : 'input', { bubbles: true }));
  }
  return page.y;
}

/** The unfinished order: what was typed, and the id that stops a repeat from becoming a second order. */
export const draft = {
  get contact() {
    return read('draft', {});
  },
  set contact(v) {
    write('draft', v);
  },
  requestId(offer, quantity) {
    const last = read('request', {});
    if (last.offer === offer && last.quantity === quantity) return last.id;
    const id = crypto.randomUUID();
    write('request', { offer, quantity, id });
    return id;
  },
  newRequest() {
    write('request', null);
  },
  clear() {
    write('draft', null);
    write('request', null);
  },
};
