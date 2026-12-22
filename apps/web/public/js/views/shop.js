import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick, describe, money } from '../i18n.js';
import { $ } from '../ui.js';
import {
  mine,
  finder,
  filters,
  partGroups,
  fitBand,
  fitAdvice,
  stage,
  conditionPicker,
  sectionTiles,
  empty,
} from '../components.js';
import { conditions, faces } from '../vocabulary.js';

const zones = ['brakes', 'service', 'battery', 'engine', 'suspension', 'tyres', 'lights', 'exhaust'];

export async function partsList({ query, go }) {
  const car = store.car,
    zone = zones.includes(query.get('zone')) ? query.get('zone') : '',
    q = query.get('q') ?? '',
    condition = conditions.includes(query.get('condition')) ? query.get('condition') : '',
    fit = car && query.get('fit') === 'mine' ? 'mine' : '';
  const { items } = await api.parts({ zone, q, condition, fit, variant: car?.variantId });
  const title = zone ? t.zone[zone] : t.parts;
  // One place builds every link here, so changing one choice never drops the others.
  const here = change => {
    const next = new URLSearchParams(
      Object.entries({ q, zone, fit, condition, ...change }).filter(([, v]) => v),
    ).toString();
    return '/parts' + (next ? '?' + next : '');
  };
  const nothing =
    fit || condition
      ? empty(
          t.filteredOut,
          t.filteredOutBody,
          html`<a class="btn" href="${here({ fit: '', condition: '' })}">${t.showAll}</a>`,
          faces[zone] ?? 'engine',
        )
      : html`${empty(q ? t.noneFor(q) : t.noneTitle, t.noneBody)}${sectionTiles()}`;
  return {
    title,
    body: html`<div class="wrap">
  <div class="head"><h1>${q ? `«${q}»` : title}</h1></div>
  ${finder(q)}
  <nav class="chips" aria-label="${t.sections}"><a href="${here({ zone: '' })}" ${!zone ? html`aria-current="true"` : ''}>${t.allParts}</a>${zones.map(z => html`<a href="${here({ zone: z, q: '' })}" ${z === zone ? html`aria-current="true"` : ''}>${t.zone[z]}</a>`)}</nav>
  ${mine(car)}
  ${items.length || fit || condition ? filters({ car, fit, condition, here }) : ''}
  ${items.length ? partGroups(items, condition) : nothing}</div>`,
    mount(root) {
      root.querySelector('.chips [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
      root.querySelector('.finder').addEventListener('submit', e => {
        e.preventDefault();
        const v = e.target.q.value.trim();
        go(v ? here({ q: v, zone: '' }) : '/parts');
      });
    },
  };
}

export async function partPage({ params, query, go }) {
  const car = store.car,
    p = await api.part(params.id, car?.variantId),
    blocked = p.fit === 'incompatible',
    kinds = conditions.filter(c => p.offers.some(o => o.condition === c)), // offers come cheapest first
    cheapest = c => p.offers.find(o => o.condition === c),
    first =
      p.offers.find(o => o.id === query.get('offer')) ??
      cheapest(query.get('condition')) ??
      cheapest(kinds[0]);
  const offer = o =>
    html`<li data-condition="${o.condition}" ${o.condition === first.condition ? '' : html`hidden`}><label class="offer"><input type="radio" name="offer" value="${o.id}" ${o === first ? html`checked` : ''}><span><strong>${o.supplier}</strong><br><span class="small muted">${t.left(o.available)}</span>${o.fit === 'claimed' ? html`<br><span class="small">${t.offerFits}</span>` : ''}</span><span class="price">${money(o.unitMinor)}</span></label></li>`;
  return {
    title: pick(p.name),
    body: html`<div class="wrap split">
  <div class="stack product">${stage(p.kind)}${fitBand(car, first?.fit ?? p.fit)}<div><h1>${pick(p.name)}</h1></div>
   <div data-advice>${fitAdvice(car, first?.fit ?? p.fit)}</div>
   <dl class="facts"><dt>${t.details}</dt><dd>${describe(p.description)}</dd><dt>${t.maker}</dt><dd>${p.manufacturer}</dd><dt>${t.partNo}</dt><dd><span class="ltr">${p.partNumber}</span></dd></dl></div>
  ${
    p.offers.length
      ? html`<form class="stack section">
   ${conditionPicker(
     kinds.map(c => ({
       condition: c,
       fromMinor: cheapest(c).unitMinor,
       offers: p.offers.filter(o => o.condition === c).length,
     })),
     first.condition,
   )}
   <fieldset><legend><h2>${t.pickOffer}</h2></legend><ul class="offers">${p.offers.map(offer)}</ul></fieldset>
   <div class="sumline"><span class="label">${t.quantity}</span><div class="qty" role="group" aria-label="${t.quantity}"><button type="button" data-q="-1" aria-label="${t.less}">−</button><output aria-live="polite">1</output><button type="button" data-q="1" aria-label="${t.more}">+</button></div></div>
   <div class="buybar"><div><small>${t.beforeDelivery}</small><span class="price" data-total></span></div><button class="btn wide" ${blocked ? html`disabled` : ''}>${t.buy}</button></div></form>`
      : empty(
          t.noOffers,
          t.noOffersBody,
          html`<a class="btn" href="/parts?zone=${p.zone}">${t.zone[p.zone]}</a>`,
        )
  }</div>`,
    mount(root) {
      const form = $('form', root);
      if (!form) return;
      let n = Math.trunc(Number(query.get('n'))) || 1,
        said = first.fit;
      const chosen = () => p.offers.find(x => x.id === form.offer.value) ?? first;
      const paint = () => {
        const o = chosen(),
          max = Math.min(o.available, 20);
        n = Math.min(Math.max(1, n), max);
        $('output', form).textContent = n;
        $('[data-q="-1"]', form).disabled = n <= 1;
        $('[data-q="1"]', form).disabled = n >= max;
        $('[data-total]', form).textContent = money(BigInt(o.unitMinor) * BigInt(n));
        // Whether it fits may be this supplier's word and not the next one's.
        if (o.fit !== said) {
          said = o.fit;
          $('.fitband', root).outerHTML = fitBand(car, said).s;
          $('[data-advice]', root).innerHTML = String(fitAdvice(car, said));
        }
        return o;
      };
      // The choice lives in the address, so back and a change of language come back to it.
      const note = () =>
        history.replaceState(
          history.state,
          '',
          `/parts/${p.id}?offer=${paint().id}${n > 1 ? `&n=${n}` : ''}`,
        );
      form.addEventListener('click', e => {
        const b = e.target.closest('[data-q]');
        if (b) {
          n += Number(b.dataset.q);
          note();
        }
      });
      form.addEventListener('change', e => {
        if (e.target.name === 'condition') {
          form.offer.value = cheapest(e.target.value).id;
          for (const li of form.querySelectorAll('[data-condition]'))
            li.hidden = li.dataset.condition !== e.target.value;
        }
        note();
      });
      form.addEventListener('submit', e => {
        e.preventDefault();
        if (!blocked) go(`/order/${paint().id}?part=${p.id}&n=${n}`);
      });
      paint();
    },
  };
}
