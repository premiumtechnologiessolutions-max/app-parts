import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick, describe, money } from '../i18n.js';
import { $, toast } from '../ui.js';
import { icon } from '../visuals.js';
import { fitBand, fitAdvice, stage, conditionPicker, partNo, guideNote, empty } from '../components.js';
import { conditions } from '../vocabulary.js';
import { guide } from '../domain/guide.mjs';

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
  <div class="stack product">${stage(p.kind)}${fitBand(car, first?.fit ?? p.fit)}<div class="named"><h1>${pick(p.name)}</h1><button class="iconbtn" type="button" data-send aria-label="${t.sendPart}">${icon('send')}</button></div>
   <p class="muted small">${t.photoOnly}</p><div data-advice>${fitAdvice(car, first?.fit ?? p.fit)}</div>
   <dl class="facts"><dt>${t.details}</dt><dd>${describe(p.description)}</dd><dt>${t.maker}</dt><dd>${p.manufacturer}</dd><dt>${t.partNo}</dt><dd>${partNo(p)}</dd><dt>${t.guide.match}</dt><dd>${pick(guide[p.kind].match)}</dd></dl>${guideNote()}</div>
  ${
    p.offers.length
      ? html`<form class="stack buyform">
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
      // The part itself, without the choices made here: those are for whoever opens it.
      $('[data-send]', root).addEventListener('click', async () => {
        const url = `${location.origin}/parts/${p.id}`;
        if (navigator.share) return void navigator.share({ title: pick(p.name), url }).catch(() => {});
        try {
          await navigator.clipboard.writeText(url);
          toast(t.linkCopied);
        } catch {
          toast(url);
        }
      });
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
