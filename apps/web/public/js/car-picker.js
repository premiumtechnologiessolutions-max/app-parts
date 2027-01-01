import { html } from './html.js';
import { api } from './api.js';
import { t, pick } from './i18n.js';
import { $, fail } from './ui.js';
import { groupCars, saidCars, keepCars, typeCode } from './supplier-components.js';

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
    add = $('[data-add]', box),
    type = $('#pickType', box);
  // Never spread a year-range claim to different engines, body types or generic rows.
  const candidates = () => {
    const [low, high] = [Number(from.value), Number(to.value)].sort((a, b) => a - b);
    return cars.filter(c => c.year >= low && c.year <= high);
  };
  const choose = () => {
    const types = [...new Set(candidates().map(typeCode))];
    const specific = types.some(Boolean);
    type.parentElement.hidden = !specific;
    options(type, specific ? types.map(code => [code || '?', code || t.engineUnsure]) : []);
    add.disabled = !from.value || !to.value || specific;
  };
  type.onchange = () => {
    add.disabled = !type.value;
  };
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
    choose();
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
    choose();
  });
  to.addEventListener('change', () => {
    if (!from.value) from.value = to.value;
    choose();
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    const had = pickedCars(kept.value);
    if (b.dataset.drop) {
      const gone = b.dataset.drop.split(',');
      return set(had.filter(c => !gone.includes(c.id)));
    }
    if (b !== add || add.disabled) return;
    const selection = type.value === '?' ? '' : type.value;
    set([...had, ...candidates().filter(c => typeCode(c) === selection && !had.some(h => h.id === c.id))]);
  });
  paint();
}
