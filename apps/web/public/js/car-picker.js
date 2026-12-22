import { html } from './html.js';
import { api } from './api.js';
import { t, pick } from './i18n.js';
import { $, fail } from './ui.js';
import { groupCars, saidCars, keepCars } from './supplier-components.js';

const options = (select, list) => {
  select.innerHTML =
    html`<option value="">${t.choose}</option>${list.map(([v, words]) => html`<option value="${v}">${words}</option>`)}`.s;
  select.disabled = !list.length;
};
export const pickedCars = value => JSON.parse(value || '[]');

/** Runs the markup of `carPicker`: a make, a model, then a span of years, as parts are described in the trade. */
export function mountCarPicker(root, makes, { years = api.years } = {}) {
  const box = $('.carpicker', root),
    kept = $('[name=cars]', box),
    [make, model, from, to] = ['Make', 'Model', 'From', 'To'].map(x => $('#pick' + x, box)),
    add = $('[data-add]', box);
  let cars = [];
  const paint = () => {
    $('.said', box).innerHTML = saidCars(groupCars(makes, pickedCars(kept.value))).join('');
  };
  const set = list => {
    kept.value = keepCars(list);
    paint();
  };
  const show = list => {
    cars = list;
    const all = [...new Set(cars.map(c => c.year))].map(y => [y, y]);
    options(from, all);
    options(to, all);
    add.disabled = true;
  };
  kept.addEventListener('input', paint); // restored after a reload or a change of language
  make.addEventListener('change', () => {
    const { models = [] } = makes.find(m => m.make === make.value) ?? {};
    options(
      model,
      models.map(m => [m.model, pick({ ar: m.modelAr, en: m.model })]),
    );
    show([]);
  });
  model.addEventListener('change', async () => {
    const asked = [make.value, model.value];
    show([]);
    if (!model.value) return;
    try {
      const list = await years(...asked);
      if (asked.join() === [make.value, model.value].join()) show(list);
    } catch (err) {
      fail(err);
    }
  });
  from.addEventListener('change', () => {
    if (!to.value) to.value = from.value;
    add.disabled = !from.value;
  });
  to.addEventListener('change', () => {
    if (!from.value) from.value = to.value;
    add.disabled = !to.value;
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const had = pickedCars(kept.value);
    if (b.dataset.drop) {
      const gone = b.dataset.drop.split(',');
      return set(had.filter(c => !gone.includes(c.id)));
    }
    const [low, high] = [Number(from.value), Number(to.value)].sort((a, c) => a - c);
    set([...had, ...cars.filter(c => c.year >= low && c.year <= high && !had.some(h => h.id === c.id))]);
  });
  paint();
}
