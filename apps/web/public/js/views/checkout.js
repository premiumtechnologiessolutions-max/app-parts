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
    part = query.get('part') ?? '',
    offer = params.offer,
    requested = Math.min(Math.max(1, Math.trunc(Number(query.get('n'))) || 1), 20),
    p = await api.part(part, car?.variantId, { offer }).catch(err => {
      if (draft.pending(offer, requested, car?.id) && (err.status === 404 || err.code === 'OFFLINE'))
        return null;
      throw err;
    }),
    o = p?.offers.find(x => x.id === offer),
    pending = draft.pending(offer, requested, car?.id),
    incompatible = o?.fit === 'incompatible' || p?.fit === 'incompatible',
    orders = html`<a href="/orders">${t.orders}</a>`,
    seeOffers = p ? html`<a href="/parts/${p.id}">${t.seeOffers}</a>` : '';
  if (incompatible && !pending)
    return {
      title: t.checkout,
      body: html`<div class="wrap narrow"><h1>${t.never}</h1><p>${t.neverAsk}</p><a class="btn" href="/parts">${t.allParts}</a></div>`,
    };
  if (!o && !pending)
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
  if (pending && pending.version === undefined)
    return {
      title: t.checkout,
      body: html`<div class="wrap narrow"><h1>${t.checkout}</h1>${notice('bad', html`${t.noAnswer} ${orders}`)}</div>`,
    };
  // A reservation can reduce the remaining stock to zero and remove the offer from the catalogue.
  // The retry still uses the original checkout's quantity and version.
  const n = pending?.quantity ?? Math.min(requested, o.available),
    saved = { ...store.contact, ...draft.contact },
    quote = o && !incompatible ? o : null;
  const told = (name, hint) => `${hint ? `${name}-h ` : ''}${name}-e`;
  return {
    title: t.checkout,
    body: html`<div class="wrap checkout">
      <h1>${t.checkout}</h1>
      <aside>${quote ? orderBrief({ ...p, fit: quote.fit, fitBasis: quote.fitBasis }, quote, n) : notice('bad', html`${t.noAnswer} ${orders}`)}</aside>
      <form class="stack" data-no-draft novalidate>
        <div data-fix></div>
        ${quote ? fitAdvice(car, quote.fit, quote.fitBasis) : html`<p class="small muted">${pick(p?.name)} ${t.pieces(n)}</p>`}
        ${car && quote ? html`<div class="receipt" data-check-match><strong>${t.guide.match}</strong><p>${pick(guide[p.kind].match)}</p><p class="small muted"><bdi>${[car.nickname, car.make, car.model, car.year, car.engine && t.engineSize(car.engine)].filter(Boolean).join(' · ')}</bdi></p></div>` : ''}
        ${field('fullName', t.name, html`<input class="input" id="fullName" name="fullName" autocomplete="name" maxlength="80" aria-describedby="${told('fullName')}" value="${saved.fullName}">`)}
        ${field('phone', t.phone, html`<input class="input" id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="24" aria-describedby="${told('phone', true)}" value="${saved.phone}">`, t.phoneHint)}
        ${field('governorate', t.governorate, html`<select class="input" id="governorate" name="governorate" aria-describedby="${told('governorate')}"><option value="">${t.choose}</option>${Object.entries(t.gov).map(([k, v]) => html`<option value="${k}" ${saved.governorate === k ? html`selected` : ''}>${v}</option>`)}</select>`)}
        ${field('address', t.address, html`<textarea class="input" id="address" name="address" maxlength="300" autocomplete="street-address" aria-describedby="${told('address', true)}">${saved.address}</textarea>`, t.addressHint)}
        ${field('note', t.note, html`<input class="input" id="note" name="note" maxlength="500" aria-describedby="${told('note')}" value="${saved.note}">`)}
        <label class="remember"><input type="checkbox" data-remember ${(draft.remember ?? !!(saved.phone && store.contact.phone)) ? html`checked` : ''}> ${store.lang === 'ar' ? 'احفظ معلومات التوصيل عَ هالجهاز' : 'Remember delivery details on this device'}</label>${quote ? priceLines(BigInt(quote.unitMinor) * BigInt(n)) : ''}
        <div data-problem role="alert"></div>
        <button class="btn wide">${pending ? t.retry : t.place}</button>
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
        if (!button.isConnected) return;
        const problem = $('[data-problem]', form),
          v = watch.values();
        problem.innerHTML = '';
        if (!watch.ready()) return;
        await busy(
          button,
          async () => {
            const attempt = draft.pending(offer, requested, car?.id) ?? pending;
            const version = attempt?.version ?? o.version;
            const requestId = attempt?.id ?? draft.requestId(offer, n, car?.id, version, requested);
            let id;
            try {
              // Replay the original version so an intervening price edit cannot invalidate an existing ID.
              ({ id } = await api.placeOrder({
                requestId,
                offerId: offer,
                quantity: attempt?.quantity ?? n,
                version,
                ...(car && { variantId: car.variantId, vehicleId: car.id }),
                ...v,
              }));
            } catch (err) {
              if (err.fields) return watch.mark(err.fields);
              const stale = ['OFFER_CHANGED', 'OFFER_UNAVAILABLE'].includes(err.code);
              if (err.status === 409 || err.code === 'OFFER_UNAVAILABLE') {
                draft.resolve(requestId);
                if (stale || !quote) button.remove();
              }
              problem.innerHTML = notice(
                'bad',
                html`${err.code === 'OFFLINE' ? t.noAnswer : errorText(err)}${stale ? html` ${seeOffers}` : ''}${err.code === 'TOO_MANY_OPEN_ORDERS' || err.code === 'OFFLINE' || !quote ? html` ${orders}` : ''}`,
              ).s;
              return;
            }
            if (attempt) {
              // A replay returns the original receipt even when the buyer edited the form after a timeout.
              const receipt = await api.order(id).catch(() => null);
              const { value } = checkContact(v);
              if (
                !receipt ||
                Object.keys(value).some(k => value[k] !== receipt[k]) ||
                (quote && receipt.unitMinor !== quote.unitMinor)
              ) {
                if (!remember.checked) store.contact = {};
                form.innerHTML =
                  html`<div role="alert">${notice('bad', receipt ? t.retryChanged : t.retryUnverified)}</div>
                  <a class="btn" href="/orders/${id}">${t.orderDetails}</a>`.s;
                const link = $('a', form);
                link.addEventListener('click', () => draft.clear(requestId));
                link.focus();
                return;
              }
            }
            const { fullName, phone, governorate, address } = v;
            store.contact = remember.checked ? { fullName, phone, governorate, address } : {};
            draft.clear(requestId);
            await go('/orders/' + id, { replace: true });
          },
          t.placing,
        );
      });
    },
  };
}
