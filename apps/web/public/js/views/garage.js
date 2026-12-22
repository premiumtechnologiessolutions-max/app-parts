import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { refreshMe } from '../app.js';
import { t, when } from '../i18n.js';
import { carAnswers } from '../car-answers.js';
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
export async function addCar({ query, go }) {
  const makes = await api.vehicles(),
    ar = store.lang === 'ar';
  const { make, model, years, year, engines, variant } = carAnswers(makes, query);
  // Each answer is a step in the browser's history, so back undoes one answer.
  const step = answer => '/garage/add?' + new URLSearchParams({ ...Object.fromEntries(query), ...answer });
  const undo = () => {
    const asked = [...query.keys()].slice(0, -1);
    return '/garage/add?' + new URLSearchParams(asked.map(k => [k, query.get(k)]));
  };
  const photo = (m, v) => ({ make: make.make, model: m.model, ...v });
  const [title, picks] = !make
    ? [t.make, makes.map(m => [{ make: m.make }, ar ? m.makeAr : m.make])]
    : !model
      ? [
          t.model,
          make.models.map(m => [
            { make: make.make, model: m.model },
            ar ? m.modelAr : m.model,
            photo(m, m.variants[0]),
          ]),
        ]
      : !year
        ? [
            t.year,
            years.map(y => [
              { year: y },
              y,
              photo(
                model,
                model.variants.find(v => v.year === y),
              ),
            ]),
          ]
        : !variant
          ? [t.engine, engines.map(v => [{ engine: v.engine }, `${v.engine} ${t.litre}`])]
          : [t.nick, null];
  const crumbs = [make && (ar ? make.makeAr : make.make), model && (ar ? model.modelAr : model.model), year];
  return {
    title: t.addCar,
    body: html`<div class="wrap narrow">
      <h1>${title}</h1>
      <p class="muted">${make ? crumbs.filter(Boolean).join(' ') : t.addCarHint}</p>
      ${
        picks
          ? html`<div class="pickgrid">
            ${picks.map(
              ([answer, text, car]) =>
                html`<a class="pick" href="${step(answer)}">${car ? carPhoto(car) : ''}${text}</a>`,
            )}
          </div>`
          : html`<form class="stack">
            ${carPhoto(photo(model, variant))}
            <div class="field">
              <label for="nick">${t.nick}</label><small>${t.nickHint}</small
              ><input class="input" id="nick" name="nick" maxlength="80" />
            </div>
            <button class="btn wide">${t.saveCar}</button>
          </form>`
      }
      ${
        query.size
          ? html`<a class="textlink" href="${undo()}" data-undo>${t.back}</a>`
          : html`<p class="small muted section">${t.notListed} <a href="/parts">${t.allParts}</a></p>`
      }
    </div>`,
    mount(root) {
      $('[data-undo]', root)?.addEventListener('click', e => {
        if (!history.state?.inApp) return; // opened from a link: there is no earlier step to go back to
        e.preventDefault();
        history.back();
      });
      $('form', root)?.addEventListener('submit', e => {
        e.preventDefault();
        const nick = e.target.nick.value.trim();
        busy($('.btn', e.target), null, async () => {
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
