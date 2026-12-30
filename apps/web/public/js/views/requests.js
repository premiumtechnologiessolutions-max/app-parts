import { html } from '../html.js';
import { t } from '../i18n.js';
import { store } from '../store.js';
import { api } from '../api.js';
import { requestReference } from '../domain/request.mjs';
import { kinds } from '../domain/taxonomy.mjs';
import { usdText } from '../domain/money.mjs';
import { busy, toast, fail } from '../ui.js';
import { carLabel } from '../components.js';
import { icon } from '../visuals.js';
const txt = (ar, en) => (store.lang === 'ar' ? ar : en);
const usd = n => 'USD ' + usdText(n);
function offerList(ticket) {
  const options = ticket.offers.filter(o => !o.replied);
  return html`${ticket.offers.some(o => o.replied) ? html`<p>${txt('وصل ردّك', 'Your reply was recorded')}</p>` : ''}
 ${
   options.length
     ? html`<form class="stack" data-answer="${ticket.id}"><label>${txt('اختار عرض من مخزونك', 'Choose an offer from your stock')}
 <select class="input" name="choice" required><option value="">—</option>${options.map(o => html`<option value="${o.id}">${[o.supplier, o.brand, o.reference, t.condition[o.condition], usd(o.price)].filter(Boolean).join(' · ')}</option>`)}</select></label>
 <button class="btn">${txt('ابعث العرض', 'Send offer')}</button></form>`
     : html`<a class="textlink" href="/supplier/parts">${txt('راجع مخزونك', 'Review stock')}</a>`
 }`;
}
function replies(ticket) {
  return html`${!ticket.active ? html`<small>${txt('مقفَل', 'Closed')}</small>` : ticket.replies.length ? '' : html`<small>${txt('بعد ما وصل ردّ', 'Awaiting a reply')}</small>`}
 ${ticket.replies.map(
   r => html`<div class="receipt stack"><strong>${r.supplier} · <bdi>${usd(r.quoted)}</bdi></strong>
 ${
   !r.price
     ? txt('العرض ما عاد متاح', 'Offer no longer available')
     : html`${r.changed ? html`<p>${txt('العرض تغيّر. السعر الحالي', 'Offer updated. Current price')} <bdi>${usd(r.price)}</bdi></p>` : ''}
 <button class="btn plain" data-ticket="${ticket.id}" data-part="${r.part}" data-offer="${r.id}">${txt('راجع التوافق والسعر', 'Check fit and price')}</button>`
 }</div>`,
 )}
 ${ticket.active ? html`<button class="textlink" data-close="${ticket.id}">${txt('سكّر الطلب', 'Close request')}</button>` : ''}`;
}
export async function requests({ query, go, reload }, shop) {
  const title = shop ? txt('قطع مطلوبة', 'Parts wanted') : txt('طلبات القطع', 'Part requests');
  const car = store.car;
  if (!shop && !car)
    return {
      title,
      body: html`<div class="wrap narrow stack"><h1>${title}</h1><a class="btn" href="/garage/add">${txt('حدّد سيارتك بالأوّل', 'Add your car first')}</a></div>`,
    };
  const { items, page, more } = await api.requests(shop, query.get('page'));
  const path = shop ? '/supplier/requests' : '/requests';
  return {
    title,
    body: html`<div class="wrap narrow stack parts-wanted">
 <a class="textlink" href="${shop ? '/supplier' : '/parts'}">${shop ? txt('المحل', 'Supplier desk') : txt('كل القطع', 'All parts')}</a>
 <h1>${title}</h1>
 <p class="muted">${txt('الطلب بيضلّ مفتوح ٣٠ يوم. الردّ ما بيضمن التوافق وما بيحجز القطعة أو السعر.', 'Requests stay open for 30 days. A reply does not verify fit, reserve stock or lock the price.')}</p>
 ${
   shop
     ? ''
     : html`<form class="panel stack" data-new>
 <a class="mycar" href="/garage">${carLabel(car)}${icon('pen')}</a>
 <label>${txt('شو القطعة؟', 'Which part?')}<select name="kind" required class="input"><option value="">—</option>
 ${Object.entries(kinds)
   .sort(([, a], [, b]) => a[store.lang].localeCompare(b[store.lang], store.lang))
   .map(
     ([k, x]) =>
       html`<option value="${k}" ${query.get('kind') === k ? html`selected` : ''}>${x[store.lang]}</option>`,
   )}</select></label>
 <label>${txt('رقم القطعة إذا معك ياه', 'Part number if known')}<input class="input" dir="ltr" name="reference" value="${requestReference(query.get('reference')) ?? ''}" maxlength="48" autocomplete="off"></label>
 <p class="small muted">${txt('إذا حطّيت رقم منقبل بس العروض المطابقة لهالرقم أو لمرجع مُراجَع. اتركه فاضي لتشوف خيارات من نفس الفئة.', 'Enter a number to limit replies to that number or a reviewed reference. Leave it blank for offers in the same category.')}</p>
 <p class="small muted">${txt('المورّدين بيشوفوا طراز السيارة وسنتها ورموزها ونوع القطعة ورقمها. ما تحطّ رقم تلفون أو رقم شاسيه شخصي.', 'Suppliers see vehicle type, year, codes and part details. Leave out contact details and personal VINs.')}</p>
 <button class="btn">${txt('اطلب القطعة', 'Request part')}</button></form>`
 }
 <div class="head"><h2>${shop ? txt('طلبات مفتوحة', 'Open requests') : txt('طلباتك والردود', 'Your requests and replies')}</h2><button class="textlink" data-refresh>${txt('تحديث', 'Refresh')}</button></div>
 ${items.length ? '' : txt('بعد ما في طلبات', 'No requests yet')}
 ${items.map(
   r => html`<article class="panel stack"><h3>${kinds[r.kind]?.[store.lang]} <bdi>${r.reference}</bdi></h3>
 <bdi>${[r.make, r.model, r.year, r.trim, r.chassis, r.engine].filter(Boolean).join(' · ')}</bdi>
 <small class="muted">${new Date(r.opened).toLocaleDateString(store.lang, { timeZone: 'Asia/Beirut' })}</small>
 ${shop ? offerList(r) : replies(r)}</article>`,
 )}
 <div class="actions">${page > 1 ? html`<a class="textlink" href="${path}?page=${page - 1}">${txt('السابق', 'Previous')}</a>` : ''}${more ? html`<a class="textlink" href="${path}?page=${page + 1}">${txt('التالي', 'Next')}</a>` : ''}</div></div>`,
    mount(root) {
      const run = (b, job) =>
        busy(b, async () => {
          try {
            await job();
            await reload();
          } catch (e) {
            if (e.status === 422)
              toast(txt('تأكّد من رمز القطعة أو اتركه فاضي', 'Check the part number or leave it blank'), true);
            else if (e.status === 409 || e.status === 404)
              toast(
                txt(
                  'حدّث الصفحة وتحقّق من الطلبات المفتوحة. الحدّ ٢٠ طلب.',
                  'Refresh and check open requests. Maximum 20 per driver.',
                ),
                true,
              );
            else fail(e);
          }
        });
      root.querySelector('[data-refresh]').onclick = () => reload();
      for (const form of root.querySelectorAll('form'))
        form.onsubmit = e => {
          e.preventDefault();
          run(form.querySelector('button'), async () => {
            if (shop) {
              const id = form.dataset.answer,
                choice = items.find(r => r.id === id).offers.find(o => o.id === form.elements.choice.value);
              await api.reply(id, choice.id, choice.version);
            } else {
              await api.requestPart({
                car: car.id,
                kind: form.elements.kind.value,
                reference: form.elements.reference.value.trim(),
              });
              toast(txt('طلبك مفتوح', 'Your request is open'));
            }
          });
        };
      for (const b of root.querySelectorAll('[data-close]'))
        b.onclick = () => run(b, () => api.closeRequest(b.dataset.close));
      for (const b of root.querySelectorAll('[data-offer]'))
        b.onclick = () => {
          const ticket = items.find(r => r.id === b.dataset.ticket);
          if (!store.garage.some(c => c.id === ticket.car)) return reload();
          store.car = ticket.car;
          go('/parts/' + b.dataset.part + '?offer=' + b.dataset.offer);
        };
    },
  };
}
