import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { guide } from '../domain/guide.mjs';
import { draft } from '../memory.js';
import { checkContact } from '../domain/contact.mjs';
import { t, errorText, pick } from '../i18n.js';
import { $, busy } from '../ui.js';
import { watchForm } from '../form.js';
import { orderBrief, priceLines, field, fitAdvice, notice, empty } from '../components.js';

const names = {
  fullName: 'name',
  phone: 'phone',
  governorate: 'governorate',
  address: 'address',
  note: 'note',
};

export async function checkout({ params, query, go }) {
  const car = store.car,
    p = await api.part(query.get('part') ?? '', car?.variantId, { offer: params.offer }),
    o = p.offers.find(x => x.id === params.offer);
  if (o?.fit === 'incompatible' || p.fit === 'incompatible')
    return {
      title: t.checkout,
      body: html`<div class="wrap narrow"><h1>${t.never}</h1><p>${t.neverAsk}</p><a class="btn" href="/parts">${t.allParts}</a></div>`,
    };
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
      <aside>${orderBrief({ ...p, fit: o.fit, fitBasis: o.fitBasis }, o, n)}</aside>
      <form class="stack" data-no-draft novalidate>
        <div data-fix></div>
        ${fitAdvice(car, o.fit, o.fitBasis)}
        ${car ? html`<div class="receipt" data-check-match><strong>${t.guide.match}</strong><p>${pick(guide[p.kind].match)}</p><p class="small muted"><bdi>${[car.nickname, car.make, car.model, car.year, car.engine && t.engineSize(car.engine)].filter(Boolean).join(' · ')}</bdi></p></div>` : ''}
        ${field('fullName', t.name, html`<input class="input" id="fullName" name="fullName" autocomplete="name" maxlength="80" aria-describedby="${told('fullName')}" value="${saved.fullName}">`)}
        ${field('phone', t.phone, html`<input class="input" id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="24" aria-describedby="${told('phone', true)}" value="${saved.phone}">`, t.phoneHint)}
        ${field('governorate', t.governorate, html`<select class="input" id="governorate" name="governorate" aria-describedby="${told('governorate')}"><option value="">${t.choose}</option>${Object.entries(t.gov).map(([k, v]) => html`<option value="${k}" ${saved.governorate === k ? html`selected` : ''}>${v}</option>`)}</select>`)}
        ${field('address', t.address, html`<textarea class="input" id="address" name="address" maxlength="300" autocomplete="street-address" aria-describedby="${told('address', true)}">${saved.address}</textarea>`, t.addressHint)}
        ${field('note', t.note, html`<input class="input" id="note" name="note" maxlength="500" aria-describedby="${told('note')}" value="${saved.note}">`)}
        <label class="remember"><input type="checkbox" data-remember ${(draft.remember ?? !!(saved.phone && store.contact.phone)) ? html`checked` : ''}> ${store.lang === 'ar' ? 'احفظ معلومات التوصيل عَ هالجهاز' : 'Remember delivery details on this device'}</label>${priceLines(total)}
        <div data-problem role="alert"></div>
        <button class="btn wide">${t.place}</button>
        <p class="small muted">${t.shareNote}</p>
      </form>
    </div>`,
    mount(root) {
      const form = $('form', root),
        button = $('.btn.wide', form);
      const remember = form.querySelector('[data-remember]');
      remember.addEventListener('change', () => {
        draft.remember = remember.checked;
      });
      const watch = watchForm(form, {
        labels: Object.fromEntries(Object.entries(names).map(([k, v]) => [k, t[v]])),
        check: checkContact,
        onInput: v => (draft.contact = v),
      });

      form.addEventListener('submit', async e => {
        e.preventDefault();
        const problem = $('[data-problem]', form),
          v = watch.values();
        problem.innerHTML = '';
        if (!watch.ready()) return;
        await busy(
          button,
          async () => {
            try {
              const { id } = await api.placeOrder({
                requestId: draft.requestId(o.id, n, car?.id),
                offerId: o.id,
                quantity: n,
                version: o.version,
                ...(car && { variantId: car.variantId, vehicleId: car.id }),
                ...v,
              });
              const { fullName, phone, governorate, address } = v;
              store.contact = remember.checked ? { fullName, phone, governorate, address } : {};
              draft.clear();
              await go('/orders/' + id, { replace: true });
            } catch (err) {
              if (err.fields) return watch.mark(err.fields);
              if (err.status === 409) draft.newRequest();
              const stale = ['OFFER_CHANGED', 'OFFER_UNAVAILABLE'].includes(err.code);
              problem.innerHTML = notice(
                'bad',
                html`${err.code === 'OFFLINE' ? t.noAnswer : errorText(err)}${stale ? html` <a href="/parts/${p.id}">${t.seeOffers}</a>` : ''}${err.code === 'TOO_MANY_OPEN_ORDERS' ? html` <a href="/orders">${t.orders}</a>` : ''}`,
              ).s;
            }
          },
          t.placing,
        );
      });
    },
  };
}
