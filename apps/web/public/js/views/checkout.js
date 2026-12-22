import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { draft } from '../memory.js';
import { checkContact } from '../domain/contact.mjs';
import { t, errorText } from '../i18n.js';
import { $, busy } from '../ui.js';
import { orderBrief, priceLines, fixList, field, fitAdvice, notice, empty } from '../components.js';

const names = {
  fullName: 'name',
  phone: 'phone',
  governorate: 'governorate',
  address: 'address',
  note: 'note',
};

export async function checkout({ params, query, go }) {
  const car = store.car,
    p = await api.part(query.get('part') ?? '', car?.variantId),
    o = p.offers.find(x => x.id === params.offer);
  if (!o)
    return {
      title: t.checkout,
      body: html`<div class="wrap">
        ${empty(
          t.offerGone,
          t.offerGoneBody,
          html`<a class="btn" href="/parts/${p.id}">${t.seeOffers}</a>`,
          p.kind,
        )}
      </div>`,
    };
  const n = Math.min(Math.max(1, Math.trunc(Number(query.get('n'))) || 1), o.available, 20),
    saved = { ...store.contact, ...draft.contact },
    total = BigInt(o.unitMinor) * BigInt(n);
  const told = (name, hint) => `${hint ? `${name}-h ` : ''}${name}-e`;
  return {
    title: t.checkout,
    body: html`<div class="wrap checkout">
      <h1>${t.checkout}</h1>
      <aside>${orderBrief(p, o, n)}</aside>
      <form class="stack" novalidate>
        <div data-fix></div>
        ${fitAdvice(car, p.fit)}
        ${field('fullName', t.name, html`<input class="input" id="fullName" name="fullName" autocomplete="name" maxlength="80" aria-describedby="${told('fullName')}" value="${saved.fullName}">`)}
        ${field('phone', t.phone, html`<input class="input" id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="24" aria-describedby="${told('phone', true)}" value="${saved.phone}">`, t.phoneHint)}
        ${field('governorate', t.governorate, html`<select class="input" id="governorate" name="governorate" aria-describedby="${told('governorate')}"><option value="">${t.choose}</option>${Object.entries(t.gov).map(([k, v]) => html`<option value="${k}" ${saved.governorate === k ? html`selected` : ''}>${v}</option>`)}</select>`)}
        ${field('address', t.address, html`<textarea class="input" id="address" name="address" maxlength="300" autocomplete="street-address" aria-describedby="${told('address', true)}">${saved.address}</textarea>`, t.addressHint)}
        ${field('note', t.note, html`<input class="input" id="note" name="note" maxlength="500" aria-describedby="${told('note')}" value="${saved.note}">`)}
        ${priceLines(total)}
        <div data-problem role="alert"></div>
        <button class="btn wide">${t.place}</button>
        <p class="small muted">${t.shareNote}</p>
      </form>
    </div>`,
    mount(root) {
      const form = $('form', root),
        button = $('.btn.wide', form);
      let tried = false; // after the first press, the list of what is left stays on screen
      const values = () => Object.fromEntries(new FormData(form));
      const show = (name, code) => {
        const input = form.elements[name],
          line = $(`#${name}-e`, form);
        line.textContent = code ? errorText({ code }) : '';
        line.hidden = !code;
        code ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute('aria-invalid');
        input.closest('.field').classList.toggle('good', !code && input.value.trim() !== '');
      };
      const list = errors => {
        const left = Object.keys(errors),
          box = $('[data-fix]', form);
        if (box.dataset.left === left.join()) return;
        box.dataset.left = left.join();
        box.innerHTML = left.length ? fixList(left.map(k => [k, t[names[k]]])).s : '';
      };
      const mark = errors => {
        for (const name of Object.keys(names)) show(name, errors[name]);
        list(errors);
        form.elements[Object.keys(errors)[0]]?.focus();
      };
      const recheck = (name, leaving) => {
        if (!names[name]) return;
        const { errors } = checkContact(values()),
          input = form.elements[name];
        // Correct as soon as it is right; complain only once the driver has moved on.
        if (!errors[name] || tried || (leaving && input.value.trim())) show(name, errors[name]);
        if (tried) list(errors);
      };
      form.addEventListener('input', e => {
        draft.contact = values();
        recheck(e.target.name, false);
      });
      form.addEventListener('focusout', e => recheck(e.target.name, true));
      for (const name of Object.keys(names)) if (form.elements[name].value.trim()) recheck(name, true);

      form.addEventListener('submit', async e => {
        e.preventDefault();
        const problem = $('[data-problem]', form),
          v = values(),
          { errors } = checkContact(v);
        problem.innerHTML = '';
        tried = true;
        mark(errors);
        if (Object.keys(errors).length) return;
        await busy(button, t.placing, async () => {
          try {
            const { id } = await api.placeOrder({
              requestId: draft.requestId(o.id, n),
              offerId: o.id,
              quantity: n,
              version: o.version,
              ...v,
            });
            const { fullName, phone, governorate, address } = v;
            store.contact = { fullName, phone, governorate, address };
            draft.clear();
            await go('/orders/' + id, { replace: true });
          } catch (err) {
            if (err.fields) return mark(err.fields);
            if (err.status === 409) draft.newRequest();
            const stale = ['OFFER_CHANGED', 'OFFER_UNAVAILABLE'].includes(err.code);
            problem.innerHTML = notice(
              'bad',
              html`${err.code === 'OFFLINE' ? t.noAnswer : errorText(err)}${stale ? html` <a href="/parts/${p.id}">${t.seeOffers}</a>` : ''}${err.code === 'TOO_MANY_OPEN_ORDERS' ? html` <a href="/orders">${t.orders}</a>` : ''}`,
            ).s;
          }
        });
      });
    },
  };
}
