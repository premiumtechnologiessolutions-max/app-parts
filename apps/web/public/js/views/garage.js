import { specification, choicesFor } from '../specification.js';
import { forgetSessionForms } from '../memory.js';
import { removeQuotes } from '../quote-storage.js';
import { ownerPhoto, keepPhoto, clearPhoto } from '../owner-photo.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { refreshMe } from '../app.js';
import { t, errorText } from '../i18n.js';
import { carAnswers, yearAnswers, findCars } from '../car-answers.js';
import { engines } from '../domain/engine.mjs';
import { carPhoto, icon } from '../visuals.js';
import { $, confirmBox, toast, fail, busy } from '../ui.js';
import { carLabel, codeCard, empty, field, otherPhone, picks } from '../components.js';
export async function garage({ reload }) {
  const cars = store.garage;
  return {
    title: t.garage,
    body: html`<div class="wrap narrow"><div class="head"><h1>${t.yourGarage}</h1>${cars.length ? html`<a class="btn sm" href="/garage/add">${t.addCar}</a>` : ''}</div>
  ${
    cars.length
      ? html`<a class="textlink" href="/requests">${store.lang === 'ar' ? 'طلبات القطع والردود' : 'Part requests and replies'}</a><ul class="cars">${cars.map(
          c => html`<li class="carcard"><div class="mycar">${carLabel(c)}</div>${carPhoto(c, { personal: true })}${specification(c)}<div class="your-photo"><button type="button" class="textlink" data-pick-photo="${c.id}">${store.lang === 'ar' ? 'حطّ صورة سيّارتك' : 'Use your own photo'}</button>
<input hidden type="file" accept="image/jpeg,image/png,image/webp" data-file="${c.id}">
${ownerPhoto(c.id) ? html`<button class="textlink" type="button" data-clear-photo="${c.id}">${store.lang === 'ar' ? 'امحِ الصورة' : 'Remove photo'}</button>` : ''}
<small class="muted">${store.lang === 'ar' ? 'بتنحفظ عَ هالجهاز بس' : 'Only on this device'}</small></div><a class="btn plain wide" href="/garage/${c.id}">${icon('pen')}${t.history}</a><div class="actions">
   ${store.car?.id === c.id ? html`<span class="fit verified">${icon('check')}${t.active}</span>` : html`<button class="textlink" type="button" data-use="${c.id}">${t.use}</button>`}<button class="textlink" type="button" data-remove="${c.id}">${t.remove}</button></div></li>`,
        )}</ul><p class="small muted section">${t.photoNote}</p>`
      : empty(
          t.noCars,
          t.addCarHint,
          html`<a class="btn" href="/garage/add">${t.addCar}</a>`,
          carPhoto(null, { cls: 'art' }),
        )
  }${
    // A shop's or an admin's device has its own ways in, and would lose them by becoming someone else's.
    store.suppliers.length || store.admin
      ? ''
      : html`<div class="section">${otherPhone(cars.length > 0)}</div>`
  }</div>`,
    mount(root) {
      for (const input of root.querySelectorAll('[data-file]')) {
        input.onchange = async () => {
          if (!input.files.length) return;
          try {
            await keepPhoto(input.dataset.file, input.files[0]);
            reload();
          } catch {
            toast(
              store.lang === 'ar' ? 'جرّب صورة JPG أصغر أو فضّي مساحة' : 'Try a smaller JPEG or free up space',
            );
          }
        };
      }
      const click = async e => {
        const pick = e.target.closest('[data-pick-photo]'),
          clear = e.target.closest('[data-clear-photo]');
        if (pick) return pick.parentElement.querySelector('input').click();
        if (clear) {
          clearPhoto(clear.dataset.clearPhoto);
          return reload();
        }
        const use = e.target.closest('[data-use]'),
          rm = e.target.closest('[data-remove]');
        if (use) {
          store.car = use.dataset.use;
          reload();
        }
        if (rm && (await confirmBox(t.removeSure, t.remove))) {
          try {
            await api.removeCar(rm.dataset.remove);
            clearPhoto(rm.dataset.remove);
            removeQuotes(rm.dataset.remove);
            await refreshMe();
            toast(t.removed);
            reload();
          } catch (err) {
            fail(err);
          }
        }
      };
      root.addEventListener('click', click);
      const move = $('[data-move]', root);
      if (move) mountOtherPhone(move);
      return () => root.removeEventListener('click', click);
    },
  };
}
function mountOtherPhone(box) {
  const make = $('[data-make]', box),
    form = $('form', box);
  make?.addEventListener('click', () =>
    busy(make, async () => {
      try {
        $('[data-made]', box).innerHTML = codeCard((await api.makeCode()).code, t.move.how).s;
      } catch (e) {
        fail(e);
      }
    }),
  );
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.code.value.trim()) return form.code.focus();
    // What this phone has of its own would no longer show.
    if (store.garage.length && !(await confirmBox(t.move.sure, t.desk.enter))) return;
    busy($('.btn:not([data-make])', form), async () => {
      try {
        await api.join(form.code.value.trim().slice(0, 60));
        forgetSessionForms();
        store.contact = {};
        store.people = [];
        store.car = null;
        location.assign('/garage'); // everything this page knows is about someone else now
      } catch (err) {
        const line = $('#code-e', form);
        line.textContent = errorText(err);
        line.hidden = false;
        form.code.setAttribute('aria-invalid', 'true');
        form.code.focus();
      }
    });
  });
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
    ? [t.make, picks(makes.map(m => [step({ make: m.make }), makeName(m), null, m.make]).sort(byName))]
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
          ? [t.engine, choicesFor(choices, step)]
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
      <div data-picks>${body}</div><a class="textlink photo-note" href="/photos">${store.lang === 'ar' ? 'صور الموديلات ومصادرها · السنة والشكل ممكن يختلفوا' : 'Model photo credits · years and trims may differ'}</a>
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
            : [step({ make: m.make }), makeName(m), null, m.make],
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
            const search = query.get('search')?.slice(0, 80),
              kind = query.get('partKind');
            await go(search ? '/parts?' + new URLSearchParams({ q: search, ...(kind && { kind }) }) : '/', {
              replace: true,
            });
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
    ${car.profile?.chassis && !car.credit ? '' : carPhoto(car)}
    ${specification(car)}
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
