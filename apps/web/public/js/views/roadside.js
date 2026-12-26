import { market } from '../domain/market.mjs';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, when, errorText } from '../i18n.js';
import { icon } from '../visuals.js';
import { $, busy, toast, fail, confirmBox } from '../ui.js';
import { helpRows } from '../components.js';
export async function roadside({ reload, initialized }) {
  // Emergency numbers must show even if this request fails.
  const governorate = store.governorate;
  const readyData = initialized()
    .catch(() => {})
    .then(() =>
      Promise.all([
        api.roadside().catch(() => []),
        api.people().catch(() => store.people),
        api.places({ kind: 'tow', governorate }).then(
          r => r.places.slice(0, 3),
          () => [],
        ),
        import('../service-components.js').catch(() => null),
      ]),
    );
  const call = (n, label) => html`<a href="tel:${n}"><b>${icon('phone')}${n}</b>${label}</a>`;
  return {
    title: t.stuckTitle,
    body: html`<div class="wrap split"><div><section class="help"><h1>${t.stuckTitle}</h1><p>${t.danger}</p><div class="calls">${call(market.emergency.redCross, t.redCross)}${call(market.emergency.civil, t.civil)}${call(market.emergency.police, t.police)}${call(market.emergency.fire, t.fire)}</div></section><ol class="steps">${t.safe.map(s => html`<li>${s}</li>`)}</ol>
<div data-more></div></div>
 <form class="stack section" novalidate><p class="notice">${t.pilotRoadside}</p>
  <fieldset><legend><h2>${t.problem}</h2></legend><div class="choices">${Object.entries(t.cat).map(([k, v], i) => html`<label><input type="radio" name="category" value="${k}" ${i === 0 ? html`checked` : ''}>${v}</label>`)}</div></fieldset>
  <div class="field"><span class="label">${t.where}</span><button class="btn plain wide" type="button" data-locate>${icon('pin')}${t.locate}</button></div>
  <div class="field"><label for="description">${t.describe}</label><small>${t.describeHint}</small><textarea class="input" id="description" name="description" maxlength="2000"></textarea></div>
  <label class="check"><input type="checkbox" name="consent"><span>${t.consent}</span></label>
  <p class="error" role="alert" hidden></p><button class="btn wide" data-send disabled>${t.sendRoadside}</button></form></div>`,
    mount(root) {
      const form = $('form', root),
        send = $('[data-send]', form),
        find = $('[data-locate]', form),
        err = $('.error', form);
      let spot,
        requestKey = crypto.randomUUID();
      const ready = () => {
        send.disabled = !(spot && form.consent.checked && form.description.value.trim());
      };
      form.addEventListener('input', () => {
        ready();
      });
      const say = m => {
        err.textContent = m;
        err.hidden = false;
      };
      find.addEventListener('click', () => {
        err.hidden = true;
        find.disabled = true;
        if (!navigator.geolocation) {
          find.disabled = false;
          say(t.locateFail);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          p => {
            spot = { latitude: p.coords.latitude, longitude: p.coords.longitude };
            find.textContent = t.located;
            find.disabled = false;
            ready();
          },
          () => {
            find.disabled = false;
            say(t.locateFail);
          },
          { enableHighAccuracy: true, timeout: 15000 },
        );
      });
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (send.disabled) return;
        err.hidden = true;
        busy(
          send,
          async () => {
            try {
              await api.askRoadside({
                requestKey,
                category: form.category.value,
                description: form.description.value.trim(),
                ...spot,
                locationConsent: true,
                ...(store.car && { vehicleId: store.car.id }),
              });
              requestKey = crypto.randomUUID();
              toast(t.roadsideSent);
              reload();
            } catch (x) {
              say(errorText(x));
            }
          },
          t.placing,
        );
      });
      const box = root.querySelector('[data-more]');
      readyData.then(([list, people, tow, more]) => {
        if (!box.isConnected) return;
        box.innerHTML = html`  ${more ? more.whoComes(people, tow) : ''}
  <section class="section">${helpRows()}</section>
  ${list.length ? html`<section class="section"><h2>${t.yourRequests}</h2><ul class="rows">${list.map(r => html`<li class="entry"><div><p class="small muted">${when(r.createdAt)}</p><h3>${t.cat[r.category]}</h3><p class="muted">${t.rstate[r.state]}</p>${r.state === 'requested' ? html`<button class="textlink" type="button" data-cancel="${r.id}">${t.cancelRequest}</button>` : ''}</div></li>`)}</ul></section>` : ''}`.s;
        box.querySelectorAll('[data-cancel]').forEach(b =>
          b.addEventListener('click', async () => {
            if (await confirmBox(t.cancelRequest, t.cancelRequest)) {
              try {
                await api.cancelRoadside(b.dataset.cancel);
              } catch (x) {
                fail(x);
              }
              reload();
            }
          }),
        );
      });
    },
  };
}
