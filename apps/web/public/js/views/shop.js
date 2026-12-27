import { html } from '../html.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { t, pick, describe, money } from '../i18n.js';
import { $, toast } from '../ui.js';
import { icon } from '../visuals.js';
import {
  pageFrom,
  pager,
  fitBand,
  fitAdvice,
  stage,
  conditionPicker,
  partNo,
  guideNote,
  empty,
} from '../components.js';
import { conditions } from '../vocabulary.js';
import { partCheck, mountPartCheck } from '../part-check.js';
import { guide } from '../domain/guide.mjs';

export async function partPage({ params, query, go }) {
  const car = store.car,
    condition = conditions.includes(query.get('condition')) ? query.get('condition') : null,
    selected = query.get('offer'),
    p = await api.part(params.id, car?.variantId, {
      condition,
      page: condition ? pageFrom(query) : null,
      offer: /^[0-9a-f-]{36}$/i.test(selected) ? selected : null,
    }),
    selectionGone =
      (selected && !p.offers.some(o => o.id === selected)) ||
      (condition && !p.offers.some(o => o.condition === condition)),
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
    focusOnArrival: condition && pageFrom(query) > 1 ? '[name=offer]:checked' : null,
    body: html`<div class="wrap split">
  <div class="stack product">${stage(p.kind)}${fitBand(car, first?.fit ?? p.fit, first?.fitBasis ?? p.fitBasis)}<div class="named"><h1>${pick(p.name)}</h1><button class="iconbtn" type="button" data-send aria-label="${t.sendPart}">${icon('send')}</button></div>
   <div data-advice>${fitAdvice(car, first?.fit ?? p.fit, first?.fitBasis ?? p.fitBasis)}</div>
   ${partCheck(p, car, first)}
   <dl class="facts"><dt>${t.details}</dt><dd>${describe(p.description)}</dd><dt>${t.maker}</dt><dd>${p.manufacturer}</dd><dt>${t.partNo}</dt><dd>${partNo(p)}</dd><dt>${t.guide.match}</dt><dd>${pick(guide[p.kind].match)}</dd></dl>${guideNote()}</div>
  ${
    p.offers.length
      ? html`<form class="stack buyform" data-no-draft>
   ${selectionGone ? html`<p class="notice" role="status">${t.offerGone} ${t.pickOffer}</p>` : ''}
   ${conditionPicker(
     kinds.map(
       c =>
         p.groups?.[c] ?? {
           condition: c,
           fromMinor: cheapest(c).unitMinor,
           offers: p.offers.filter(o => o.condition === c).length,
         },
     ),
     first.condition,
   )}
   <fieldset><legend><h2>${t.pickOffer}</h2></legend><ul class="offers">${p.offers.map(offer)}</ul>
   ${kinds.map(c =>
     p.groups?.[c] && (p.groups[c].page > 1 || p.groups[c].truncated)
       ? html`<div data-condition="${c}" ${c === first.condition ? '' : html`hidden`}>${pager(p.groups[c], page => `/parts/${p.id}?condition=${c}&page=${page}`)}</div>`
       : '',
   )}
   </fieldset>
   <div class="sumline"><span class="label">${t.quantity}</span><div class="qty" role="group" aria-label="${t.quantity}"><button type="button" data-q="-1" aria-label="${t.less}">−</button><output aria-live="polite">1</output><button type="button" data-q="1" aria-label="${t.more}">+</button></div></div>
   <div class="buybar"><div><small><strong data-offer-state></strong> · ${t.beforeDelivery}</small><span class="price" data-total></span></div><button class="btn wide" ${blocked ? html`disabled` : ''}>${t.buy}</button></div></form>`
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
      // Keep radio semantics even when there is only one offer (form.offer is then an input).
      const updateQuestion = mountPartCheck(root, p, car);
      const radios = [...form.querySelectorAll('[name=offer]')];
      let n = Math.trunc(Number(query.get('n'))) || 1,
        said = first.fit,
        basis = first.fitBasis ?? p.fitBasis;
      const chosen = () => {
        const selected = radios.find(r => r.checked)?.value;
        return p.offers.find(x => x.id === selected) ?? first;
      };
      const paint = () => {
        const o = chosen(),
          max = Math.min(o.available, 20);
        n = Math.min(Math.max(1, n), max);
        $('output', form).textContent = n;
        $('[data-q="-1"]', form).disabled = n <= 1;
        $('[data-q="1"]', form).disabled = n >= max;
        $('[data-offer-state]', form).textContent = t.condition[o.condition];
        $('[data-total]', form).textContent = money(BigInt(o.unitMinor) * BigInt(n));
        updateQuestion(o.condition);
        // Whether it fits may be this supplier's word and not the next one's.
        if (o.fit !== said || o.fitBasis !== basis) {
          basis = o.fitBasis;
          said = o.fit;
          $('.fitband', root).outerHTML = fitBand(car, said, o.fitBasis).s;
          $('[data-advice]', root).innerHTML = String(fitAdvice(car, said, o.fitBasis));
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
          const next = cheapest(e.target.value);
          radios.find(r => r.value === next.id).checked = true;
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
