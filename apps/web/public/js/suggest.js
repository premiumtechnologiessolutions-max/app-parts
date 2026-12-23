import { suggest } from './domain/taxonomy.mjs';
import { suggestions } from './components.js';

/**
 * Offers parts while someone types in a `finder`, so that most searches end before the word does. The first arrow
 * press enters the list; Enter on nothing searches as before. `go` opens an address.
 */
export function mountSuggest(form, go) {
  const input = form.elements.q,
    list = form.querySelector('.suggest');
  let at = -1;
  const choose = option => {
    const value = input.value.trim();
    const url = new URL(option.dataset.to, location.origin);
    if (url.searchParams.has('kind') && /\s/.test(value)) url.searchParams.set('q', value);
    go(url.pathname + url.search);
  };
  const options = () => [...list.children];
  const mark = i => {
    at = i;
    options().forEach((o, n) => o.setAttribute('aria-selected', String(n === i)));
    i < 0
      ? input.removeAttribute('aria-activedescendant')
      : input.setAttribute('aria-activedescendant', options()[i].id);
    options()[i]?.scrollIntoView({ block: 'nearest' });
  };
  const show = found => {
    list.innerHTML = suggestions(found).join('');
    list.hidden = !found.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
    mark(-1);
  };
  const look = () => show(suggest(input.value));
  input.addEventListener('input', look);
  input.addEventListener('focus', () => input.value && input.value !== input.defaultValue && look());
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !list.hidden) {
      e.preventDefault(); // the first press closes the list, the next one empties the field
      return show([]);
    }
    const n = options().length,
      step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step || list.hidden || !n) return;
    e.preventDefault();
    // Past either end is the field itself, which searches for what was typed.
    mark(((at + 1 + step + n + 1) % (n + 1)) - 1);
  });
  form.addEventListener('submit', e => {
    if (at < 0) return show([]);
    e.preventDefault();
    e.stopImmediatePropagation();
    choose(options()[at]);
  });
  // Pressing an option must not take the focus first: that would close the list under the finger.
  list.addEventListener('pointerdown', e => e.preventDefault());
  list.addEventListener('click', e => {
    const o = e.target.closest('[data-to]');
    if (o) choose(o);
  });
  form.addEventListener('focusout', e => form.contains(e.relatedTarget) || show([]));
}
