import { html } from './html.js';
import { t, pick } from './i18n.js';
import { $ } from './ui.js';
import { groupCars, saidCars, yearToggles } from './supplier-components.js';

/** Runs the markup of `carPicker`. */
export function mountCarPicker(root, makes) {
  const box = $('.carpicker', root),
    kept = $('[name=cars]', box),
    make = $('#pickMake', box),
    model = $('#pickModel', box),
    toggles = $('.toggles', box);
  const chosen = () => new Set(kept.value.split(',').filter(Boolean));
  const models = () => makes.find(m => m.make === make.value)?.models ?? [];
  const variants = () => models().find(m => m.model === model.value)?.variants ?? [];
  const paint = () => {
    $('.said', box).innerHTML = saidCars(groupCars(makes, chosen())).join('');
    const list = variants();
    toggles.hidden = !list.length;
    toggles.innerHTML = list.length ? yearToggles(list, chosen()).s : '';
  };
  const set = ids => {
    kept.value = [...ids].join();
    const at = document.activeElement?.dataset?.car;
    paint();
    if (at) $(`[data-car="${at}"]`, toggles)?.focus();
  };
  kept.addEventListener('input', paint); // restored after a reload or a change of language
  make.addEventListener('change', () => {
    model.innerHTML =
      html`<option value="">${t.choose}</option>${models().map(m => html`<option value="${m.model}">${pick({ ar: m.modelAr, en: m.model })}</option>`)}`.s;
    model.disabled = !models().length;
    paint();
  });
  model.addEventListener('change', paint);
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const ids = chosen(),
      flip = (list, on) => list.forEach(id => (on ? ids.add(id) : ids.delete(id)));
    if (b.dataset.drop) flip(b.dataset.drop.split(','), false);
    else if (b.dataset.car) flip([b.dataset.car], !ids.has(b.dataset.car));
    else
      flip(
        variants().map(v => v.id),
        b.getAttribute('aria-pressed') !== 'true',
      );
    set(ids);
  });
  paint();
}
