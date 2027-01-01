import { deskVisits, mountVisits } from '../visits.js';
import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { refreshMe } from '../app.js';
import { t, money, errorText } from '../i18n.js';
import { $, busy, toast, fail, confirmBox } from '../ui.js';
import { pushState, pushOn, pushOff } from '../push.js';
import { chime, startWatch, look } from '../supplier-watch.js';
import { checkDelivery } from '../domain/offer.mjs';
import { icon } from '../visuals.js';
import { codeCard, empty, field, notice, currentStep } from '../components.js';
import { deskTabs, deskOrder, doneOrder, alertsBox, phoneForm } from '../supplier-components.js';

const tidyCode = s => s.trim().slice(0, 60);

/** Shown on a device that belongs to no shop: a used link, a stranger, or an iPhone app with its own storage.
 * @param {{go: typeof import("../app.js").go}} context @param {ReturnType<typeof html>|string} [note] */
export function gate({ go }, note = '') {
  return {
    title: t.supplierTitle,
    body: html`<div class="wrap narrow stack">
      ${note}${empty(t.supplierDenied, t.supplierDeniedBody, '', 'battery')}
      <form class="panel stack" novalidate>
        <h2>${t.desk.codeTitle}</h2>
        ${field('code', t.desk.code, html`<input class="input code" id="code" name="code" dir="ltr" autocomplete="off" autocapitalize="characters" maxlength="12" aria-describedby="code-e" />`)}
        <button class="btn">${t.desk.enter}</button>
      </form>
    </div>`,
    mount(root) {
      const form = $('form', root);
      form.addEventListener('submit', e => {
        e.preventDefault();
        busy($('.btn', form), async () => {
          try {
            await api.redeemInvite(tidyCode(form.code.value));
            await refreshMe();
            startWatch();
            await go('/supplier', { replace: true });
            toast(t.supplierJoined);
          } catch (err) {
            const line = $('#code-e', form);
            line.textContent = errorText(err);
            line.hidden = false;
            form.code.setAttribute('aria-invalid', 'true');
            form.code.focus();
          }
        });
      });
    },
  };
}

const showError = (input, code) => {
  const line = input.closest('.field').querySelector('.error');
  line.textContent = code ? errorText({ code }) : '';
  line.hidden = !code;
  code ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
};
function mountPhone(root, done) {
  const form = $('[data-phone]', root);
  form?.addEventListener('submit', e => {
    e.preventDefault();
    busy($('.btn', form), async () => {
      try {
        await api.shopPhone(form.dataset.phone, form.shopPhone.value);
        await refreshMe();
        toast(t.desk.phoneSaved);
        done();
      } catch (err) {
        if (!err.fields) return fail(err);
        showError(form.shopPhone, err.fields.shopPhone);
        form.shopPhone.focus();
      }
    });
  });
}
function mountAlerts(root) {
  root.addEventListener('click', e => {
    const on = e.target.closest('[data-alerts-on]'),
      b = on ?? e.target.closest('[data-alerts-off]');
    if (!b) return;
    busy(b, async () => {
      try {
        const state = await (on ? pushOn() : pushOff());
        $('[data-alerts]', root).outerHTML = alertsBox(state).s;
      } catch (err) {
        fail(err);
      }
    });
  });
}

