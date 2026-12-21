import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { refreshMe } from '../app.js';
import { t, when } from '../i18n.js';
import { carPhoto, icon } from '../visuals.js';
import { $, confirmBox, toast, fail, busy } from '../ui.js';
import { carLabel, empty } from '../components.js';
export async function garage({ reload }) {
  const cars = store.garage;
  return {
    title: t.garage,
    body: html`<div class="wrap narrow"><div class="head"><h1>${t.yourGarage}</h1>${cars.length ? html`<a class="btn sm" href="/garage/add">${t.addCar}</a>` : ''}</div>
  ${
    cars.length
      ? html`<ul class="cars">${cars.map(
          c => html`<li class="carcard"><div class="mycar">${carLabel(c)}</div>${carPhoto(c)}<div class="actions">
   ${store.car?.id === c.id ? html`<span class="fit verified">${icon('check')}${t.active}</span>` : html`<button class="textlink" type="button" data-use="${c.id}">${t.use}</button>`}<a class="textlink" href="/garage/${c.id}">${t.history}</a><button class="textlink" type="button" data-remove="${c.id}">${t.remove}</button></div></li>`,
        )}</ul><p class="small muted section">${t.photoNote}</p>`
      : empty(t.noCars, t.addCarHint, html`<a class="btn" href="/garage/add">${t.addCar}</a>`)
  }</div>`,
    mount(root) {
      const click = async e => {
        const use = e.target.closest('[data-use]'),
          rm = e.target.closest('[data-remove]');
        if (use) {
          store.car = use.dataset.use;
          reload();
        }
        if (rm && (await confirmBox(t.removeSure, t.remove))) {
          try {
            await api.removeCar(rm.dataset.remove);
            await refreshMe();
            toast(t.removed);
            reload();
          } catch (err) {
            fail(err);
          }
        }
      };
      root.addEventListener('click', click);
      return () => root.removeEventListener('click', click);
    },
  };
}
export async function addCar({ go }) {
  const makes = await api.vehicles();
  return {
    title: t.addCar,
    body: html`<div class="wrap narrow"><div data-wizard></div></div>`,
    mount(root) {
      const box = $('[data-wizard]', root),
        ar = store.lang === 'ar';
      let make, model, year, variant;
      const uniq = a => [...new Set(a)];
      function draw(focus = true) {
        const crumbs = [
          make && (ar ? make.makeAr : make.make),
          model && (ar ? model.modelAr : model.model),
          year,
        ].filter(Boolean);
        const years = model ? uniq(model.variants.map(v => v.year)) : [],
          engines = year ? model.variants.filter(v => v.year === year) : [];
        const [title, list] = !make
          ? [t.make, makes.map((m, i) => [i, ar ? m.makeAr : m.make])]
          : !model
            ? [
                t.model,
                make.models.map((m, i) => [
                  i,
                  ar ? m.modelAr : m.model,
                  { make: make.make, model: m.model, ...m.variants[0] },
                ]),
              ]
            : !year
              ? [
                  t.year,
                  years.map(y => [
                    y,
                    y,
                    { make: make.make, model: model.model, ...model.variants.find(v => v.year === y) },
                  ]),
                ]
              : !variant
                ? [t.engine, engines.map((v, i) => [i, `${v.engine} ${t.litre}`])]
                : [t.nick, null];
        box.innerHTML =
          html`<h1 tabindex="-1">${title}</h1>${crumbs.length ? html`<p class="muted">${crumbs.join(' ')}</p>` : html`<p class="muted">${t.addCarHint}</p>`}
    ${
      list
        ? html`<div class="pickgrid">${list.map(([v, l, photo]) => html`<button class="pick" type="button" data-v="${v}">${photo ? carPhoto(photo) : ''}${l}</button>`)}</div>`
        : html`<form class="stack">${carPhoto({ make: make.make, model: model.model, ...variant })}<div class="field"><label for="nick">${t.nick}</label><small>${t.nickHint}</small><input class="input" id="nick" name="nick" maxlength="80"></div><button class="btn wide">${t.saveCar}</button></form>`
    }
    ${make ? html`<button class="textlink" type="button" data-back>${t.back}</button>` : html`<p class="small muted section">${t.notListed} <a href="/parts">${t.allParts}</a></p>`}`.s;
        if (focus) $('h1', box).focus();
      }
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-v]');
        if (b) {
          const v = b.dataset.v;
          if (!make) make = makes[v];
          else if (!model) model = make.models[v];
          else if (!year) year = Number(v);
          else variant = model.variants.filter(x => x.year === year)[v];
          // Never ask a question that has only one answer.
          if (make && !model && make.models.length === 1) model = make.models[0];
          if (model && !year) {
            const ys = uniq(model.variants.map(x => x.year));
            if (ys.length === 1) year = ys[0];
          }
          if (year && !variant) {
            const vs = model.variants.filter(x => x.year === year);
            if (vs.length === 1) variant = vs[0];
          }
          draw();
        }
        if (e.target.closest('[data-back]')) {
          make = model = year = variant = undefined;
          draw();
        }
      });
      box.addEventListener('submit', async e => {
        e.preventDefault();
        const nick = e.target.nick.value.trim();
        await busy($('.btn', e.target), null, async () => {
          try {
            const c = await api.addCar(variant.id, nick);
            await refreshMe();
            store.car = c.id;
            await go('/', { replace: true });
            toast(t.carSaved);
          } catch (err) {
            fail(err);
          }
        });
      });
      draw(false);
    },
  };
}
export async function carHistory({ params, reload }) {
  const car = store.garage.find(c => c.id === params.id);
  if (!car) throw Object.assign(new Error('missing'), { code: 'NOT_FOUND', status: 404 });
  const rows = await api.history(car.id),
    now = new Date(),
    today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return {
    title: t.history,
    body: html`<div class="wrap split"><section class="stack"><div class="carcard"><div class="mycar">${carLabel(car)}</div>${carPhoto(car)}</div><h1>${t.history}</h1>
  ${rows.length ? html`<ul class="rows">${rows.map(r => html`<li class="entry"><div><p class="small muted">${when(r.performed_at)}</p><h3>${r.category}</h3>${r.description !== r.category ? html`<p>${r.description}</p>` : ''}${r.odometer_km != null ? html`<p class="small muted"><span class="ltr">${r.odometer_km.toLocaleString('en-US')} km</span></p>` : ''}</div></li>`)}</ul>` : html`<p class="muted">${t.noHistory}</p>`}</section>
  <form class="stack section receipt"><h2>${t.addHistory}</h2><div class="field"><label for="what">${t.what}</label><input class="input" id="what" name="what" maxlength="80" required></div>
   <div class="two"><div class="field"><label for="date">${t.when}</label><input class="input" id="date" name="date" type="date" max="${today}" value="${today}" required></div><div class="field"><label for="km">${t.km}</label><input class="input" id="km" name="km" type="number" inputmode="numeric" min="0" max="2000000" dir="ltr"></div></div>
   <div class="field"><label for="more">${t.details}</label><textarea class="input" id="more" name="more" maxlength="2000"></textarea></div><button class="btn wide">${t.saveHistory}</button></form></div>`,
    mount(root) {
      $('form', root).addEventListener('submit', e => {
        e.preventDefault();
        const f = e.target,
          what = f.what.value.trim();
        if (!what) return;
        // Midnight local time is never in the future, even when logging today's repair.
        busy($('.btn', f), null, async () => {
          try {
            await api.addHistory(car.id, {
              category: what,
              description: f.more.value.trim() || what,
              performedAt: new Date(f.date.value + 'T00:00:00').toISOString(),
              ...(f.km.value && { odometerKm: Number(f.km.value) }),
            });
            toast(t.historySaved);
            reload();
          } catch (err) {
            fail(err);
          }
        });
      });
    },
  };
}
