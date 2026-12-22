import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { refreshMe } from '../app.js';
import { t, when } from '../i18n.js';
import { carAnswers, yearAnswers, findCars } from '../car-answers.js';
import { engines } from '../domain/engine.mjs';
import { carPhoto, icon } from '../visuals.js';
import { $, confirmBox, toast, fail, busy } from '../ui.js';
import { carLabel, empty, field, picks } from '../components.js';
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
      : empty(
          t.noCars,
          t.addCarHint,
          html`<a class="btn" href="/garage/add">${t.addCar}</a>`,
          carPhoto(null, { cls: 'art' }),
        )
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
/** Which make, which model, which year, then what only the driver knows: the engine and a name for it. */
export async function addCar({ query, go }) {
  const makes = await api.vehicles(),
    name = (en, ar) => (store.lang === 'ar' ? ar : en),
    byName = (a, b) => a[1].localeCompare(b[1], store.lang);
  const { make, model } = carAnswers(makes, query);
  const cars = model ? await api.years(make.make, model.model) : [];
  const { years, year, choices, car } = yearAnswers(cars, query);
  // Each answer is a step in the browser's history, so back undoes one answer.
  const step = answer => '/garage/add?' + new URLSearchParams({ ...Object.fromEntries(query), ...answer });
  const undo = () => {
    const asked = [...query.keys()].slice(0, -1);
    return '/garage/add?' + new URLSearchParams(asked.map(k => [k, query.get(k)]));
  };
  const makeName = m => name(m.make, m.makeAr),
    modelName = m => name(m.model, m.modelAr);
  const [title, body] = !make
    ? [t.make, picks(makes.map(m => [step({ make: m.make }), makeName(m)]).sort(byName))]
    : !model
      ? [
          t.model,
          picks(
            make.models
              .map(m => [step({ make: make.make, model: m.model }), modelName(m), { make: make.make, ...m }])
              .sort(byName),
          ),
        ]
      : !year
        ? [
            t.year,
            picks(
              years.map(y => [step({ year: y }), y]),
              'years',
            ),
          ]
        : !car
          ? [t.engine, picks(choices.map(v => [step({ engine: v.engine }), t.engineSize(v.engine)]))]
          : [t.lastStep, carForm(car)];
  const so = [make && makeName(make), model && modelName(model), year].filter(Boolean).join(' ');
  return {
    title: t.addCar,
    body: html`<div class="wrap narrow">
      <h1>${title}</h1>
      <p class="muted">${so || t.addCarHint}</p>
      ${
        make
          ? ''
          : html`<div class="finder local">
              ${icon('search')}<input class="input" type="search" data-find maxlength="40" autocomplete="off" aria-label="${t.findCar}" placeholder="${t.findCar}" />
            </div>`
      }
      <div data-picks>${body}</div>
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
      // "كورولا" is enough: a model that is found skips the question about its make.
      $('[data-find]', root)?.addEventListener('input', e => {
        const hits = findCars(makes, e.target.value);
        const found = hits.map(({ make: m, model: x }) =>
          x
            ? [
                step({ make: m.make, model: x.model }),
                `${makeName(m)} ${modelName(x)}`,
                { make: m.make, ...x },
              ]
            : [step({ make: m.make }), makeName(m)],
        );
        $('[data-picks]', root).innerHTML = !e.target.value.trim()
          ? body.s
          : found.length
            ? picks(found).s
            : html`<p class="section" role="status">${t.findCarNone}</p>`.s;
      });
      $('form', root)?.addEventListener('submit', e => {
        e.preventDefault();
        const { nick, engine } = e.target;
        busy($('.btn', e.target), async () => {
          try {
            const c = await api.addCar(car.id, { nickname: nick.value.trim(), engine: engine?.value });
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
const carForm = car =>
  html`<form class="stack section">
    ${carPhoto(car)}
    ${
      car.engine
        ? ''
        : field(
            'engine',
            t.engineAsk,
            html`<select class="input" id="engine" name="engine" aria-describedby="engine-h">
              <option value="">${t.engineUnsure}</option>
              ${engines.map(e => html`<option value="${e}">${t.engineSize(e)}</option>`)}
            </select>`,
            t.engineHint,
          )
    }
    ${field('nick', t.nick, html`<input class="input" id="nick" name="nick" maxlength="80" aria-describedby="nick-h" />`, t.nickHint)}
    <button class="btn wide">${t.saveCar}</button>
  </form>`;
export async function carHistory({ params, reload }) {
  const car = store.garage.find(c => c.id === params.id);
  if (!car) throw Object.assign(new Error('missing'), { code: 'NOT_FOUND', status: 404 });
  const rows = await api.history(car.id),
    now = new Date(),
    today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return {
    title: t.history,
    body: html`<div class="wrap split"><section class="stack"><div class="carcard"><div class="mycar">${carLabel(car)}</div>${carPhoto(car)}</div><h1>${t.history}</h1>
  ${rows.length ? html`<ul class="rows">${rows.map(r => html`<li class="entry"><div><p class="small muted">${when(r.performed_at)}</p><h3>${r.category}</h3>${r.description !== r.category ? html`<p>${r.description}</p>` : ''}${r.odometer_km != null ? html`<p class="small muted"><span class="ltr">${r.odometer_km.toLocaleString('en-US')} km</span></p>` : ''}</div></li>`)}</ul>` : empty(t.noHistory, t.noHistoryBody, '', 'air_filter')}</section>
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
        busy($('.btn', f), async () => {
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