export async function supplier(ctx) {
  const token = new URLSearchParams(location.hash.slice(1)).get('invite');
  /** @type {ReturnType<typeof html>|string} */
  let note = '';
  if (token) {
    history.replaceState(history.state, '', location.pathname); // keep the one-time token out of history
    try {
      await api.redeemInvite(token);
      await refreshMe();
      note = notice('good', t.supplierJoined);
    } catch (e) {
      if (e.code !== 'INVITE_UNAVAILABLE') throw e;
      note = notice('bad', t.inviteDead);
    }
  }
  if (!store.suppliers.length) return gate(ctx, note);
  startWatch();
  const [list, alerts, metrics] = await Promise.all([
    api.supplierOrders(),
    pushState(),
    api.performance().catch(() => null),
  ]);
  const at = step => list.filter(o => currentStep(o) === step),
    open = Object.keys(t.desk.groups).map(k => [k, at(k)]),
    done = list.filter(o => ['delivered', 'declined', 'cancelled', 'closed'].includes(currentStep(o))),
    noPhone = store.suppliers.find(s => !s.phone);
  store.waiting = at('placed').length;
  return {
    title: t.supplierTitle,
    body: html`<div class="wrap">
      <p class="muted">${store.suppliers.map(s => s.name).join(t.comma)}</p>
      <h1>${t.supplierTitle}</h1>
      ${deskTabs('orders', store.waiting)}
<a class="btn plain" href="/supplier/requests">${store.lang === 'ar' ? 'طلبات قطع من السائقين' : 'Parts wanted by drivers'}</a>
      <div class="stack">
        ${metrics?.length ? html`<details class="panel" data-metrics><summary class="textlink">${t.support.month}</summary>${metrics.map(m => html`<h3>${m.name}</h3><dl class="facts">${['placed', 'delivered', 'cancelled', 'awaiting'].map(k => html`<dt>${t.support[k]}</dt><dd>${m[k]}</dd>`)}</dl>`)}</details>` : ''}
        ${note}${noPhone ? phoneForm(noPhone, t.desk.phoneFirst) : ''}
        ${['off', 'install', 'denied'].includes(alerts) ? notice('', html`${t.desk.alertsNudge} <a href="/supplier/shop">${t.desk.alertsTurnOn}</a>`) : ''}
        ${open.map(([k, orders]) => (orders.length ? html`<section><h2>${t.desk.groups[k]}</h2><ul class="desklist">${orders.map(deskOrder)}</ul></section>` : ''))}
        ${list.length ? '' : empty(t.noOrders, t.supplierNone, html`<a class="btn" href="/supplier/parts">${t.desk.parts}</a>`, 'brake_disc')}
        ${done.length ? html`<details class="section"><summary class="textlink">${t.desk.done(done.length)}</summary><ul class="rows">${done.map(doneOrder)}</ul></details>` : ''}
      </div>
    </div>`,
    mount(root) {
      const orderOf = e => {
        const row = e.target.closest('[data-order]');
        return row && list.find(o => o.id === row.dataset.order);
      };
      const act = (button, work, said) =>
        busy(button, async () => {
          try {
            await work();
            toast(said);
          } catch (x) {
            fail(x);
          }
          look();
          await ctx.reload();
        });
      mountPhone(root, ctx.reload);
      const click = async e => {
        const b = e.target.closest('[data-step]');
        if (!b) return;
        const o = orderOf(e),
          step = b.dataset.step;
        if (step === 'declined' && !(await confirmBox(t.declineSure, t.do.declined))) return;
        // Money changing hands closes the order for good, so it is never one stray tap.
        if (
          step === 'delivered' &&
          !(await confirmBox(t.desk.paidAsk(money(o.dueMinor)), t.desk.paidYes, { stop: false }))
        )
          return;
        act(b, () => api.advance(o.id, step, o.version), t.step[step]);
      };
      const input = e => {
        const form = e.target.closest('[data-fee]');
        if (!form) return;
        const fee = checkDelivery(e.target.value),
          sum = $('.sumline', form);
        if (fee !== null) showError(e.target, null);
        sum.hidden = fee === null;
        $('[data-sum]', form).textContent =
          fee === null ? '' : money(BigInt(orderOf(e).totalMinor) + BigInt(fee));
      };
      const submit = e => {
        const form = e.target.closest('[data-fee]');
        if (!form) return;
        e.preventDefault();
        const o = orderOf(e),
          box = $('.input', form);
        if (checkDelivery(box.value) === null) {
          showError(box, 'INVALID_DELIVERY');
          return box.focus();
        }
        const phone = $('#shopPhone', root);
        if (phone) {
          showError(phone, 'SHOP_PHONE_MISSING');
          return phone.focus();
        }
        act($('.btn', form), () => api.confirm(o.id, box.value, o.version), t.desk.totalSent);
      };
      root.addEventListener('click', click);
      root.addEventListener('input', input);
      root.addEventListener('submit', submit);
      // Something changed elsewhere: bring the list up to date and keep a half-typed fee.
      const news = e => e.detail.changed && !document.querySelector('dialog') && ctx.refresh();
      addEventListener('shop', news);
      return () => {
        root.removeEventListener('click', click);
        root.removeEventListener('input', input);
        root.removeEventListener('submit', submit);
        removeEventListener('shop', news);
      };
    },
  };
}

export async function supplierShop(ctx) {
  if (!store.suppliers.length) return gate(ctx);
  const [shop] = store.suppliers,
    [state, desk] = await Promise.all([pushState(), api.serviceDesk().catch(() => null)]);
  return {
    title: t.shop,
    body: html`<div class="wrap narrow">
      <p class="muted">${store.suppliers.map(s => s.name).join(t.comma)}</p>
      <h1>${t.shop}</h1>
      ${deskTabs('shop', store.waiting)}
      <div class="stack">
        ${deskVisits(desk)}${alertsBox(state)}
        <label class="panel check"
          ><input type="checkbox" data-sound ${store.sound ? html`checked` : ''} /><span
            ><strong>${t.desk.sound}</strong><br /><span class="small muted">${t.desk.soundHint}</span></span
          ></label
        >
        ${phoneForm(shop, t.desk.reachShop)}
        <section class="panel stack" data-devices>
          <h2>${icon('plus')}${t.desk.devices}</h2>
          <p class="muted">${t.desk.devicesHint}</p>
          <button class="btn plain" type="button">${t.desk.makeCode}</button>
          <div data-code></div>
        </section>
      </div>
    </div>`,
    mount(root) {
      mountPhone(root, ctx.reload);
      const page = $('.wrap', root);
      mountAlerts(page);
      mountVisits(root, ctx.reload, true);
      $('[data-sound]', root).addEventListener('change', e => {
        store.sound = e.target.checked;
        chime();
      });
      const make = $('[data-devices] .btn', root);
      make.addEventListener('click', () =>
        busy(make, async () => {
          try {
            $('[data-code]', root).innerHTML = codeCard(
              (await api.newDevice(shop.id)).code,
              t.desk.codeHow,
            ).s;
          } catch (e) {
            fail(e);
          }
        }),
      );
    },
  };
}
