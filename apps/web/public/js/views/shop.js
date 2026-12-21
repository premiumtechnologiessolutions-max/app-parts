import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick, describe, money, errorText } from '../i18n.js';
import { partPhoto } from '../visuals.js';
import { $, mine, finder, partRow, fitTag, empty, busy, toast } from '../ui.js';
const zones = ['brakes', 'service', 'battery', 'engine', 'suspension', 'tyres', 'lights', 'exhaust'];
export async function partsList({ query, go }) {
  const zone = zones.includes(query.get('zone')) ? query.get('zone') : '',
    q = query.get('q') ?? '',
    car = store.car;
  const { items } = await api.parts({ zone, q, variant: car?.variantId });
  const title = zone ? t.zone[zone] : t.parts;
  return {
    title,
    body: html`<div class="wrap">
  <div class="head"><h1>${q ? `«${q}»` : title}</h1></div>
  ${finder(q)}
  <nav class="chips" aria-label="${t.carMap}"><a href="/parts" ${!zone ? html`aria-current="true"` : ''}>${t.allParts}</a>${zones.map(z => html`<a href="/parts?zone=${z}" ${z === zone ? html`aria-current="true"` : ''}>${t.zone[z]}</a>`)}</nav>
  ${mine(car)}
  ${items.length ? html`<ul class="rows partlist">${items.map(partRow)}</ul>` : empty(t.noneTitle, t.noneBody, html`<a class="btn" href="/">${t.goHome}</a>`)}</div>`,
    mount(root) {
      root.querySelector('.chips [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      root.querySelector('.finder').addEventListener('submit', e => {
        e.preventDefault();
        const v = e.target.q.value.trim();
        go(v ? '/parts?q=' + encodeURIComponent(v) : '/parts');
      });
    },
  };
}
export async function partPage({ params, go }) {
  const car = store.car,
    p = await api.part(params.id, car?.variantId),
    first = p.offers.find(o => o.condition === 'new') ?? p.offers[0],
    blocked = p.fit === 'incompatible';
  const note =
    p.fit === 'verified' ? '' : blocked ? t.neverAsk : p.fit === 'unknown' ? t.unknownAsk : t.noCarAsk;
  return {
    title: pick(p.name),
    body: html`<div class="wrap split">
  <div class="stack product">${partPhoto(p.kind)}<div><h1>${pick(p.name)}</h1>${fitTag(p.fit)}</div>
   ${note ? html`<p class="notice ${blocked ? 'bad' : ''}">${note}${car ? '' : html` <a href="/garage/add">${t.addCar}</a>`}</p>` : ''}
   <dl class="facts"><dt>${t.details}</dt><dd>${describe(p.description)}</dd><dt>${t.maker}</dt><dd>${p.manufacturer}</dd><dt>${t.partNo}</dt><dd><span class="ltr">${p.partNumber}</span></dd></dl></div>
  ${
    p.offers.length
      ? html`<form class="stack section"><fieldset><legend><h2>${t.pickOffer}</h2></legend><ul class="offers">${p.offers.map(o => html`<li><label class="offer"><input type="radio" name="offer" value="${o.id}" ${o === first ? html`checked` : ''}><span><strong>${o.supplier}</strong><br><span class="small muted">${t.condition[o.condition]}، ${t.left(o.available)}</span></span><span class="price">${money(o.unitMinor)}</span></label></li>`)}</ul></fieldset>
   <div class="sumline"><div class="qty" role="group" aria-label="${t.quantity}"><button type="button" data-q="-1" aria-label="${t.less}">−</button><output aria-live="polite">1</output><button type="button" data-q="1" aria-label="${t.more}">+</button></div><div>${t.total} <span class="price" data-total></span></div></div>
   <div class="buybar"><button class="btn wide" ${blocked ? html`disabled` : ''}>${t.buy}</button></div></form>`
      : empty(t.noOffers, t.noneBody, html`<a class="btn" href="/parts?zone=${p.zone}">${t.zone[p.zone]}</a>`)
  }</div>`,
    mount(root) {
      const form = $('form', root);
      if (!form) return;
      let n = 1;
      const paint = () => {
        const o = p.offers.find(x => x.id === form.offer.value) ?? p.offers[0],
          max = Math.min(o.available, 20);
        n = Math.min(Math.max(1, n), max);
        $('output', form).textContent = n;
        $('[data-q="-1"]', form).disabled = n <= 1;
        $('[data-q="1"]', form).disabled = n >= max;
        $('[data-total]', form).textContent = money(BigInt(o.unitMinor) * BigInt(n));
        return o;
      };
      form.addEventListener('click', e => {
        const b = e.target.closest('[data-q]');
        if (b) {
          n += Number(b.dataset.q);
          paint();
        }
      });
      form.addEventListener('change', paint);
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (blocked) return;
        const o = paint();
        go(`/order/${o.id}?part=${p.id}&n=${n}`);
      });
      paint();
    },
  };
}
export async function checkout({ params, query, go }) {
  const car = store.car,
    p = await api.part(query.get('part') ?? '', car?.variantId),
    o = p.offers.find(x => x.id === params.offer);
  if (!o)
    return {
      title: t.checkout,
      body: html`<div class="wrap">${empty(t.err.OFFER_UNAVAILABLE, '', html`<a class="btn" href="/parts/${p.id}">${t.pickOffer}</a>`)}</div>`,
    };
  const n = Math.min(Math.max(1, Math.trunc(Number(query.get('n'))) || 1), o.available, 20),
    saved = store.contact;
  const field = (name, label, control, hint) =>
    html`<div class="field"><label for="${name}">${label}</label>${hint ? html`<small id="${name}-h">${hint}</small>` : ''}${control}<p class="error" id="${name}-e" hidden></p></div>`;
  return {
    title: t.checkout,
    body: html`<div class="wrap split"><form class="stack" novalidate><h1>${t.checkout}</h1>
   <div class="two">${field('fullName', t.name, html`<input class="input" id="fullName" name="fullName" autocomplete="name" maxlength="80" value="${saved.fullName}">`)}
   ${field('phone', t.phone, html`<input class="input" id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="24" aria-describedby="phone-h" value="${saved.phone}">`, t.phoneHint)}</div>
   ${field('governorate', t.governorate, html`<select class="input" id="governorate" name="governorate"><option value="">${t.choose}</option>${Object.entries(t.gov).map(([k, v]) => html`<option value="${k}" ${saved.governorate === k ? html`selected` : ''}>${v}</option>`)}</select>`)}
   ${field('address', t.address, html`<textarea class="input" id="address" name="address" maxlength="300" autocomplete="street-address" aria-describedby="address-h">${saved.address}</textarea>`, t.addressHint)}
   ${field('note', t.note, html`<input class="input" id="note" name="note" maxlength="500">`)}
   <div class="notice good"><strong>${t.pay}</strong><br><span class="small">${t.payNote}</span></div>
   <p class="error" data-form role="alert" hidden></p><button class="btn wide">${t.place}</button><p class="small muted">${t.shareNote}</p></form>
  <aside class="receipt stack"><div class="brief">${partPhoto(p.kind)}<div><h2>${pick(p.name)}</h2>${fitTag(p.fit)}</div></div>
   <dl class="facts"><dt>${t.supplier}</dt><dd>${o.supplier}</dd><dt>${t.quantity}</dt><dd>${n}</dd><dt>${t.total}</dt><dd class="price">${money(BigInt(o.unitMinor) * BigInt(n))}</dd></dl></aside></div>`,
    mount(root) {
      const form = $('form', root);
      // Reusing this id on retry means a lost response can never become a second order.
      let requestId = crypto.randomUUID();
      const map = {
        INVALID_NAME: 'fullName',
        INVALID_PHONE: 'phone',
        INVALID_GOVERNORATE: 'governorate',
        INVALID_ADDRESS: 'address',
        INVALID_NOTE: 'note',
      };
      const clear = () => {
        form.querySelectorAll('.error').forEach(x => {
          x.hidden = true;
        });
        form.querySelectorAll('[aria-invalid]').forEach(x => x.removeAttribute('aria-invalid'));
      };
      form.addEventListener('submit', async e => {
        e.preventDefault();
        clear();
        const v = Object.fromEntries(new FormData(form));
        await busy($('.btn', form), t.placing, async () => {
          try {
            const { id } = await api.placeOrder({
              requestId,
              offerId: o.id,
              quantity: n,
              version: o.version,
              ...v,
            });
            store.contact = {
              fullName: v.fullName,
              phone: v.phone,
              governorate: v.governorate,
              address: v.address,
            };
            await go('/orders/' + id, { replace: true });
            toast(t.step.placed);
          } catch (err) {
            const name = map[err.code];
            if (name) {
              const input = form.elements[name],
                msg = $(`#${name}-e`, form);
              msg.textContent = errorText(err);
              msg.hidden = false;
              input.setAttribute('aria-invalid', 'true');
              input.setAttribute('aria-describedby', name + '-e');
              input.focus();
            } else {
              const msg = $('[data-form]', form);
              msg.textContent = errorText(err);
              msg.hidden = false;
              if (err.status === 409) requestId = crypto.randomUUID();
            }
          }
        });
      });
    },
  };
}
